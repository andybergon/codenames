"""Private 10k × 800 matched geometry. Never fit a weight to the referee models."""
import base64
import hashlib
import json
from pathlib import Path
import numpy as np
from scipy.stats import spearmanr

ROOT = Path(".cache/treats-language/it")
INDEX = Path("public/data/model-lab/it/multilingual-e5-small")
manifest = json.loads((INDEX / "manifest.json").read_text())
parts = [json.loads((INDEX / s["file"]).read_text()) for s in manifest["shards"] if s["end"] <= 10000]
terms = sum([p["clues"] for p in parts], [])
cards = terms[:800]
assert len(set(terms)) == len(terms) == 10000
assert set(cards) == {s.strip() for s in Path("scripts/italian/extended-words.txt").read_text().splitlines()
                      if s.strip() and not s.startswith("#")}
term_id = {w: i for i, w in enumerate(terms)}


def sha(b):
    return hashlib.sha256(b).hexdigest()


def matrix(name):
    if name == "e5":
        raw = b"".join(base64.b64decode(p["vectors"]) for p in parts)
        v = np.frombuffer(raw, np.int8).reshape(len(terms), -1).astype("f") / manifest["quantization"]["scale"]
        cache = Path(".cache/benchmark-board-vectors")
        board = next(p for p in sorted(cache.glob("*.json")) if json.loads(p.read_bytes()).get("model") == manifest["model"]
                     and json.loads(p.read_bytes())["centeringMeanSha256"] == "9eed05437d48d28288e5797559d3309a54e058168b05944d0075d1c6efd6afa5")
        raw = board.with_suffix(".f32").read_bytes()
        assert sha(raw) == json.loads(board.read_text())["vectorSha256"]
        b = np.frombuffer(raw, "<f4").reshape(len(cards), -1)
        align = v[:len(cards)] @ b.T
        assert np.all(np.diag(align) > .95) and np.array_equal(align.argmax(1), np.arange(len(cards)))
    else:
        meta = json.loads((ROOT / f"{name}.json").read_text())
        assert meta["corpus"] == sha("\n".join(terms).encode())
        raw = (ROOT / f"{name}.f32").read_bytes()
        assert sha(raw) == meta["vectors"]
        v = np.frombuffer(raw, "<f4").reshape(len(terms), -1)
        v = v - v.mean(0, dtype=np.float64).astype("f")
        v /= np.linalg.norm(v, axis=1, keepdims=True)
        b = v[:len(cards)]
    m = v @ b.T
    assert np.isfinite(m).all()
    return m


def summary(m):
    # Exclude exact word matches. Use the same fixed grid for every model.
    return np.percentile(m[800:], [1, 25, 50, 75, 90, 95, 98, 99, 99.5, 99.9, 99.99]).round(3)


def paired(path):
    rows = []
    for line in (ROOT / path).read_text().strip().splitlines()[1:]:
        a, b, value = line.lower().split("\t")
        if a not in term_id or b not in term_id:
            continue
        i, j = term_id[a], term_id[b]
        if min(i, j) < len(cards) and i != j:
            rows.append((max(i, j), min(i, j), float(value)))
    return np.asarray(rows)


def associations(m, rows, seed=1213):
    i, j = rows[:, :2].astype(int).T
    return round(spearmanr(m[i,j], rows[:, 2]).statistic, 4)


def prepare():
    rows = [paired(s) for s in ("wordsim353-italian-rel.txt","wordsim353-italian.txt","simlex-italian.txt")]
    print("Pair counts", [len(t) for t in rows])
    print("quantiles 1 25 50 75 90 95 98 99 99.5 99.9 99.99")
    for model in ["e5","mpnet","qwen","gemma","labse"]:
        m = matrix(model)
        print(model,summary(m), [associations(m, t) for t in rows])
        print([(terms[i], [cards[j] for j in np.argsort(-m[i])[:4]]) for i in
               [term_id[w] for w in ["gioielli","biblioteca","animali","aereo"] if w in term_id]])
        m.astype("<f4").tofile(ROOT / f"matrix-{model}.bin")


def read(name):
    return np.memmap(ROOT / f"matrix-{name}.bin", "<f4", "r", shape=(10000, 800))


if __name__ == "__main__":
    prepare()
