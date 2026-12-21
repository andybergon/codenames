"""Offline alternative to cosine. Score Italian word completions without generation."""
from collections import defaultdict
import json
from pathlib import Path
import sys
import time

import mlx.core as mx
from mlx_lm import load
from mlx_lm.models.cache import ConcatenateKVCache
import numpy as np
from italian_evidence import ROOT, terms, cards, read, sha
sys.path.insert(0,str(Path(__file__).resolve().parents[1] / "association-study"))
from board_language import MODEL, REVISION, prompt
from word_language import call, gather_cache, log_probs

TASK = ("Facciamo un gioco di associazioni di parole in italiano. Ti do un indizio. "
        "Rispondi con il primo sostantivo italiano che ti viene in mente. "
        "Pensa a significati comuni, espressioni e oggetti. Ignora somiglianze di suono o grafia. "
        "Rispondi in minuscolo con una sola parola.\nIndizio: ")
BATCH = 64
WIDTH = 16


def likelihood(inputs, outputs, selected):
    start = time.monotonic()
    model, tok = load(str(MODEL))
    tokens = [prompt(tok,TASK+w)+tok.encode("Parola:",add_special_tokens=False) for w in inputs]
    tail = [tok.encode(" "+w,add_special_tokens=False) for w in outputs]
    # Share the prompt and all one-token continuations. Only branch for
    # multi-token words which have survived a separate embedding shortlist.
    same = next(i for i, t in enumerate(zip(*tokens)) if len(set(t))>1)
    shared = [ConcatenateKVCache() for _ in model.layers]
    mx.eval(call(model,shared,[tokens[0][:same]]))
    groups = defaultdict(list)
    for i,ids in enumerate(tokens):
        groups[len(ids)].append((i,ids[same:]))
    values = np.full((len(inputs),len(outputs)),np.nan,"f")
    seen = 0
    for _,group in sorted(groups.items(),key=lambda x:-len(x[1])):
        for j in range(0,len(group),BATCH):
            rows = group[j:j+BATCH]
            cache = gather_cache(shared,mx.zeros((len(rows),),dtype=mx.int32))
            logits = model.lm_head(call(model, cache, [x for i,x in rows])[:,-1]).astype(mx.float32)
            logp = logits - mx.logsumexp(logits,axis=-1,keepdims=True)
            indices = [i for i,_ in rows]
            values[indices] = np.asarray(logp[:,mx.array([t[0] for t in tail])])
            todo = [(i,col,b,tail[col]) for b,i in enumerate(indices) for col in selected[i] if len(tail[col])>1]
            for a in range(0,len(todo),192):
                active = todo[a:a+192]
                sub = gather_cache(cache,mx.array([x[2] for x in active]))
                step = 1
                while active:
                    row, col, _, ids = zip(*active)
                    hidden = call(model,sub,[[t[step-1]] for t in ids])[:,-1]
                    data = np.asarray(log_probs(model,hidden,mx.array([t[step] for t in ids])))
                    values[row,col] += data
                    step += 1
                    keep = [r for r,x in enumerate(active) if len(x[-1])>step]
                    active = [active[r] for r in keep]
                    if active:
                        sub = gather_cache(sub,mx.array(keep))
            seen += len(rows)
            if seen//500 > (seen-len(rows))//500 or seen in (len(inputs),BATCH):
                print(seen, "prompts", round(time.monotonic()-start,1), "s", round(mx.get_peak_memory()/1e9,1), "GB")
    return values, np.asarray([len(t) for t in tail])


def main():
    phase = sys.argv[1]
    shortlist = np.argpartition(-read("bi"),WIDTH-1,axis=1)[:,:WIDTH]
    if phase == "probe":
        cues = ["frana","botta","canarino","musica","pizza","gioielli","dottore","cucciolo"]+terms[9900:]
        ids = [terms.index(w) for w in cues if w in terms]
        words = [terms[i] for i in ids]
        selected = shortlist[ids]
    elif phase == "forward":
        words = terms
        selected = shortlist
    else:
        raise ValueError(phase)
    val, counts = likelihood([""]+words, cards, [list(range(len(cards))),*selected])
    values = np.take_along_axis(val[1:],selected,axis=1)
    prior = val[0][selected]
    assert np.isfinite(values).all() and np.isfinite(prior).all()
    for i in range(8):
        ranked = np.argsort(-(values[i]-.7*prior[i]))[:5]
        print(words[i], [cards[j] for j in selected[i,ranked]])
    if phase == "forward":
        np.savez(ROOT/"likelihood.npz", ids=selected, logp=values, prior=prior, tokens=counts[selected])
        meta = dict(source=sha(Path(__file__).read_bytes()), rev=REVISION, width=WIDTH, batch=BATCH,
                    matrix=sha((ROOT/"matrix-bi.bin").read_bytes()), scores=sha((ROOT/"likelihood.npz").read_bytes()))
        (ROOT/"likelihood.json").write_text(json.dumps(meta,indent=2))


if __name__ == "__main__":
    main()
