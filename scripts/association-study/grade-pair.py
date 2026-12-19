"""An order-free Qwen test: ask for association strength, marginalize the six digit logits.

Each query contains one clue and one possible card. No ranking or key is sent to
the model. The same prompt and checkpoint are used across all sources.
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
from public_board import Study, TERMS, ROOT, DATA, digest
from public_features import public_pairs, signature
from word_language import call, gather_cache

INSTRUCTION = (
    "In a word association game, a teammate wants you to pick certain cards by giving "
    "one clue. How likely is a typical English speaker to make the connection between "
    "the clue and the candidate card? Consider familiar phrases, compounds, other senses, "
    "cultural references, and objects encountered together. A clever explanation that "
    "few people would think of counts as weak. Give a rating from 0 to 5. "
    "0 unrelated, 1 remote, 2 weak, 3 plausible, 4 strong, 5 obvious. "
    "Reply with a single digit.\nClue: "
)


def grade(model, tok, pairs, batch, probe):
    digits = [tok.encode(str(i), add_special_tokens=False) for i in range(6)]
    assert all(len(t) == 1 for t in digits)
    tokens = mx.array([t[0] for t in digits])
    # Compute only the last position. Full rows are also used for a sanity
    # check on how much probability the model assigns to the requested digits.
    encoded = [prompt(tok, INSTRUCTION+c+"\nCard: "+w) for c,w in pairs]
    common = commonprefix(encoded)
    assert common and all(len(seq)>len(common) for seq in encoded)
    by_length = defaultdict(list)
    for i,seq in enumerate(encoded):
        by_length[len(seq)].append(i)
    reference = [ConcatenateKVCache() for _ in model.layers]
    mx.eval(call(model, reference, [common]))
    for layer in reference:
        mx.eval(*layer.state)
    saved = np.full((len(pairs),6), np.nan, "f")
    mass = np.full(len(pairs), np.nan, "f")
    start = time.monotonic()
    done = 0
    for group in sorted(by_length.values(),key=len,reverse=True):
        for j in range(0,len(group),batch):
            rows = group[j:j+batch]
            cache = gather_cache(reference,mx.zeros((len(rows),),dtype=mx.int32))
            result = call(model, cache, [encoded[i][len(common):] for i in rows])[:, -1]
            logits = model.lm_head(result).astype(mx.float32)
            scores = logits[:,tokens]
            logz = mx.logsumexp(scores,axis=-1)
            probs = mx.exp(logz-mx.logsumexp(logits,axis=-1))
            lp = scores-logz[:,None]
            mx.eval(lp,probs)
            saved[rows] = np.asarray(lp)
            mass[rows] = np.asarray(probs)
            done += len(rows)
            if done//2000 != (done-len(rows))//2000:
                print(done, "of", len(pairs), round(time.monotonic()-start,1), "s", flush=True)
    assert np.isfinite(saved).all() and np.isfinite(mass).all()
    assert np.max(np.abs(np.exp(saved).sum(1)-1))<.0001
    errors = []
    for i in range(min(probe, len(pairs))):
        hidden = model.model(mx.array([encoded[i]]))[0,-1:]
        scores = model.lm_head(hidden).astype(mx.float32)[:,tokens]
        p = np.asarray(mx.softmax(scores,axis=-1))
        errors.append(abs(float(((p-np.exp(saved[i]))@np.arange(6)).item())))
    if errors:
        assert max(errors)<.45, errors
    return saved, dict(meanDigitMass=round(float(mass.mean()),6), p10DigitMass=round(float(np.quantile(mass,.1)),6),
        common=len(common), maxProbeGradeError=max(errors,default=None), probes=len(errors))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("phase",choices=["preflight","development","all"])
    parser.add_argument("--batch",type=int,default=80)
    args = parser.parse_args()
    s = Study()
    p = s.public
    dev = np.flatnonzero(s.splits["development"])
    np.random.default_rng(7461).shuffle(dev)
    rows = dict(preflight=dev[:24], development=dev, all=np.arange(len(p.mask)))[args.phase]
    a,b,index = public_pairs(p)
    keep = np.unique(index[np.isin(p.mask.nonzero()[0], rows)])
    pairs = [(TERMS[a[i]], TERMS[b[i]]) for i in keep]
    model,tok = load(MODEL)
    started = time.monotonic()
    values,meta = grade(model,tok,pairs,args.batch,12 if args.phase=="preflight" else 4)
    path = ROOT/("grade-"+args.phase+".npz")
    np.savez(path,index=keep,logp=values)
    meta.update(dict(model="mlx-community/Qwen3-8B-4bit", revision=REVISION, code=digest(__file__),
        public=signature(p), inputs=DATA["inputHash"], pairs=len(pairs), turns=len(rows), prompt=INSTRUCTION,
        batch=args.batch, phase=args.phase, hash=digest(path), seconds=round(time.monotonic()-started,3),
        peakGB=round(mx.get_peak_memory()/1e9,3)))
    path.with_suffix(".json").write_text(json.dumps(meta))
    print({k:v for k,v in meta.items() if isinstance(v,(int,float))})


if __name__=="__main__":
    main()
