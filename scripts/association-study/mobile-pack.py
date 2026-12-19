"""Build a private, label-free-to-read ordering table for the 400 English Core words.

Every clue has one ordered list of 400 cards. Eight 9-bit positions use nine
bytes. Keeping a prefix of each row allows a direct ranker to fill the rest.
"""
import json
from pathlib import Path
import numpy as np
from scipy import sparse
from association_graph import compounds
from interpretation import FLORIDA, LINKS
from mobile_associations import (Associations, DEST, N, PRESETS, core_ids, estimate, features_for)
from public_board import ROOT, OUT, TERMS, INDEX, Study, average, bootstrap, digest, rank, vectors
from public_features import read_features
from decision_policy import encode

DEPTHS = [8, 16, 32, 64, 128, 256, 400]


def pack(order):
    """Eight low bytes followed by a bitmap of high bits, least significant first."""
    assert order.ndim == 2 and order.shape[1]%8 == 0
    assert (order >= 0).all() and (order<400).all()
    groups = order.reshape(len(order), -1, 8)
    hi = np.packbits((groups>>8).astype("u1"),axis=-1,bitorder="little")
    return np.concatenate([groups.astype("u1"),hi],axis=-1).reshape(len(order),-1)


def unpack(blob):
    block = blob.reshape(len(blob),-1,9)
    hi = np.unpackbits(block[:,:,8:],axis=-1,bitorder="little")
    return (block[:,:,:8].astype("u2") + (hi.astype("u2")<<8)).reshape(len(blob),-1)


def grid_lexical(cards):
    """Matrix form of the existing sparse public-pair features."""
    for name in ("conceptnet","edinburgh","florida"):
        a = sparse.load_npz(ROOT/(name+".npz"))
        yield name, np.log1p(a[:N,cards].toarray())
        if name != "conceptnet":
            key = "reverse" if name=="edinburgh" else "floridaReverse"
            yield key, np.log1p(a[cards,:N].T.toarray())
        a.data = np.log1p(a.data)/(1+a[:N].getnnz(axis=0)[a.indices])**.25
        norms = np.sqrt(a.power(2).sum(axis=1).A1)
        shared = (a[:N] @ a[cards].T).toarray()
        shared /= np.maximum(1e-8,norms[:N,None]*norms[None,cards])
        yield name+"Shared", np.sqrt(shared)
    lexicon = compounds().union(TERMS[:N])
    flags = np.zeros((N,len(cards)),dtype="f")
    for j,w in enumerate(cards):
        b = TERMS[w]
        for i,a in enumerate(TERMS[:N]):
            if a+b in lexicon or b+a in lexicon or a+"_"+b in lexicon or b+"_"+a in lexicon:
                flags[i,j] = 1
    yield "compound",flags


def store(name,scores,s,rows,reference,columns):
    assert scores.shape==(N,400) and np.isfinite(scores).all()
    p = s.public
    # Stable ties are lexical both here and in the fixture.
    order = np.argsort(-scores,axis=1,kind="stable").astype("u2")
    path = DEST/(name+".bin")
    encoded = pack(order)
    encoded.tofile(path)
    assert path.stat().st_size==N*450
    restored = unpack(np.fromfile(path,dtype="u1").reshape(len(order),-1))
    assert np.array_equal(restored,order)
    ranks = np.argsort(restored,axis=1).astype("u2")
    observed = np.zeros_like(reference)
    observed[rows] = -ranks[p.clues[rows,None],columns[rows]].astype(float)
    expected = rank(reference,p.mask)
    actual = rank(observed,p.mask)
    difference = (expected!=actual) & p.mask & rows[:,None]
    selected = np.arange(p.mask.shape[1])[None,:]<s.n[:,None]
    assert not (difference & selected).any(), "Rank table and per-turn scoring disagree on selected words"
    for k in DEPTHS:
        assert np.array_equal(unpack(encoded[:,:9*k//8]),order[:,:k])
    return ranks, dict(size=path.stat().st_size,hash=digest(path),
         prefixesCompared=int(rows.sum()),otherRankChanges=int(difference.sum()))


def evaluate(s,ranks,covered,columns,backup,base,exact,rows,cc):
    p=s.public
    used = rows & covered
    predictions = np.full(p.mask.shape, -1000.,float)
    predictions[used] = -ranks[p.clues[used,None],columns[used]].astype(float)
    def summary(scores,keep):
        vals = s.measures(scores)
        fields = ["recall","multi","firstAgreement","avoid"] if cc else ["recall","multi"]
        return average({k:vals[k] for k in fields},keep)
    curves = {}
    # Backup is a public direct BGE similarity. No guesses, target or key enter sorting.
    for depth in DEPTHS:
        scored = np.where((predictions>-depth)&p.mask,predictions+500,backup)
        curves[str(depth)] = dict(bytes=N*9*depth//8,**summary(scored,rows))
    full = np.where(used[:,None],predictions,backup)
    assert summary(full,used)==summary(exact,used)
    result = dict(turns=int(rows.sum()),supported=int(used.sum()),plain=summary(base,rows),
      fallback=summary(backup,rows),cachedOnly=dict(plain=summary(base,used),table=summary(full,used)),
      curves=curves,fullVsPlain=bootstrap((s.measures(full)["recall"]-s.measures(base)["recall"])[rows],
                                        s.families[rows]))
    # Show the price of falling back to the original direct embedding on misses.
    served = np.where(used[:,None],predictions,base)
    result["sameModelFallback"] = summary(served,rows)
    return result


def main():
    s = Study()
    p = s.public
    cards = core_ids()
    assert len(cards)==len(set(cards))==400
    ids = np.full(len(TERMS),-1,int)
    ids[cards] = np.arange(400)
    columns = ids[p.cards]
    supported = ((columns>=0)|~p.mask).all(1)
    covered = supported & (p.clues<N)
    assert supported[s.splits["allCC"]|s.splits["strategy"]].all()
    assert not np.any(supported & s.splits["connector"])
    original = read_features(p)
    raw = {name:vectors(name+"2") for name in ("gemma","gemini")}
    base = {name:original[name+"_cos"] for name in raw}
    full = features_for(p)
    train = s.splits["train"]
    outputs = {}
    matrices = {}
    coefficients = {}
    for key in ["mobile","local"]:
        fitted,params,uv = estimate(p,full,raw,train,s.targets & train[:,None],key)
        assert np.allclose(fitted,np.load(DEST/(key+"-original.npy")),atol=1e-6)
        outputs[key] = fitted
        coefficients[key] = params
        u,v = uv
        matrices[key] = .05*(u[:N]@v[cards].T)
    for name,x in raw.items():
        scores = x[:N]@x[cards].T
        if name=="gemini":
            baseline = scores.copy()
        for key,m in matrices.items():
            m += scores*coefficients[key].get(name+"_cos",0)
    for field,x in grid_lexical(cards):
        assert field in LINKS+FLORIDA and x.shape==(N,len(cards))
        for key,m in matrices.items():
            m += x*coefficients[key][field]
    for k in PRESETS:
        lm = Associations(k)
        for start in range(0,N,512):
            sl = slice(start,min(N,start+512))
            signals = lm.values(np.arange(N)[sl],cards,grid=True)
            for key,m in matrices.items():
                for field,x in signals.items():
                    m[sl] += x*coefficients[key][field]
    data = {"inputs":digest(OUT/"mobile-signals.json"),"code":digest(__file__),
        "interpretation":"Rank only. Original family-split fitted model. The curves use direct lowercase BGE on misses and below the retained prefix. Same-model fallback uses raw Gemini or Gemma on misses. Neither simulates passing.",
        "clues":N,"cards":len(cards),"bytesPerRow":450,"bits":9,
        "evaluations":{},"files":{}}
    index = DEST/"lookup.json"
    index.write_text(json.dumps({"clues":TERMS[:N],"cards":[TERMS[i] for i in cards]},separators=(",",":")))
    data["files"]["lookup"] = dict(size=index.stat().st_size,hash=digest(index))
    _,meta = store("direct",baseline,s,covered,base["gemini"],columns)
    data["files"]["direct"] = meta
    for key,m in matrices.items():
        if key=="mobile":
            # Keep scores as well as a ranking for the separate stop-policy
            # experiment. This private binary uses the same Core word order.
            encode(m).tofile(DEST/"decision.bin")
        ranks,meta = store(key,m,s,covered,outputs[key],columns)
        data["files"][key] = meta
        model = "gemma" if key=="local" else "gemini"
        result = data["evaluations"][key] = {}
        for split in ("confirmation","strategy"):
            result[split] = evaluate(s,ranks,covered,columns,original["bge_cos"],base[model],
                                     outputs[key],s.splits[split],split=="confirmation")
            r = result[split]
            print(key,split,r["turns"],r["supported"],{k:m["recall"] for k,m in r["curves"].items()})
    # Private parity cases contain only the clue and public cards.
    cases = []
    for i in np.flatnonzero(covered):
        cases.append(dict(clue=TERMS[p.clues[i]],words=[TERMS[j] for j in p.cards[i,p.mask[i]]],
            expected={k:rank(v[i:i+1],p.mask[i:i+1])[0,:s.n[i]].tolist()
                      for k,v in {**outputs,"direct":base["gemini"]}.items()}))
    (DEST/"public-replay.json").write_text(json.dumps(cases))
    (OUT/"mobile-pack.json").write_text(json.dumps(data,indent=2,allow_nan=False)+"\n")


if __name__=="__main__":
    main()
