"""Build matched offline Italian listener banks. No role, game or survey inputs."""
import base64
import hashlib
import json
from pathlib import Path
import numpy as np

CACHE = Path(".cache/treats-language/italian-plus")
ORIGINAL = CACHE.parent / "it"
PUBLIC = Path("public/data/model-lab/it/multilingual-e5-small")
DOC = Path("docs/evaluations/language-study/italian-plus")
BANK = json.loads((PUBLIC / "associations-v1.json").read_bytes())
TERMS = BANK["terms"]
N = len(TERMS)
W = 800
assert N == len(set(TERMS)) == 30000
IDS = {w: i for i, w in enumerate(TERMS)}
MODELS = ("e5", "gemma", "mpnet", "mini", "itbert", "use", "m3")


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def write(path, data):
    if path.exists():
        if sha(path.read_bytes()) != sha(data):
            raise ValueError(f"{path} differs. Archive the old experiment before replacing its inputs.")
        return
    with path.open("xb") as f:
        f.write(data)


def matrix(name):
    return np.memmap(CACHE / (name + ".f32mat"), "<f4", mode="r", shape=(N, W))


def vectors(folder, tag, terms):
    info = json.loads((folder / f"{tag}.json").read_bytes())
    raw = (folder / f"{tag}.f32").read_bytes()
    assert info["corpus"] == sha("\n".join(terms).encode())
    assert info["vectors"] == sha(raw)
    return np.frombuffer(raw, "<f4").reshape(len(terms), -1), info


def direct():
    folder = CACHE / "index"
    manifest = json.loads((folder / "manifest.json").read_bytes())
    pub = json.loads((PUBLIC / "manifest.json").read_bytes())
    for i, part in enumerate(pub["shards"]):
        assert (folder / part["file"]).read_bytes() == (PUBLIC / part["file"]).read_bytes()
    for key in ["model", "quantization", "centering"]:
        assert manifest[key] == pub[key]
    shards = [json.loads((folder / p["file"]).read_bytes()) for p in manifest["shards"]]
    assert [w for p in shards for w in p["clues"]] == TERMS
    raw = b"".join(base64.b64decode(p["vectors"]) for p in shards)
    v = np.frombuffer(raw, np.int8).reshape(N, -1).astype("f") / manifest["quantization"]["scale"]
    path = next(p for p in sorted(Path(".cache/benchmark-board-vectors").glob("*.json"))
                if json.loads(p.read_bytes()).get("model") == manifest["model"] and
                json.loads(p.read_bytes()).get("centeringMeanSha256") ==
                "9eed05437d48d28288e5797559d3309a54e058168b05944d0075d1c6efd6afa5")
    b = path.with_suffix(".f32").read_bytes()
    assert sha(b) == json.loads(path.read_bytes())["vectorSha256"]
    return v @ np.frombuffer(b, "<f4").reshape(W, -1).T, {
        "model": manifest["model"], "vectors": sha(raw), "cards": sha(b)}


def build(name):
    if name == "e5":
        return direct()
    if name in ("mini", "m3"):
        v, meta = vectors(CACHE, name, TERMS)
    else:
        head, first = vectors(ORIGINAL, name, TERMS[:10000])
        tail, rest = vectors(ORIGINAL, name + "-extra", TERMS[10000:])
        for key in ("model", "revision", "prompt"):
            assert first.get(key) == rest.get(key)
        v = np.concatenate((head, tail))
        meta = {k: first[k] for k in ("model", "revision", "vectors")}
        meta["tail"] = rest["vectors"]
    # Preserve the existing Italian validation geometry for both banks.
    # No recentering when the number of candidate clues changes.
    v = v - v[:10000].mean(0, dtype=np.float64).astype("f")
    v /= np.linalg.norm(v, axis=1, keepdims=True)
    return v @ v[:W].T, meta


def prepare():
    report = {}
    for name in MODELS:
        m, meta = build(name)
        assert np.isfinite(m).all() and (np.diag(m[:W]) > .94).all()
        reference = ORIGINAL / ("matrix-" + name + ".bin")
        if name not in ("mini", "m3"):
            ref = np.memmap(reference, "<f4", "r", shape=(10000, W))
            delta = float(np.abs(ref - m[:10000]).max())
            assert delta < 2e-6, (name, delta)
            m[:10000] = ref
            meta["prefix"] = sha(ref)
        raw = np.ascontiguousarray(m, dtype="<f4")
        write(CACHE / (name + ".f32mat"), raw)
        grid = m[800:10000]
        report[name] = dict(meta, mean=float(grid.mean()), sd=float(grid.std()), grid=sha(raw))
        print(name, round(report[name]["sd"], 4), report[name]["grid"][:12], flush=True)
        del m, raw, grid
    write(CACHE / "geometry.json", json.dumps(report, indent=2).encode())


def extend():
    # The shipped prefix incorporates translated, generated and judged links.
    # For new terms, use the direct agreement recipe from owner-tables.py.
    # Never infer tail quality from a test listener or silently use plain E5.
    r = json.loads((CACHE / "geometry.json").read_bytes())
    def align(tag):
        return ((matrix(tag)[10000:] - r[tag]["mean"]) *
                (r["e5"]["sd"] / r[tag]["sd"]) + r["e5"]["mean"])
    d = matrix("e5")[10000:]
    g = align("gemma")
    packed = np.frombuffer(base64.b64decode(BANK["data"]), "<u2").reshape(N, BANK["width"])[10000:]
    i, j = np.arange(len(d))[:, None], packed & 1023
    guess = d * (BANK["scale"] * BANK["tail"])
    guess[i, j] = BANK["scale"] * ((1-BANK["blend"]) * d[i, j] +
                                    BANK["blend"] * (packed >> 10).astype("f") / 100)
    agreement = np.clip((guess - .15) / .135, 0, 1)
    mix = .43 * g + .42 * d + .15 * guess / BANK["scale"]
    support = 1.53 * mix + .08 * agreement - .20 * (1 - agreement)
    table = np.minimum(1.09 * support, 1.26 * guess + .045) / BANK["owner"]["scale"]
    width = BANK["owner"]["width"]
    columns = np.argpartition(-table, width - 1, axis=1)[:, :width]
    columns.sort(axis=1)
    code = np.clip(np.rint(np.take_along_axis(table, columns, axis=1) * 100), 0, 63)
    tail = ((code.astype("<u2") << 10) | columns).astype("<u2")
    write(CACHE / "tail.u16", tail)
    print("New Owner entries", tail.shape, sha(tail))


if __name__ == "__main__":
    prepare()
    extend()
