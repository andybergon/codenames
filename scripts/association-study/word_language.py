"""Directional word associations by teacher-forced local LM likelihood. No game labels."""
import argparse
from collections import defaultdict
import json
import time

import mlx.core as mx
from mlx_lm import load
from mlx_lm.models.cache import ConcatenateKVCache
import numpy as np
from board_language import MODEL, REVISION, prompt
from public_board import Study, TERMS, ROOT, average, score, vectors, digest
from public_features import public_pairs, signature, expand_features

INSTRUCTION = ("Play a free association game. I give you a cue. Respond with the first single English "
               "word that comes to mind. Consider familiar phrases, objects and cultural associations. "
               "Use lowercase.\nCue: ")


def log_probs(model, hidden, target_ids):
    logits = model.lm_head(hidden).astype(mx.float32)
    return mx.take_along_axis(logits, target_ids[:, None], axis=1).squeeze(1) - mx.logsumexp(logits, axis=-1)


def call(model, cache, source):
    return model.model(mx.array(source), cache=cache)


def gather_cache(cache, index):
    subset = []
    for layer in cache:
        item = ConcatenateKVCache()
        item.state = tuple(x[index] for x in layer.state)
        subset.append(item)
    return subset


def conditioned(model, tok, pairs, batch):
    """Reuse each cue prefill and branch only for continuations longer than one token."""
    groups = defaultdict(list)
    suffix = {w: tok.encode(" "+w, add_special_tokens=False) for w in set(w for _, w in pairs)}
    rows = defaultdict(list)
    for i, (c, w) in enumerate(pairs):
        rows[c].append((i, suffix[w]))
    for cue, words in sorted(rows.items()):
        prefix = prompt(tok, INSTRUCTION+cue)+tok.encode("Associated word:", add_special_tokens=False)
        groups[len(prefix)].append((prefix, words))
    result = np.full(len(pairs), np.nan, "f")
    total = 0
    started = time.monotonic()
    for _, group in sorted(groups.items(), key=lambda x:-len(x[1])):
        for j in range(0, len(group), batch):
            part = group[j:j+batch]
            cache = [ConcatenateKVCache() for _ in model.layers]
            hidden = call(model, cache, [p for p, _ in part])[:, -1]
            logits = model.lm_head(hidden).astype(mx.float32)
            logp = logits - mx.logsumexp(logits, axis=-1, keepdims=True)
            indices, sources, targets, extra = [], [], [], []
            for ix, (_, words) in enumerate(part):
                for i, tokens in words:
                    indices.append(i)
                    sources.append(ix)
                    targets.append(tokens[0])
                    if len(tokens) > 1:
                        extra.append((i, ix, tokens))
            result[indices] = np.asarray(logp[mx.array(sources), mx.array(targets)])
            # Unequal-length tails share the same position in the attention cache.
            for start in range(0, len(extra), 160):
                active = extra[start:start+160]
                sub = gather_cache(cache, mx.array([ix for _, ix, _ in active]))
                step = 1
                while active:
                    at = [i for i, _, _ in active]
                    x = [[tokens[step-1]] for _, _, tokens in active]
                    y = mx.array([tokens[step] for _, _, tokens in active])
                    result[at] += np.asarray(log_probs(model, call(model, sub, x)[:, -1], y))
                    step += 1
                    keep = [r for r, (_, _, tokens) in enumerate(active) if len(tokens) > step]
                    if keep:
                        sub = gather_cache(sub, mx.array(keep))
                    active = [active[r] for r in keep]
            total += len(part)
            if total == len(part) or total//500 > (total-len(part))//500:
                print(f"{total}/{len(rows)} prompts in {time.monotonic()-started:.1f}s", flush=True)
    assert np.isfinite(result).all() and (result <= 1e-4).all()
    return result, np.array([len(suffix[w]) for _, w in pairs], "f")


def collect(model, tok, pairs, batch):
    words = sorted({w for edge in pairs for w in edge})
    edges = sorted(set(pairs) | {(w, c) for c, w in pairs} | {("", word) for word in words})
    data, lengths = conditioned(model, tok, edges, batch)
    ix = {e:i for i, e in enumerate(edges)}
    def key(a, b):
        return np.fromiter((ix[e] for e in zip(a, b)), int)
    clues, cards = zip(*pairs)
    forward, reverse, prior = key(clues, cards), key(cards, clues), key([""]*len(cards), cards)
    clue_prior = key([""]*len(clues), clues)
    return dict(lmForward=data[forward], lmReverse=data[reverse], lmPrior=data[prior],
                lmNormalized=(data[forward]-data[prior])/lengths[forward],
                lmReverseNormalized=(data[reverse]-data[clue_prior])/lengths[reverse])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--phase", choices=["preflight", "screen", "development", "all"], default="preflight")
    parser.add_argument("--batch", type=int, default=48)
    args = parser.parse_args()
    study = Study()
    p = study.public
    dev = np.flatnonzero(study.splits["development"])
    np.random.default_rng(7461).shuffle(dev)
    rows = dict(preflight=dev[:24], screen=dev[:300], development=dev, all=np.arange(len(study.turns)))[args.phase]
    a, b, expand = public_pairs(p)
    inside = np.isin(np.arange(len(p.mask)), rows)
    keep = np.unique(expand[np.broadcast_to(inside[:, None], p.mask.shape)[p.mask]])
    model, tokenizer = load(MODEL)
    started = time.monotonic()
    pairs = [(TERMS[a[i]], TERMS[b[i]]) for i in keep]
    if args.phase == "preflight":
        # Verify the full sequence score and the cache branch independently.
        probes = [("jacket", "scuba"), ("jacket", "tuxedo"), ("music", "piano"), ("tree", "wood")]
        data, _ = conditioned(model, tokenizer, probes, 8)
        for (c, w), logp in zip(probes, data):
            prefix = prompt(tokenizer, INSTRUCTION+c)+tokenizer.encode("Associated word:", add_special_tokens=False)
            suffix = tokenizer.encode(" "+w, add_special_tokens=False)
            hidden = model.model(mx.array([prefix+suffix[:-1]]))[0, -len(suffix):]
            forward = float(mx.sum(log_probs(model, hidden, mx.array(suffix))).item())
            print("Token count, batched and individual log likelihood", len(suffix), float(logp), forward, flush=True)
            assert abs(float(logp)-forward) < 1.5
    output = collect(model, tokenizer, pairs, args.batch)
    features = {}
    for key, values in output.items():
        full = np.zeros(len(a), "f")
        full[keep] = values
        features[key] = full
    file = ROOT / f"word-{args.phase}.npz"
    np.savez(file, **features)
    meta = dict(model="mlx-community/Qwen3-8B-4bit", revision=REVISION, code=digest(__file__),
                inputs=signature(p), file=digest(file), phase=args.phase, pairs=len(keep), batch=args.batch)
    file.with_suffix(".json").write_text(json.dumps(meta))
    if args.phase != "all":
        f = expand_features(p, features)
        base = score(p, vectors("gemini2"))
        for name, val in {**f, "bidirectional": f["lmForward"]+f["lmReverse"]-.5*f["lmPrior"]}.items():
            for scale in (0, 60):
                v = val if not scale else val+scale*base
                print(name, scale, average(study.measures(v), inside), flush=True)
    print(f"Total {time.monotonic()-started:.1f}s. Peak {mx.get_peak_memory()/1e9:.2f} GB.")
