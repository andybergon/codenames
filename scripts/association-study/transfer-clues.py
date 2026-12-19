"""Evaluate the frozen public-word rankers on two further Connector experiments.

Inputs and fitted coefficients stay in the private cache. The output contains
only aggregated comparisons. No role, target or human answer reaches a ranker.
"""
from pathlib import Path
from types import SimpleNamespace
import json
import time

import numpy as np
from scipy import sparse
import association_graph as graph
from mobile_associations import Associations, PRESETS, RECIPES
from interpretation import combine
from public_board import Study, TERMS, OUT, digest, family, vectors
from public_features import paired
from transfer_inputs import DIR
from transfer_models import BASES, NEW, compare, predict, signals, verify_files
from vectors import center, load

LOCAL=["gemma","local","localNorms"]
BOTH=[*LOCAL,"gemini","mobile","mobileNorms"]
SCRIPTS=Path(__file__).parent


def read(name):
    return json.loads((DIR/(name+".json")).read_text())


def verify_assets():
    inputs=verify_files()
    extended=digest(SCRIPTS/"transfer-extend.py")
    report=json.loads((OUT/"extra-associations.json").read_text())
    assert report["protocol"]==inputs["protocol"]
    for script,expected in report["scripts"].items():
        assert digest(SCRIPTS/script)==expected
    assert report["weights"]==digest(DIR/"models.npz")
    assert report["sparse"]==digest(DIR/"r123.npz")
    assert report["source"]==digest(OUT/"mobile-signals.json")
    original=json.loads((OUT/"mobile-signals.json").read_text())
    for script,expected in original["scripts"].items():
        assert digest(SCRIPTS/script)==expected
    hashes={}
    for name in ("gemma","graphs","qwen"):
        info=read(name)
        assert info["codeExtension"]==extended
        assert info["vocabulary"]==inputs["files"]["words.json"]
        if name=="graphs":
            assert info["code"]==digest(graph.__file__)
            for label,h in info["hashes"].items():
                assert h==digest(DIR/(label+".npz"))
        if name=="gemma":
            assert info["hashes"]["gemma.npy"]==digest(DIR/"gemma.npy")
            base=json.loads(Path(".cache/embedding-experiments/gemma2/vector-metadata.json").read_text())
            assert all(info[k]==base[k] for k in ("model","revision"))
        if name=="qwen":
            for key in PRESETS:
                assert info[key]["hash"]==digest(DIR/(key+".npz"))
                old=original["promptRuns"][key]
                for field in ("inputs","checkpoint","code","topK","question","answer","singleTokenVocabulary"):
                    assert info[key][field]==old[field]
        hashes[name]=digest(DIR/(name+".json"))
    return inputs,hashes


def extended_links(a,b,terms):
    features={}
    for key,rev in [("conceptnet",None),("edinburgh","reverse"),("florida","floridaReverse"),("r123","r123Reverse")]:
        mat=sparse.load_npz(DIR/(key+".npz"))
        assert mat.shape[0]==len(terms)
        features.update(signals(a,b,mat,key,rev))
    words=graph.compounds().union(terms[:30000])
    def compound(x,y):
        return any(s in words for s in (x+y,y+x,x+"_"+y,y+"_"+x))
    features["compound"]=np.fromiter((compound(terms[i],terms[j]) for i,j in zip(a,b)),dtype="f")
    # Extra columns and cues must not change previously available associations.
    old=(a<len(TERMS))&(b<len(TERMS))
    for k,v in graph.pair_features(a[old],b[old]).items():
        assert np.allclose(v,features[k][old],atol=1e-6), k
    return features


def completions(key,terms,a,b):
    # Reuse the same scoring function as the 30k mobile prototype.
    with np.load(DIR/(key+".npz")) as f:
        cues,cards=f["cues"],f["cards"]
        fwd,rev=f["forward"],f["reverse"]
        logits,ids=f["weights"][:-1],f["neighbors"][:-1]
    assert np.array_equal(cues,np.arange(len(terms))) and ids.max()<30000
    positions=np.full(len(terms),-1)
    positions[cards]=np.arange(len(cards))
    assert positions[b].min()>=0 and np.allclose(fwd[cards],rev[:-1,cards],atol=1e-4)
    weights=np.exp(.3*(logits-logits.max(axis=1,keepdims=True)))
    weights[ids==cues[:,None]]=0
    weights/=np.linalg.norm(weights,axis=1,keepdims=True)
    profiles=sparse.csr_matrix((weights.ravel(),ids.ravel(),np.arange(len(terms)+1)*ids.shape[1]),
                               shape=(len(terms),30000))
    profiles.eliminate_zeros()
    profiles.sort_indices()
    data=SimpleNamespace(key=key,cuepos=cues,cardpos=positions,fwd=fwd,rev=rev,profiles=profiles)
    return Associations.values(data,a,b)


def fitted():
    methods={}
    with np.load(DIR/"models.npz") as file:
        for name in BASES:
            for add in ("","Norms"):
                key=name+add
                args={k:file[key+k] for k in ("left","right")}
                args["coefficients"]=json.loads(file[key+"coefficients"].item())
                args["base"]=file[key+"base"].item()
                fields,base=RECIPES[name]
                assert list(args["coefficients"])==[*fields,*(NEW if add else [])]
                assert args["base"]==base
                methods[key]=args
    return methods


def time_local(features,models,bank,c,w,result):
    # Compare ranking with pair features and projections already resident.
    # Use the same public batch every time, alternating method order.
    samples={k:[] for k in LOCAL}
    projections={k:(bank@models[k]["left"],bank@models[k]["right"]) for k in LOCAL[1:]}
    for iteration in range(32):
        for key in (LOCAL if iteration%2==0 else LOCAL[::-1]):
            start=time.perf_counter_ns()
            if key=="gemma":
                scores=features["gemma_cos"]
            else:
                a,b=projections[key]
                scores=combine(features,models[key]["coefficients"])
                scores+=.05*np.einsum("nd,nkd->nk",a[c],b[w])
            ordered=np.argsort(-scores,axis=1,kind="stable")[:,:2]
            elapsed=time.perf_counter_ns()-start
            assert np.array_equal(ordered,result[key])
            if iteration>=2:
                samples[key].append(elapsed/1e6)
    return {k:dict(medianMs=round(float(np.median(v)),6),p95Ms=round(float(np.quantile(v,.95)),6))
            for k,v in samples.items()}


def rank_words(public,profile=False):
    words=read("words")
    terms=TERMS+words["extra"]
    idx={w:i for i,w in enumerate(terms)}
    assert len(terms)==len(idx)
    c=np.array([idx[x] for x,_ in public])
    w=np.array([[idx[t] for t in sorted(cards)] for _,cards in public])
    assert w.shape==(len(public),20) and w.max()<len(TERMS)
    assert all(len(set(cards))==20 for _,cards in public)
    cached=c<len(TERMS)
    unique,inverse=np.unique(c[:,None]*len(terms)+w,return_inverse=True)
    a,b=divmod(unique,len(terms))
    signals=extended_links(a,b,terms)
    for k in PRESETS:
        signals.update(completions(k,terms,a,b))
    banks=dict(gemma=center(np.vstack([load("gemma2"),np.load(DIR/"gemma.npy")])),gemini=vectors("gemini2"))
    assert np.allclose(banks["gemma"][:len(TERMS)],vectors("gemma2"),atol=1e-6)
    for name,data in banks.items():
        valid=a<len(data)
        vals=np.full(len(a),np.nan,dtype="f")
        vals[valid]=paired(data[a[valid]],data[b[valid]])
        signals[name+"_cos"]=vals
    f={k:v[inverse].reshape(w.shape) for k,v in signals.items()}
    models=fitted()
    result={}
    for k in BOTH:
        choose=np.ones(len(c),bool) if k in LOCAL else cached
        feat={key:data[choose] for key,data in f.items()}
        scores=feat[k+"_cos"] if k in banks else predict(models[k],feat,banks,c[choose],w[choose])
        assert scores.shape==(choose.sum(),20) and np.isfinite(scores).all()
        # Stable lexical tie-break after canonicalizing the public cards.
        selected=np.argsort(-scores,axis=1,kind="stable")[:,:2]
        ranked=np.full((len(c),2),-1)
        ranked[choose]=selected
        result[k]=ranked
    timings=time_local(f,models,banks["gemma"],c,w,result) if profile else None
    return result,cached,timings


def evaluate(rows,ranked,cached,study):
    # Only the evaluator can read the remaining columns.
    source=np.array([r["source"] for r in rows])
    board=np.array(["|".join(r["words"]) for r in rows])
    pairs=np.array(["|".join(r["targets"]) for r in rows])
    families=np.array([family(r["clue"]) for r in rows])
    new=~np.isin(board,study.boards)
    training=study.splits["train"]
    newfamily=~np.isin(families,study.families[training])
    labeled=np.array(["first" in r for r in rows])
    assert all(sorted(r["words"])==r["words"] for r in rows)
    targets=np.array([[w in r["targets"] for w in r["words"]] for r in rows])
    assert (targets.sum(1)==2).all() and (source[labeled]==2).all()
    def data(k):
        return np.asarray([r.get(k,[np.nan]*20) for r in rows],float)
    first,strict,both=map(data,["first","strictFirst","both"])
    for matrix,total in ((first,32),(strict,31),(both,64)):
        assert (matrix[labeled].sum(1)==total).all()
    counts=both[labeled][targets[labeled]].sum()
    people=dict(cases=int(labeled.sum()),responses=int(labeled.sum()*32),
        recall=round(float(counts/(64*labeled.sum())),6),
        exact=round(sum(r.get("correctPairs",0) for r in rows)/(32*int(labeled.sum())),6))
    rates={}
    for name,picks in ranked.items():
        valid=(picks>=0).all(1)
        assert np.array_equal(valid,np.ones_like(cached) if name in LOCAL else cached)
        ix=np.flatnonzero(valid)
        pos=picks[valid]
        assert (pos[:,0]!=pos[:,1]).all()
        recall=targets[ix[:,None],pos].mean(1)
        metrics=dict(recall=recall,exact=(recall==1).astype(float),
                     firstAgreement=first[ix,pos[:,0]]/32,
                     firstStrict=strict[ix,pos[:,0]]/31,
                     pairAgreement=both[ix[:,None],pos].sum(1)/64)
        rates[name]={}
        for key,x in metrics.items():
            values=np.full(len(rows),np.nan)
            values[valid]=x
            rates[name][key]=values

    def summary(use,models,contrasts,metrics):
        assert use.any()
        assert all(np.isfinite(rates[k]["recall"][use]).all() for k in models)
        result=compare({k:{field:rates[k][field] for field in metrics} for k in models},
                       use,dict(family=families,board=board,targetPair=pairs),contrasts)
        result.update(boards=len(set(board[use])),distinctPairs=len(set(pairs[use])),
                      families=len(set(families[use])),seenInTraining=int((use&~newfamily).sum()))
        return result

    base=[("local","gemma"),("localNorms","local"),("localNorms","gemma")]
    extra=[("mobile","gemini"),("mobileNorms","mobile"),("mobileNorms","gemini")]
    results={}
    for j in (2,4):
        live=source==j
        metric=["recall","exact"]
        row=dict(all=summary(live,LOCAL,base,metric),
                 differentBoards=summary(live&new,LOCAL,base,metric),
                 differentFamilies=summary(live&newfamily,LOCAL,base,["recall"]),
                 common=summary(live&cached,BOTH,extra+[("local","gemini")],metric),
                 commonDifferentBoards=summary(live&cached&new,BOTH,extra,["recall"]))
        if j==2:
            agreement=metric+["firstAgreement","firstStrict","pairAgreement"]
            row["matched"]=summary(labeled,LOCAL,base,agreement)
            row["matchedCommon"]=summary(labeled&cached,BOTH,extra,agreement)
        results["experiment"+str(j)]=row
    return dict(results=results,human=people,
        overlappingBoards=len(set(board[source==2])&set(board[source==4])),
        differentBoardsInBoth=len(set(board[(source==2)&new])&set(board[(source==4)&new])))


def main():
    inputs,assets=verify_assets()
    rows=read("pairs")
    # Keep words and clues as the only input boundary.
    public=[(r["clue"],tuple(r["words"])) for r in rows]
    predictions,covered,timings=rank_words(public,profile=True)
    reordered,mask,_=rank_words([(clue,words[::-1]) for clue,words in reversed(public)])
    assert np.array_equal(mask[::-1],covered)
    for k in BOTH:
        assert np.array_equal(reordered[k][::-1],predictions[k]), k
    report=evaluate(rows,predictions,covered,Study())
    assert report["human"]["responses"]==inputs["coverage"]["completeGuesses"]
    report.update(protocol=inputs["protocol"],inputs=inputs,sources=assets,
        training=digest(OUT/"extra-associations.json"),scripts={name:digest(SCRIPTS/name)
        for name in ["transfer_inputs.py","transfer_models.py","transfer-extend.py","transfer-clues.py",
                     "association_graph.py","association-tokens.py","mobile_associations.py","public_board.py"]},
        timing={key:read("qwen")[key]["seconds"] for key in PRESETS},
        localRanking=dict(batch=len(rows),repeats=30,warmups=2,values=timings,
            scope="Python batch scoring and top two only. Precomputed features and projections. No feature preparation or device transfer."),
        orderCheck="Reversing row order and all 20 cards preserved both ranked picks for every available method.",
        primary="Experiment 4, local vs gemma, all clues. Paired nominal intervals by clue family and separately by board.",
        design="All 20 words visible. Fit 4,450 Cultural Codes turns, no additional fitting or threshold selection. Common subsets use prior Google coverage. Different boards exclude all original fixtures. Different families exclude the training split only.",
        agreement="Mean first choice match and top-two unordered overlap with the observed panel. Strict excludes the participant exactly on the 10% accuracy cutoff. People are repeated across trials. Intervals do not include participant effects.",
        caveat="Experiments share boards. Association norms informed the design of Connector. No inference about human gameplay with generated clues.")
    (OUT/"transfer-clues.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")
    for e,table in report["results"].items():
        print(e,{k:(x["n"],x["boards"],{m:v["recall"] for m,v in x["means"].items()})
                 for k,x in table.items() if k in ("all","differentBoards","common")})
    print(report["human"])


if __name__=="__main__":
    main()
