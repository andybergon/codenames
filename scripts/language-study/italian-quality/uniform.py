"""Recover a *uniform* native association estimate from the direct encoders.

The published guesser includes translated judgements for the first 10k only.
This file reconstructs the simpler score everywhere before fitting a control.
Neither the live guesser nor the original study files are changed.
"""

import base64
import gc
import itertools

import numpy as np
from geometry import vectors
from quality_common import (
    BANK,
    CACHE,
    LOCK,
    OLD,
    ORIGINAL,
    START,
    TAIL,
    TERMS,
    N,
    W,
    aligned,
    clip,
    digest,
    dump_matrix,
    features,
    legal,
    load,
    save,
)
from sklearn.ensemble import HistGradientBoostingRegressor


def uniform_guess():
    g = 0.625 * aligned("gemma") + 0.375 * aligned("mpnet")
    direct = features("e5")
    raw = direct * (BANK["scale"] * BANK["tail"])
    cols = np.argpartition(-g, BANK["width"] - 1, axis=1)[:, : BANK["width"]]
    cols.sort(axis=1)
    row = np.arange(N)[:, None]
    code = np.rint(g[row, cols] * 100).clip(0, 63).astype("<u2")
    old = np.frombuffer(base64.b64decode(BANK["data"]), "<u2").reshape(N, -1)[START:]
    matched = np.all(old == ((code[START:] << 10) | cols[START:]), axis=1)
    # Different CPU BLAS accumulation can move a score by one quantization step.
    # Record the discrepancy and use the exact deployed values for those rows.
    assert matched.mean() > 0.999
    raw[row, cols] = BANK["scale"] * ((1 - BANK["blend"]) * direct[row, cols] + BANK["blend"] * code.astype("f") / 100)
    actual = features("guess")[START:]
    err = np.abs(actual - raw[START:])
    assert (err > 1e-5).mean() < 0.00001
    raw[START:] = actual
    return raw, {
        "exactQuantizedRows": int(matched.sum()),
        "scoresWithinTolerance": int((err <= 1e-5).sum()),
        "maxAbsolute": float(err.max()),
        "tolerance": 1e-5,
    }


def center(x, mean=None):
    v = x - (x.mean(axis=0, dtype=np.float64).astype("f") if mean is None else mean)
    n = np.linalg.norm(v, axis=1, keepdims=True)
    assert np.all(n > 0)
    return v / n


def align(a):
    background = a[W:START]
    stats = LOCK["geometry"]["e5"]
    return (a - background.mean()) * (stats["sd"] / background.std()) + stats["mean"]


def reverse(tag):
    # A card's cached Italian response list supplies a signal in the opposite
    # direction for every single word, including those outside the first 10k.
    head, meta = vectors(ORIGINAL, tag, TERMS[:START])
    tail, extra = vectors(ORIGINAL, tag + "-extra", TERMS[START:])
    assoc, linked = vectors(ORIGINAL, tag + "-assoc", TERMS[:START])
    assert meta["model"] == extra["model"] == linked["model"]
    assert meta["revision"] == extra["revision"] == linked["revision"]
    assert meta["vectors"] == LOCK["geometry"][tag]["vectors"]
    assert extra["vectors"] == LOCK["geometry"][tag]["tail"]
    v = center(np.concatenate([head, tail]), head.mean(axis=0, dtype=np.float64).astype("f"))
    return align(v @ center(assoc)[:W].T)


def orthographic():
    blocked = np.zeros((N, W), dtype=bool)
    for j, ids in enumerate(load(OLD / "filters.json")["shape"]):
        blocked[ids, j] = True
    return blocked


def raw_target(guess):
    # Uniform approximation of the private, ungraded 30k clue generator.
    d = features("e5")
    mix = 0.43 * aligned("gemma") + 0.42 * d + 0.15 * guess / BANK["scale"]
    x = 1.53 * mix + 0.08 * clip((guess - 0.15) / 0.135) - 0.20 * (1 - clip((guess - 0.15) / 0.135))
    s = np.minimum(1.09 * x, 1.26 * guess + 0.045)
    return s


def quantized(s):
    scale = BANK["owner"]["scale"]
    return np.rint(s / scale * 100).clip(0, 63).astype("f") * (scale / 100)


def collect(g, reverse_grid):
    direct = features("e5")
    q = raw_target(g)
    active = legal()
    is_shape = orthographic()
    arrays = [direct, aligned("gemma"), aligned("mpnet"), aligned("mini")]
    grams = [set(itertools.pairwise(s)) for s in TERMS]

    def spell(i, j):
        u, v = TERMS[i], TERMS[j]
        return (
            2 * len(grams[i] & grams[j]) / max(1, len(grams[i]) + len(grams[j])),
            u[:2] == v[:2],
            u[-2:] == v[-2:],
            min(len(u), len(v)) / max(len(u), len(v)),
        )

    for start in range(W, N, 400):
        stop = min(N, start + 400)
        ss = slice(start, stop)
        raw = np.stack([m[ss] for m in arrays])
        avg = raw.mean(0)
        proxy = g[ss]
        baseline = q[ss]
        # Include the strongest raw scores even when they are false friends.
        rank = np.argsort(-np.where(active[ss], 0.52 * baseline + 0.48 * avg, -10), axis=1, kind="stable")
        j = rank[:, :32]
        i = np.broadcast_to(np.arange(start, stop)[:, None], j.shape)
        assert np.all(active[i, j])
        r = np.arange(stop - start)[:, None]
        candidate = avg[r, j]
        gap = candidate.max(1, keepdims=True) - candidate
        x = [m[r, j] for m in raw] + [
            proxy[r, j],
            baseline[r, j],
            raw.min(0)[r, j],
            raw.max(0)[r, j],
            raw.std(0)[r, j],
            candidate,
            gap,
            np.broadcast_to(np.arange(32), j.shape),
            np.broadcast_to(np.sort(baseline, axis=1)[:, -2, None], j.shape),
            reverse_grid[i, j],
        ]
        text = np.array([spell(a, b) for a, b in zip(i.ravel(), j.ravel())], dtype="f")
        values = np.column_stack([v.ravel() for v in x] + [text]).astype("f")
        assert values.shape == (j.size, 18) and np.isfinite(values).all()
        yield values, j.astype("<u2"), i[:, 0], is_shape[i, j]


def learner():
    return HistGradientBoostingRegressor(
        max_iter=95,
        max_leaf_nodes=15,
        min_samples_leaf=55,
        learning_rate=0.075,
        l2_regularization=4,
        early_stopping=False,
        random_state=20261221,
    )


def fit(g, rev):
    x, j, i, shapes = [np.concatenate(v) for v in zip(*collect(g, rev))]
    n = j.shape[1]
    assert np.array_equal(i, np.arange(W, N)) and n == 32
    # The target is the unpenalized support for a legal link. The spelling
    # check is applied once at runtime on both sides of the comparison.
    y = features("support")[i[:, None], j] + 0.23 * shapes.astype("f")
    pre = i < START
    validation = (i >= 9000) & pre
    development = i < 9000
    assert (pre.sum(), validation.sum()) == (9200, 1000)

    def train(mask):
        return learner().fit(x[np.repeat(mask, n)], y[mask].ravel())

    model = train(development)
    est = model.predict(x[np.repeat(validation, n)]).reshape(-1, n)
    raw = quantized(x[:, 5].reshape(-1, n)[validation])
    observed = y[validation]

    def summary(v):
        high = v >= 0.4
        obs = observed >= 0.4
        pair = (v >= 0.3).sum(1) >= 2
        real = (observed >= 0.3).sum(1) >= 2
        return {
            "mae": float(np.abs(v - observed).mean()),
            "high": int(high.sum()),
            "precisionAt40": float(obs[high].mean()),
            "recallAt40": float(high[obs].mean()),
            "twoAt30": float(pair.mean()),
            "trueTwoAt30": float(real.mean()),
            "secondMae": float(np.abs(np.sort(v)[:, -2] - np.sort(observed)[:, -2]).mean()),
        }

    metrics = {"validation": 1000, "eligible": int(observed.size), "raw": summary(raw), "prediction": summary(est)}
    print("Held-out proxy", metrics, flush=True)
    model = train(pre)
    out = np.zeros((TAIL, W), dtype="f")
    out[np.arange(TAIL)[:, None], j[~pre]] = model.predict(x[np.repeat(~pre, n)]).reshape(-1, n)
    return out, metrics


def pipeline():
    g, report = uniform_guess()
    print("Raw guesser", report, flush=True)
    s = raw_target(g)
    old = features("support")
    active = legal() & ~orthographic()
    mask = (old[START:] >= 0.30) & active[START:]
    err = np.abs(quantized(s[START:])[mask] - old[START:][mask])
    report.update(activeHighScores=len(err), withinStep=int((err < 0.00001).sum()))
    assert (err > 0.00001).mean() < 0.0001
    rev = 0.625 * reverse("gemma") + 0.375 * reverse("mpnet")
    report.update(reverse=dump_matrix("reverse", rev[START:]))
    print("Independent card context", report["reverse"][:14], flush=True)
    del s, active, mask
    gc.collect()
    new, report["control"] = fit(g, rev)
    report["uniform"] = dump_matrix("uniform", new)
    report["vectors"] = {f: digest(ORIGINAL / (f + ".f32")) for f in ("gemma-assoc", "mpnet-assoc")}
    save(CACHE / "uniform.json", report)
    print("Uniform control", report["uniform"][:14], flush=True)


if __name__ == "__main__":
    pipeline()
