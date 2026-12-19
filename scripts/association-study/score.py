"""Screen direct associations. Never use hidden labels as ranking features."""
import json
from collections import defaultdict
from target_pool import has_targets, pool_contract
from pathlib import Path

import numpy as np
from vectors import CACHE, DATA, TERMS, GEMMA, EXPERIMENTS, center, norm, load, blend

OUT = Path("docs/evaluations/association-study")
OUT.mkdir(parents=True, exist_ok=True)
ids = {w:i for i,w in enumerate(TERMS)}
source = json.loads((CACHE/"turns.json").read_text())
raw = load("gemma2")
bge, gemma = center(load("bge-small")), center(raw)
mini = center(load("minilm-l12"))
cached = "voyage-4-large-1024-expanded"
models = {"BGE":bge, "MiniLM6":center(load("minilm-l6")), "MiniLM12":mini,
          "MPNet":center(load("mpnet-base")),
          "Gemma raw":raw, "Gemma":gemma,
          **{f"Gemma {d}":center(norm(raw[:,:d])) for d in (128,256,512)},
          "BGE+MiniLM12":center(blend(bge,mini)), "BGE+Gemma":center(blend(bge,gemma))}
if (EXPERIMENTS/cached/"vector-metadata.json").exists():
    models["Voyage"] = center(load(cached))
    models["Gemma+Voyage"] = blend(gemma,models["Voyage"])
# Mean similarity to random vocabulary words estimates how generic each card is.
# Use the second moment (cosine standard deviation proxy) for local scaling.
scale = np.sqrt(np.sum((gemma @ (gemma[:30000].T @ gemma[:30000]/30000))*gemma, axis=1))
extra = ["Gemma scaled", "Gemma coherent", "Gemma contrast"]
names = list(models) + extra


def ranks(clue, words):
    idx = np.array([ids[w] for w in sorted(set(words))])
    c = ids[clue]
    sims = np.stack([x[idx] @ x[c] for x in models.values()])
    s = sims[names.index("Gemma")]
    # Use public similarities to the other cards favored by this clue.
    weights = np.exp(12*(s-s.max()))
    pair = gemma[idx] @ gemma[idx].T
    np.fill_diagonal(pair, 0)
    coherence = (pair @ weights)/np.maximum(weights.sum()-weights, 1e-6)
    scores = np.vstack([sims, s/scale[idx], s+.20*coherence, s-.20*coherence])
    return idx[np.argsort(-scores, axis=1, kind="stable")]


def compare(samples):
    # Resample whole repeated clues, keeping the contribution of every response.
    x = np.array([v for _, v in samples], dtype=float)
    clusters = defaultdict(list)
    for i, (clue, _) in enumerate(samples):
        clusters[clue].append(i)
    delta = x[:,names.index("Gemma")] - x[:,0]
    totals = np.array([[delta[g].sum(),len(g)] for g in clusters.values()])
    rng = np.random.default_rng(20261219)
    draws = np.concatenate([totals[rng.integers(len(totals),size=(50,len(totals)))].sum(1) for _ in range(40)])
    return dict(n=len(x), clues=len(totals), rates=dict(zip(names,x.mean(0).round(6).tolist())),
                gemmaMinusBge=round(float(delta.mean()),6),
                interval=np.quantile(draws[:,0]/draws[:,1],[.025,.975]).round(6).tolist())


def evaluate(turns, dataset):
    samples = defaultdict(list)
    for t in turns:
        c = t["clue"]
        pred = ranks(c,t["remaining"])
        if has_targets(t):
            target = [ids[w] for w in t["targets"]]
            top = pred[:,:len(target)]
            hit = np.isin(top,target)
            samples["recall"].append((c, hit.mean(1)))
            samples["exact"].append((c, hit.all(1)))
            if t["avoid"]:
                samples["avoid"].append((c, np.isin(top,[ids[w] for w in t["avoid"]]).any(1)))
            elif dataset == "culturalCodes":
                samples["avoid"].append((c, np.zeros(len(names),bool)))
        if t.get("guessSets") or t.get("guesses"):
            for guesses in t.get("guessSets", [t.get("guesses")]):
                valid = [ids[w] for w in guesses if w in t["remaining"]]
                if not valid:
                    continue
                samples["first"].append((c,pred[:,0] == valid[0]))
                samples["guessRecall"].append((c,np.isin(pred[:,:len(valid)],valid).sum(1)/len(valid)))
    return {k:compare(v) for k,v in samples.items()}


report = dict(termsHash=DATA["inputHash"], sources=source["metadata"], results={})
for dataset, turns in source["datasets"].items():
    result = evaluate(turns, dataset)
    report["results"][dataset] = result
    print(dataset, {k:[v["n"],v["rates"]["BGE"],v["rates"]["Gemma"]] for k,v in result.items()}, flush=True)
report["contract"] = pool_contract(source["datasets"])
(OUT/"retrieval-public.json").write_text(json.dumps(report,indent=2)+"\n")
