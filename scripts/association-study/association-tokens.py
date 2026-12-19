"""Private serving experiment. Compute clue associations without any board keys or choices.

Score the first token of each word in both directions. Share a chat prefix, then
gather several hundred proposed words from the same forward pass. Overlap of two
predicted vocabularies is an independent way to look for an intermediate concept.
"""
import argparse
from collections import defaultdict
import json
from os.path import commonprefix
import time

import mlx.core as mx
from mlx_lm import load
from mlx_lm.models.cache import ConcatenateKVCache
import numpy as np
from board_language import MODEL, REVISION, prompt
from public_board import ROOT, INDEX, TERMS, DATA, Study, digest
from public_features import public_pairs
from word_language import call, gather_cache, INSTRUCTION

N = 30000
DEST = ROOT / "mobile"
PROMPTS = {
    "free": (INSTRUCTION, "Associated word:"),
    "link": ("In a word guessing game, a teammate gave the following clue. "
             "Name a likely target noun. Think of idioms, compounds, cultural references, "
             "and everyday contexts. Give just the one lowercase word.\nClue: ", "Target:"),
}


def inventory():
    public = Study().public
    a, b, _ = public_pairs(public)
    core = [INDEX[t.lower()] for t in json.loads((ROOT / "owner/manifest.json").read_text())["words"]]
    cards = np.unique(np.r_[b, core])
    queries = np.unique(np.r_[np.arange(N), a, cards])
    assert all(TERMS[i] == TERMS[i].lower() and TERMS[i] for i in queries)
    return cards, queries


def generate(model, tok, cues, cards, prompt_type, batch, k, trial):
    start = time.monotonic()
    question, answer = PROMPTS[prompt_type]
    suffix = tok.encode(answer, add_special_tokens=False)
    encode = lambda w: prompt(tok, question+w)+suffix
    terms = [TERMS[j] for j in cues]
    target_ids = [tok.encode(" "+w, add_special_tokens=False) for w in terms]
    first = np.asarray([t[0] for t in target_ids], np.int32)
    lengths = np.asarray(list(map(len, target_ids)), np.int32)
    vocab = np.flatnonzero((lengths == 1) & (cues < N))
    # Deduplicate tokenizer collisions without using any held-out associations.
    vocab = vocab[np.unique(first[vocab],return_index=True)[1]]
    assert len(vocab)>k
    card_rows = np.searchsorted(cues,cards)
    assert np.array_equal(cues[card_rows],cards)
    probes = np.r_[card_rows[:4],np.arange(4)] if trial else np.array([],dtype=int)
    probe_set = set(probes)
    card_by_cue = dict(zip(card_rows,range(len(cards))))
    prefixes = [encode(t) for t in terms]+[encode("")]
    common = commonprefix(prefixes)
    assert common and all(len(row)>len(common) for row in prefixes)
    partitions = defaultdict(list)
    for i, sequence in enumerate(prefixes):
        partitions[len(sequence)].append(i)
    print("Cues, cards, common prefix, unique single-token alternatives", len(terms),len(cards),
          len(common),len(vocab), flush=True)
    ref = [ConcatenateKVCache() for _ in model.layers]
    mx.eval(call(model,ref,[common]))
    for layer in ref:
        mx.eval(*layer.state)
    ids = mx.array(first[card_rows])
    observed = mx.array(first)
    candidates = mx.array(first[vocab])
    forward = np.full((len(terms)+1, len(cards)), np.nan, "f")
    reverse = np.full((len(cards)+1, len(terms)), np.nan, "f")
    neighbors = np.full((len(terms)+1,k), -1, np.int32)
    weights = np.full_like(neighbors, np.nan, dtype="f")
    errors = []
    done = 0
    for group in sorted(partitions.values(),key=len,reverse=True):
        for j in range(0,len(group),batch):
            rows = group[j:j+batch]
            cache = gather_cache(ref,mx.zeros((len(rows),),dtype=mx.int32))
            result = call(model, cache, [prefixes[i][len(common):] for i in rows])[:, -1]
            logits = model.lm_head(result).astype(mx.float32)
            logp = logits-mx.logsumexp(logits,axis=-1,keepdims=True)
            fi = logp[:,ids]
            vi = logp[:,candidates]
            take = [n for n,i in enumerate(rows) if i in card_by_cue or i==len(terms)]
            ri = logp[mx.array(take)[:,None],observed[None,:]] if take else None
            mx.eval(fi,vi,*([ri] if take else []))
            forward[rows] = np.asarray(fi)
            if take:
                destinations = [card_by_cue.get(rows[n],len(cards)) for n in take]
                reverse[destinations] = np.asarray(ri)
            selected = np.asarray(vi)
            positions = np.argpartition(-selected,k-1,axis=1)[:,:k]
            neighbors[rows] = cues[vocab[positions]]
            weights[rows] = np.take_along_axis(selected,positions,axis=1)
            for i in probe_set.intersection(rows):
                hidden = model.model(mx.array([prefixes[i]]))[0,-1:]
                base = model.lm_head(hidden).astype(mx.float32)
                direct = (base-mx.logsumexp(base,axis=-1,keepdims=True))[:,ids]
                errors.extend(np.abs(np.asarray(direct)[0]-forward[i]).tolist())
            done += len(rows)
            if j==0 or done//2000 != (done-len(rows))//2000:
                print(done,"/",len(prefixes),round(time.monotonic()-start,1),"s",flush=True)
    assert all(np.isfinite(v).all() and (v<=.0001).all() for v in (forward,reverse,weights))
    assert np.all(neighbors>=0)
    assert np.allclose(forward[card_rows],reverse[:-1,card_rows],atol=1e-4)
    if errors:
        print("Independent vs cached differences",np.quantile(errors,[.5,.95,1]),flush=True)
        assert np.median(errors)<.4 and np.quantile(errors,.95)<1 and max(errors)<2
    metadata = dict(inputs=DATA["inputHash"],checkpoint=REVISION,code=digest(__file__),
        cueCount=len(cues),cardCount=len(cards),topK=k,question=question,answer=answer,
        batch=batch,common=len(common),singleTokenVocabulary=len(vocab),
        seconds=round(time.monotonic()-start,3),peakGB=round(mx.get_peak_memory()/1e9,3),
        maxProbeError=max(errors) if errors else None)
    return dict(cues=cues,cards=cards,lengths=lengths,forward=forward,reverse=reverse,
                neighbors=neighbors,weights=weights),metadata


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--prompt",choices=tuple(PROMPTS),default="free")
    parser.add_argument("--batch",type=int,default=48)
    parser.add_argument("--preflight",action="store_true")
    args = parser.parse_args()
    cards, cues = inventory()
    if args.preflight:
        cards = cards[:48]
        cues = np.unique(np.r_[cues[:512],cards])
    model, tokenizer = load(MODEL)
    raw, meta = generate(model,tokenizer,cues,cards,args.prompt,args.batch,
                         64 if args.preflight else 256,args.preflight)
    DEST.mkdir(exist_ok=True,parents=True)
    path = DEST/(args.prompt+("-preflight" if args.preflight else "")+".npz")
    np.savez(path,**raw)
    meta["hash"] = digest(path)
    path.with_suffix(".json").write_text(json.dumps(meta))
    print(path,meta["seconds"],meta["peakGB"])
