"""Cross-fit a simulation of the compact reader. No pack is generated or modified."""
import json
from pathlib import Path
import runpy
from types import SimpleNamespace

import numpy as np
from generalization import opening_groups, partition
from interpretation import LINKS, combine, fit
from public_board import CACHE, EXPERIMENTS, OUT, ROOT, TERMS, Study, average, bootstrap, digest, vectors
from public_features import read_features
from residual import projection

PACK = runpy.run_path(str(Path(__file__).with_name("graph-pack.py")))
N = PACK["N"]
METRICS = ("recall", "firstAgreement", "avoid")


def replay(model):
    """Use the same double normalization and float32 replay as the v1 reader."""
    base = EXPERIMENTS / (model+"2")
    mean = np.array(json.loads((base/"index/manifest.json").read_text())["centering"]["mean"])
    raw = np.empty((len(TERMS), len(mean)), "f")
    unit = PACK["unit"]
    stop = 0
    for f in sorted((base/"vectors").glob("*.f32"), key=lambda p:int(p.stem.split("-")[0])):
        start, end = map(int, f.stem.split("-"))
        assert start == stop and end > start
        rows = np.fromfile(f, "<f4").reshape(end-start, len(mean))
        raw[start:end] = unit((unit(rows) - mean).astype("f"))
        stop = end
    assert stop == len(raw) and len(mean) == 768 and N == 30000
    cards = unit(PACK["quantize"](raw))
    clues = raw.copy()
    clues[:N] = cards[:N]
    return raw, clues, cards


def dot(p, rows, clues, cards):
    """Evaluate only requested pairs, sharing the vocabulary of visible words."""
    q = p.clues[rows]
    indices, lookup = np.unique(p.cards[rows], return_inverse=True)
    table = clues[q] @ cards[indices].T
    return np.take_along_axis(table, lookup.reshape(len(q), -1), 1)


def crossfit(s, features, groups, partitions, model):
    cc = s.splits["allCC"]
    p = s.public
    raw, clues, cards = replay(model)
    x = vectors(model+"2")
    direct = model+"_cos"
    values = {k:np.zeros(p.mask.shape) for k in (
        "raw", "int8", "int8Links", "int8LinksRank16", "fullRank16")}
    values["raw"][cc] = dot(p, cc, raw.astype(float), raw.astype(float))
    values["int8"][cc] = dot(p, cc, clues.astype(float), cards.astype(float))
    coverage = np.zeros(len(cc), dtype=int)
    for family in range(5):
        for board in range(5):
            test = cc & (s.folds == family) & (partitions == board)
            train = cc & (s.folds != family) & (partitions != board)
            assert test.any() and train.any()
            assert not set(groups[train]) & set(groups[test])
            assert not set(s.families[train]) & set(s.families[test])
            assert not set(s.boards[train]) & set(s.boards[test])
            coverage[test] += 1
            targets = s.targets & train[:, None]
            weights = fit([direct, *LINKS], features, p.mask, train, targets)
            logits = combine(features, weights)
            context = SimpleNamespace(public=p, splits={"train":train})
            left, right = projection(context, x, logits, targets, keep=16)
            values["fullRank16"][test] = logits[test] + .05 * dot(p, test, x @ left, x @ right)
            scale = weights.pop(direct)
            assert scale > 0
            graph = PACK["bonus"](combine(features, weights)[test]/scale)
            linked = values["int8"][test] + np.where(p.clues[test, None] < N, graph/256, 0)
            values["int8Links"][test] = linked
            u = clues @ (left * (.05/scale)).astype("f")
            v = cards @ right.astype("f")
            values["int8LinksRank16"][test] = linked + dot(p, test, u, v)
    assert np.array_equal(coverage, cc.astype(int))
    missing = cc & (p.clues >= N)
    assert np.array_equal(values["int8Links"][missing], values["int8"][missing])
    assert np.array_equal(s.measures(values["raw"])["recall"][cc],
                          s.measures(features[direct])["recall"][cc])
    return {k:s.measures(v) for k,v in values.items()}


def summarize(scores, mask, families, boards):
    models = {k:average({m:v[m] for m in METRICS}, mask) for k,v in scores.items()}
    paired = {}
    for key in ("int8", "int8Links", "int8LinksRank16", "fullRank16"):
        for ref in (["raw", "fullRank16"] if key == "int8LinksRank16" else ["raw"]):
            result = paired[key+" vs "+ref] = {}
            for metric in METRICS:
                diff = (scores[key][metric] - scores[ref][metric])[mask]
                result[metric] = dict(byFamily=bootstrap(diff, families[mask]),
                                      byOpening=bootstrap(diff, boards[mask]))
    return dict(turns=int(mask.sum()), models=models, paired=paired)


def main():
    s = Study()
    features = read_features(s.public)
    groups, starts, _ = opening_groups(s)
    lookup = partition(starts, 5, "opening")
    partitions = np.array([lookup[w] for w in starts])[groups]
    cc, cached = s.splits["allCC"], s.public.clues < N
    control = json.loads((OUT/"combination.json").read_text())
    assert control["source"] == digest(CACHE/"turns.json")
    expected = control["results"]["openings"]["models"]
    report = dict(
        purpose="Cached simulation only. No production pack or deployment.",
        design="Same 25 crossed Cultural Codes fits excluding both the clue family and the entire opening group. No weights selected here.",
        scoring="Train from full-precision similarities and lexical features. Quantize every card and each cached clue independently to signed bytes and renormalize. Uncached clues reuse a float32 row and omit graph bonuses. Round cached bonuses in steps of 1/256 clipped to +/-127 steps. Float32 projection matrices use the fixed 0.05 step divided by each fitted cosine coefficient.",
        metrics="Mean top-N intended recall using target count for N, agreement with valid first choices and fraction with any black card in the prefix. FullRank16 includes links even on cache misses.",
        uncertainty="Candidate minus reference, 5000 paired 95% percentile bootstraps by clue family and separately by opening. Reused fixtures and fixed predictions.",
        source=control["source"], features=digest(ROOT/"features.json"),
        scripts={name:digest(Path(__file__).with_name(name)) for name in (
            "byte-check.py", "graph-pack.py", "generalization.py", "interpretation.py",
            "residual.py", "public_board.py", "public_features.py")}, results={})
    for model, full in (("gemma", "Local links + rank16"), ("gemini", "Rank 16")):
        scores = crossfit(s, features, groups, partitions, model)
        out = report["results"][model] = {}
        for name, mask in (("all", cc), ("cached", cc & cached), ("missing", cc & ~cached)):
            out[name] = summarize(scores, mask, s.families, groups)
            print(model, name, out[name]["turns"], {k:v["recall"] for k,v in out[name]["models"].items()}, flush=True)
        for key, original in (("raw", model), ("fullRank16", full)):
            assert all(out["all"]["models"][key][m] == expected[original][m] for m in METRICS)
        out["manifest"] = digest(EXPERIMENTS/(model+"2")/"index/manifest.json")
    (OUT/"byte-check.json").write_text(json.dumps(report, indent=2, allow_nan=False)+"\n")


if __name__ == "__main__":
    main()
