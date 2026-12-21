"""Common paths and invariants for the Italian 30k semantic comparison."""

import json
from pathlib import Path

import numpy as np
from batch import load
from geometry import BANK, IDS, ORIGINAL, TERMS, N, W, matrix, sha, write
from geometry import CACHE as OLD
from geometry import DOC as PREVIOUS

if not __debug__:
    raise RuntimeError("The study requires Python assertions. Remove -O and PYTHONOPTIMIZE.")

__all__ = [
    "BANK",
    "CACHE",
    "DOC",
    "HERE",
    "IDS",
    "LOCK",
    "OLD",
    "ORIGINAL",
    "PLAN",
    "PREVIOUS",
    "READERS",
    "START",
    "TAIL",
    "TERMS",
    "N",
    "W",
    "aligned",
    "clip",
    "digest",
    "dump_matrix",
    "features",
    "from_matrix",
    "legal",
    "load",
    "matrix",
    "save",
    "sha",
    "write",
]

HERE = Path(__file__).parent.resolve()
DOC = PREVIOUS.parent / "italian-quality"
CACHE = OLD.parent / "italian-quality"
LOCK = load(PREVIOUS / "selection.json")
PLAN = load(DOC / "protocol.json")
READERS = PLAN["readers"]
START = 10000
TAIL = N - START
assert (START, TAIL, W) == (10000, 20000, 800)


def digest(f):
    return sha(Path(f).read_bytes())


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    write(path, (json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode())


def clip(v):
    return np.clip(v, 0, 1)


def legal():
    f = load(OLD / "filters.json")
    assert LOCK["inputs"]["filters.json"] == digest(OLD / "filters.json")
    allowed = np.ones((N, W), dtype=bool)
    for j, items in enumerate(f["blocked"]):
        allowed[items, j] = False
    assert not np.diag(allowed).any()
    return allowed


def features(name):
    if name not in ("e5", "gemma", "mpnet", "mini", "support", "warning", "guess"):
        raise ValueError(f"{name} cannot enter a language feature")
    expected = LOCK["geometry"][name]["grid"] if name in LOCK["geometry"] else LOCK["inputs"][name + ".f32mat"]
    raw = matrix(name)
    assert sha(raw) == expected
    return raw


def aligned(name):
    g = LOCK["geometry"]
    return (features(name) - g[name]["mean"]) * (g["e5"]["sd"] / g[name]["sd"]) + g["e5"]["mean"]


def dump_matrix(name, mat):
    out = CACHE / (name + ".bin")
    out.parent.mkdir(parents=True, exist_ok=True)
    write(out, np.ascontiguousarray(mat, dtype="<f4"))
    return sha(out.read_bytes())


def from_matrix(name, verify=None):
    f = CACHE / (name + ".bin")
    assert f.stat().st_size == TAIL * W * 4
    if verify:
        assert digest(f) == verify
    return np.memmap(f, mode="r", dtype="<f4", shape=(TAIL, W))
