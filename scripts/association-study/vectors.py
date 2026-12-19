"""Load vectors in the common prepare:embedding-candidate order."""
import hashlib
import json
from pathlib import Path

import numpy as np

CACHE = Path(".cache/treats-study")
EXPERIMENTS = Path(".cache/embedding-experiments")
GEMMA = EXPERIMENTS / "gemma2"
DATA = json.loads((GEMMA / "terms.json").read_text())
TERMS = DATA["terms"]
assert TERMS[:30000] == DATA["clueCorpus"]
assert len(set(TERMS)) == len(TERMS)
assert hashlib.sha256(json.dumps(TERMS, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest() == DATA["inputHash"]


def norm(x):
    length = np.linalg.norm(x, axis=1, keepdims=True)
    assert np.isfinite(length).all() and length.min() > 0
    return x / length


def center(x):
    return norm(x - x[:30000].mean(axis=0, dtype=np.float64).astype("f"))


def load(name):
    if name in ["gemma2", "voyage-4-large-1024-expanded"]:
        root = EXPERIMENTS / name
        meta = json.loads((root / "vector-metadata.json").read_text())
        parts = []
        end = 0
        for file in sorted((root / "vectors").glob("*.f32")):
            first, last = map(int, file.stem.split("-"))
            assert first == end
            parts.append(np.fromfile(file, "<f4").reshape(last-first, meta["dimensions"]))
            end = last
        x = np.concatenate(parts)
    else:
        meta = json.loads((CACHE / (name + ".json")).read_text())
        x = np.fromfile(CACHE / (name + ".f32"), "<f4").reshape(-1, meta["dimensions"])
        assert hashlib.sha256(x).hexdigest() == meta["sha256"]
    assert meta["inputHash"] == DATA["inputHash"] and len(x) == len(TERMS)
    return norm(x)


def blend(left, right, weight=.5):
    return np.concatenate([np.sqrt(1-weight)*left, np.sqrt(weight)*right], axis=1).astype("<f4")


if __name__ == "__main__":
    for name in ["gemma2", "minilm-l12"]:
        x = blend(center(load("bge-small")), center(load(name)))
        root = EXPERIMENTS / ("blend-" + name)
        (root / "vectors").mkdir(parents=True, exist_ok=True)
        (root / "terms.json").write_bytes((GEMMA / "terms.json").read_bytes())
        meta = dict(provider="local", model="blend-" + name, runtime="centered concat 50:50",
                    dimensions=x.shape[1], inputHash=DATA["inputHash"])
        (root / "vector-metadata.json").write_text(json.dumps(meta))
        x.tofile(root / "vectors" / f"0-{len(x)}.f32")
