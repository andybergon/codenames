"""Pack additional 16-link rows. The original guesser and warning floor stay fixed."""

import re
import subprocess

import numpy as np
from quality_common import (
    BANK,
    CACHE,
    HERE,
    OLD,
    START,
    TAIL,
    W,
    digest,
    features,
    from_matrix,
    legal,
    load,
    save,
    sha,
    write,
)
from uniform import orthographic

WIDTH = BANK["owner"]["width"]
SCALE = BANK["owner"]["scale"]
assert WIDTH == 16 and SCALE == 1.28 and BANK["owner"]["tail"] == 0.32 and BANK["owner"]["blend"] == 1


def materialize(tag):
    return subprocess.run(["node", str(HERE / "prepare.mjs"), tag], check=True)


def quantize(score, cols):
    assert score.shape == cols.shape and cols.ndim == 2 and cols.shape[1] == WIDTH
    assert np.isfinite(score).all() and (cols >= 0).all() and (cols < W).all()
    assert (np.diff(cols.astype("i"), axis=1) > 0).all()
    q = np.clip(np.rint(score / SCALE * 100), 0, 63).astype("<u2")
    raw = (q << 10) | cols.astype("<u2")
    assert np.array_equal(raw & 1023, cols)
    return raw.astype("<u2")


def pack(tag, s, recipe):
    assert re.fullmatch(r"[a-z][a-z0-9-]*", tag)
    assert tag not in ("original", "identity")
    path = CACHE / "tables" / tag
    path.mkdir(parents=True, exist_ok=True)
    mask = legal()[START:]
    assert s.shape == (TAIL, W) and np.isfinite(s).all()
    # Protect discounted high-direct cells against resurfacing through the
    # fallback. A truly new edge is eligible even when outside the old 16.
    fallback = features("e5")[START:] * (SCALE * BANK["owner"]["tail"])
    priority = np.where(mask, np.maximum(s, fallback), -10)
    r = np.arange(TAIL)[:, None]
    col = np.argsort(-priority, axis=1, kind="stable")[:, :WIDTH]
    col.sort(axis=1)
    assert mask[r, col].all()
    raw = quantize(s[r, col], col)
    assert raw.nbytes == 640000
    write(path / "owner.u16", raw)
    former = np.fromfile(OLD / "tail.u16", dtype="<u2").reshape(TAIL, WIDTH) & 1023
    written = np.zeros_like(mask)
    written[r, col] = True
    a = raw.astype("i") >> 10
    q = a * (SCALE / 100) - 0.23 * orthographic()[START:][r, col]
    info = {
        "owner": sha(raw),
        "rule": recipe,
        "bytes": raw.nbytes,
        "changedRows": int((np.any(raw != np.fromfile(OLD / "tail.u16", dtype="<u2").reshape(raw.shape), axis=1)).sum()),
        "newEdges": int((~written[r, former]).sum()),
        "largestUnlistedDirect": float(fallback[mask & ~written].max()),
        "atLeastOneAt40": int(((q >= 0.40).sum(1) >= 1).sum()),
        "twoAt30": int(((q >= 0.30).sum(1) >= 2).sum()),
        "twoAt40": int(((q >= 0.40).sum(1) >= 2).sum()),
    }
    save(path / "spec.json", info)
    print(tag, "packed", info["changedRows"], "rows changed,", info["twoAt40"], "pairs at .40", flush=True)
    return info


def discount_only(tag):
    # Matched ablation. Keep each of the 320k old slots, never add a link
    # or increase a score. The full method can promote alternative links.
    path = CACHE / "tables" / "veto"
    path.mkdir(parents=True, exist_ok=True)
    original = np.fromfile(OLD / "tail.u16", dtype="<u2").reshape(TAIL, WIDTH)
    cols = original & 1023
    other = CACHE / "tables" / tag
    scores = np.memmap(other / "support.f32", mode="r", dtype="<f4", shape=(START + TAIL, W))
    assert sha(scores) == load(other / "ready.json")["support"]
    arr = np.arange(TAIL)[:, None] + START
    q = quantize(scores[arr, cols] + 0.23 * orthographic()[arr, cols], cols)
    raw = np.minimum(q, original)
    assert (raw & 1023 == cols).all() and (raw < original).any()
    write(path / "owner.u16", raw)
    save(
        path / "spec.json",
        {
            "owner": sha(raw),
            "bytes": raw.nbytes,
            "rule": "no promotion",
            "selected": tag,
            "lower": int((raw < original).sum()),
            "newEdges": 0,
        },
    )
    materialize("veto")
    restricted = np.memmap(path / "support.f32", mode="r", dtype="<f4", shape=(START + TAIL, W))
    assert np.all(restricted <= features("support"))
    assert digest(path / "warning.f32") == digest(OLD / "warning.f32mat")


if __name__ == "__main__":
    u = load(CACHE / "uniform.json")
    pack("uniform", from_matrix("uniform", u["uniform"]), {"control": "uniform", "prediction": u["uniform"]})
    materialize("uniform")
