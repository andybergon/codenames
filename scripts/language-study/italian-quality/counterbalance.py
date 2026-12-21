"""Independent order sensitivity check. Its grades never enter a scoring rule."""

import argparse

import numpy as np
from evidence import FLOW, decoys, grade_grid, summarize
from lexicon import (
    decoded,
    identity,
    load_columns,
    prompts,
    question,
    request,
    request_path,
)
from quality_common import START, TAIL, TERMS, save

SIZE = 1600
BATCH = 80


def rotated():
    rng = np.random.default_rng(202612210)
    ids = rng.choice(TAIL, SIZE, replace=False)
    col = load_columns()[ids]
    # Nonzero cyclic offset per cue. All twelve locations must change,
    # including the held-out low-similarity control.
    offsets = rng.integers(1, 12, (SIZE, 1))
    order = (np.arange(12)[None, :] + offsets) % 12
    raw = np.take_along_axis(col, order, axis=1)
    assert np.all(col != raw) and len(np.unique(ids)) == SIZE
    return ids, order, [question(TERMS[i + START], [TERMS[k] for k in row]) for i, row in zip(ids, raw, strict=True)]


def collect(live=False):
    ids, order, items = rotated()
    paths = {request_path(identity("rating", p)) for p in prompts("rating")}
    records = []
    assert len(items) == SIZE
    assert (FLOW / "ratings.i8").exists()
    for start in range(0, SIZE, BATCH):
        batch = items[start : start + BATCH]
        assert request_path(identity("rating", batch)) not in paths
        rec = request("rating", batch, live)
        records.append(rec)
        print("order audit", len(records), "/", SIZE // BATCH, round(rec["seconds"], 2), "s", flush=True)
    flipped = np.asarray([val or [-1] * 12 for rec in records for val in decoded("rating", rec)], dtype="i1")
    restored = np.take_along_axis(flipped, np.argsort(order, axis=1), axis=1)
    grades = grade_grid()
    orig = grades[ids[:, None], load_columns()[ids]]
    low = restored[np.arange(SIZE), decoys()[ids]]
    valid = (orig >= 0) & (restored >= 0)
    a = orig[valid].astype(float)
    b = restored[valid].astype(float)
    assert np.all(orig[np.arange(SIZE), decoys()[ids]] == -1)
    assert len(a) > 0.95 * SIZE * 11
    # Compare against a shuffling baseline preserving each cue's broadness.
    shuffled = np.random.default_rng(6199)
    samples = []
    for i in range(len(ids)):
        v = valid[i]
        samples.extend(shuffled.permutation(restored[i, v]))
    c = np.array(samples)

    def metrics(secondary):
        return {
            "same": float(np.mean(a == secondary)),
            "withinOne": float(np.mean(np.abs(a - secondary) <= 1)),
            "meanAbsolute": float(np.mean(np.abs(a - secondary))),
            "correlation": float(np.corrcoef(a, secondary)[0, 1]),
            "repeatedStrong": float(np.mean(secondary[a >= 4] >= 4)),
            "repeatedZero": float(np.mean(secondary[a == 0] == 0)),
            "severeFlip": float(np.mean(secondary[a >= 4] <= 1)),
        }

    stats = {
        "execution": summarize(records),
        "words": SIZE,
        "comparisons": len(a),
        "strong": int((a >= 4).sum()),
        "reordered": metrics(b),
        "shuffledWithinWord": metrics(c),
        "decoyStrong": int((low >= 4).sum()),
        "invalidRows": int((flipped[:, 0] < 0).sum()),
    }
    assert stats["execution"]["calls"] == 20
    save(FLOW / "order-summary.json", stats)
    print(stats["reordered"], stats["shuffledWithinWord"])


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--collect", action="store_true")
    collect(p.parse_args().collect)
