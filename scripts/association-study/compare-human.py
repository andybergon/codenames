"""Paired human-clue retrieval. The only model input is a public word or clue."""
import argparse
import hashlib
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
from vectors import CACHE, DATA, TERMS, EXPERIMENTS, center, norm

out = Path("docs/evaluations/association-study")
source = json.loads((CACHE / "turns.json").read_text())
ids = {w: i for i, w in enumerate(TERMS)}
root = EXPERIMENTS / "gemini2"
meta = json.loads((root / "vector-metadata.json").read_text())
assert meta["inputHash"] == DATA["inputHash"] and meta["model"] == "google/gemini-embedding-2"
assert meta["dimensions"] == 768 and meta["taskPrefix"] == "task: sentence similarity | query: "
pieces = []
end = 0
for file in sorted((root / "vectors").glob("*.f32"), key=lambda f: int(f.stem.split("-")[0])):
    start, stop = map(int, file.stem.split("-"))
    assert start == end
    pieces.append(np.fromfile(file, "<f4").reshape(stop-start, 768))
    end = stop
assert end == len(TERMS)
parser = argparse.ArgumentParser()
parser.add_argument("--gemma", default=EXPERIMENTS / "gemma2" / "vectors" / f"0-{len(TERMS)}.f32")
raw = [np.fromfile(parser.parse_args().gemma, "<f4").reshape(len(TERMS), 768),
       np.concatenate(pieces)]
models = [center(norm(v)) for v in raw]
names = ["EmbeddingGemma 2", "Gemini Embedding 2"]


def ranks(clue, words):
    idx = np.array([ids[w] for w in sorted(set(words))])
    sims = np.stack([x[idx] @ x[ids[clue]] for x in models])
    return idx[np.argsort(-sims, axis=1, kind="stable")]


def compare(samples):
    x = np.array([v for _, v in samples], dtype=float)
    clusters = defaultdict(list)
    for i, (clue, _) in enumerate(samples):
        clusters[clue].append(i)
    delta = x[:, 1] - x[:, 0]
    totals = np.array([[delta[g].sum(), len(g)] for g in clusters.values()])
    rng = np.random.default_rng(20261219)
    draws = np.concatenate([totals[rng.integers(len(totals), size=(50, len(totals)))].sum(1)
                            for _ in range(40)])
    return dict(n=len(x), clues=len(totals), rates=dict(zip(names, x.mean(0).round(6).tolist())),
                geminiMinusGemma=round(float(delta.mean()), 6),
                interval=np.quantile(draws[:, 0]/draws[:, 1], [.025, .975]).round(6).tolist())


def evaluate(turns, dataset):
    samples = defaultdict(list)
    for t in turns:
        c = t["clue"]
        if t["targets"]:
            target = [ids[w] for w in t["targets"]]
            pred = ranks(c,t["targets"]+t["neutral"]+t["avoid"])[:,:len(target)]
            hit = np.isin(pred,target)
            samples["recall"].append((c, hit.mean(1)))
            samples["exact"].append((c, hit.all(1)))
            if t["avoid"]:
                samples["avoid"].append((c, np.isin(pred,[ids[w] for w in t["avoid"]]).any(1)))
            elif dataset == "culturalCodes":
                samples["avoid"].append((c, np.zeros(len(names),bool)))
        if t.get("guessSets") or t.get("guesses"):
            pred = ranks(c,t["remaining"])
            for guesses in t.get("guessSets", [t.get("guesses")]):
                valid = [ids[w] for w in guesses if w in t["remaining"]]
                if not valid:
                    continue
                samples["first"].append((c,pred[:,0] == valid[0]))
                samples["guessRecall"].append((c,np.isin(pred[:,:len(valid)],valid).sum(1)/len(valid)))
    return {k:compare(v) for k,v in samples.items()}


report = dict(termsHash=DATA["inputHash"], sources=source["metadata"],
              vectorHashes=dict(zip(names, [hashlib.sha256(x.tobytes()).hexdigest() for x in raw])),
              results={})
for dataset, turns in source["datasets"].items():
    result = evaluate(turns, dataset)
    report["results"][dataset] = result
    print(dataset, {k: v["rates"] for k, v in result.items()}, flush=True)
(out / "cloud-human.json").write_text(json.dumps(report, indent=2) + "\n")
