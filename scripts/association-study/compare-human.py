"""Paired human-clue retrieval. The only model input is a public word or clue."""
import argparse
import hashlib
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
from vectors import CACHE, DATA, TERMS, EXPERIMENTS, center, norm
from target_pool import has_targets, pool_contract

out = Path("docs/evaluations/association-study")
source = json.loads((CACHE / "turns.json").read_text())
ids = {w: i for i, w in enumerate(TERMS)}


def gemini_vectors(folder, dimensions):
    root = EXPERIMENTS / folder
    meta = json.loads((root / "vector-metadata.json").read_text())
    assert meta["inputHash"] == DATA["inputHash"] and meta["model"] == "google/gemini-embedding-2"
    assert meta["dimensions"] == dimensions and meta["taskPrefix"] == "task: sentence similarity | query: "
    raw = np.empty((len(TERMS), dimensions), dtype="<f4")
    end = 0
    for file in sorted((root / "vectors").glob("*.f32"), key=lambda f: int(f.stem.split("-")[0])):
        start, stop = map(int, file.stem.split("-"))
        assert start == end and stop > start
        raw[start:stop] = np.fromfile(file, "<f4").reshape(stop-start, dimensions)
        end = stop
    assert end == len(TERMS)
    return raw


def ranks(models, clue, words):
    idx = np.array([ids[w] for w in sorted(set(words))])
    sims = np.stack([x[idx] @ x[ids[clue]] for x in models])
    return idx[np.argsort(-sims, axis=1, kind="stable")]


def compare(samples, names, delta_key):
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
                **{delta_key: round(float(delta.mean()), 6)},
                interval=np.quantile(draws[:, 0]/draws[:, 1], [.025, .975]).round(6).tolist())


def evaluate(turns, dataset, models, names, delta_key):
    samples = defaultdict(list)
    for t in turns:
        c = t["clue"]
        pred = ranks(models, c, t["remaining"])
        if has_targets(t):
            target = [ids[w] for w in t["targets"]]
            top = pred[:, :len(target)]
            hit = np.isin(top, target)
            samples["recall"].append((c, hit.mean(1)))
            samples["exact"].append((c, hit.all(1)))
            if t["avoid"]:
                samples["avoid"].append((c, np.isin(top, [ids[w] for w in t["avoid"]]).any(1)))
            elif dataset == "culturalCodes":
                samples["avoid"].append((c, np.zeros(len(names), bool)))
        if t.get("guessSets") or t.get("guesses"):
            for guesses in t.get("guessSets", [t.get("guesses")]):
                valid = [ids[w] for w in guesses if w in t["remaining"]]
                if not valid:
                    continue
                samples["first"].append((c, pred[:, 0] == valid[0]))
                samples["guessRecall"].append((c, np.isin(pred[:, :len(valid)], valid).sum(1) / len(valid)))
    return {k: compare(v, names, delta_key) for k, v in samples.items()}


def run_pair(raw):
    names = ["EmbeddingGemma 2", "Gemini Embedding 2"]
    models = [center(norm(v)) for v in raw]
    report = dict(termsHash=DATA["inputHash"], sources=source["metadata"],
                  vectorHashes=dict(zip(names, [hashlib.sha256(x).hexdigest() for x in raw])),
                  results={})
    for dataset, turns in source["datasets"].items():
        result = evaluate(turns, dataset, models, names, "geminiMinusGemma")
        report["results"][dataset] = result
        print(dataset, {k: v["rates"] for k, v in result.items()}, flush=True)
    report["contract"] = pool_contract(source["datasets"])
    (out / "cloud-public.json").write_text(json.dumps(report, indent=2) + "\n")


def run_dimensions():
    full = gemini_vectors("gemini2-3072", 3072)
    baseline = gemini_vectors("gemini2", 768)
    # Check that prefix truncation reproduces independently requested API vectors.
    cosine = np.einsum("ij,ij->i", norm(full[:, :768]), norm(baseline))
    assert cosine.min() > .999, "Unexpected mismatch between API and MRL prefix"
    reference = center(norm(baseline))
    report = dict(termsHash=DATA["inputHash"], sources=source["metadata"],
                  fullHash=hashlib.sha256(full).hexdigest(), baselineHash=hashlib.sha256(baseline).hexdigest(),
                  minimumPrefixCosine=float(cosine.min()), meanPrefixCosine=float(cosine.mean()),
                  results={})
    for dim in [128, 256, 512, 768, 1536, 3072]:
        # Each dimension needs its own normalized corpus mean.
        candidate = center(norm(full[:, :dim]))
        for compact in ([False, True] if dim >= 768 else [False]):
            name = f"{dim}-int8" if compact else f"{dim}-float32"
            if compact:
                # Simulate one signed byte per coordinate with a scale per row.
                values = np.rint(candidate * (127 / np.abs(candidate).max(1, keepdims=True)))
                candidate = norm(values.astype(np.int8).astype(np.float32))
            result = {}
            for dataset, turns in source["datasets"].items():
                result[dataset] = evaluate(turns, dataset, [reference, candidate],
                                           ["api768", name], "difference")
            report["results"][name] = result
            print(name, result["culturalCodes"]["recall"], flush=True)
    report["contract"] = pool_contract(source["datasets"])
    (out / "dimensions-public.json").write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--gemma", default=EXPERIMENTS / "gemma2" / "vectors" / f"0-{len(TERMS)}.f32")
    parser.add_argument("--dimensions", action="store_true")
    args = parser.parse_args()
    if args.dimensions:
        run_dimensions()
    else:
        run_pair([np.fromfile(args.gemma, "<f4").reshape(len(TERMS), 768),
                  gemini_vectors("gemini2", 768)])
