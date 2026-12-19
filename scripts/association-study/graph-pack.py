"""Offline sidecar experiment. The live v1 pack reader accepts float32 only."""
import hashlib
import json
from pathlib import Path
import platform
import re
from time import perf_counter_ns
import zlib

import numpy as np

from interpretation import combine, fit, LINKS
from owner_tables import join_graph
from public_board import (Study, ROOT, OUT, DATA, TERMS, INDEX, EXPERIMENTS, average,
                          bootstrap, digest, norm, rank, score, vectors)
from public_features import read_features
from residual import projection

SOURCE = Path(".cache/play-packs/google.bin")
PRIVATE = ROOT / "pack"
N, DIM, PAGE = 30000, 768, 32


def quantize(rows):
    return np.rint(rows * (127 / np.abs(rows).max(1, keepdims=True))).astype("i1")


def bonus(values):
    return np.rint(values * 256).clip(-127, 127).astype("i1")


def unit(rows):
    """JavaScript accumulates in float64 and writes each unit row as float32."""
    return norm(rows.astype(float)).astype("f")


def replay_provider(mean):
    """Replay the cached API rows through both normalization steps of center()."""
    results = np.empty((len(TERMS), DIM), "f")
    stop = 0
    files = (EXPERIMENTS / "gemini2/vectors").glob("*.f32")
    for file in sorted(files, key=lambda f: int(f.stem.split("-")[0])):
        start, end = map(int, file.stem.split("-"))
        assert start == stop and end > start
        rows = np.fromfile(file, "<f4").reshape(end-start, DIM)
        results[start:end] = unit((unit(rows) - mean).astype("f"))
        stop = end
    assert stop == len(results)
    return results


def load_v1():
    """Mirror server/play-pack.js and verify its exact word order against the header."""
    with SOURCE.open("rb") as file:
        size = int.from_bytes(file.read(4), "little")
        info = json.loads(file.read(size - 4))
    assert info["version"] == 1 and info["modelId"] == "bge-gemini-google-v1"
    assert info["index"]["clues"] == TERMS[:N] and info["index"]["dimensions"] == 384
    block = Path("src/word-data.js").read_text().split("export const DEFAULT_BOARD = [")[1].split("].map(")[0]
    defaults = re.findall(r'\["([^"]+)",', block)
    words = list(dict.fromkeys(w.lower() for w in [*sorted(DATA["boardWords"]), *defaults]))
    assert hashlib.sha256(json.dumps(words, separators=(",", ":")).encode()).hexdigest() == info["boardHash"]
    offset = size + N * 384 + (N + len(words)) * 384 * 4
    assert SOURCE.stat().st_size == offset + (N + len(words)) * DIM * 4
    raw = np.memmap(SOURCE, "<f4", "r", offset=offset, shape=(N + len(words), DIM))
    assert np.isfinite(raw).all() and np.abs(np.linalg.norm(raw, axis=1) - 1).max() < 1e-5
    return words, raw, offset, np.array(info["mean"])


def compact_bank(raw, offset):
    # A separate magic tag prevents loading this research binary in production.
    dest = PRIVATE / "bank.bin"
    tag = b"TRINT801"
    with dest.open("wb") as file, SOURCE.open("rb") as src:
        file.write(tag)
        file.write(src.read(offset))
        quantize(raw).tofile(file)
    with dest.open("rb") as file, SOURCE.open("rb") as src:
        assert file.read(len(tag)) == tag and file.read(offset) == src.read(offset)
    assert dest.stat().st_size == len(tag) + offset + raw.size
    bank = np.memmap(dest, "i1", "r", offset=len(tag) + offset, shape=raw.shape)
    assert np.array_equal(bank, quantize(raw))
    return bank


def store_graph(dense):
    """Compare sparse rows with individually deflated blocks for random access."""
    width = dense.shape[1]
    table = PRIVATE / "sparse.bin"
    with table.open("wb") as file:
        np.cumsum(np.r_[0, np.count_nonzero(dense, axis=1)], dtype="<u4").tofile(file)
        (np.flatnonzero(dense) % width).astype("<u2").tofile(file)
        dense[dense != 0].tofile(file)
    data = table.read_bytes()
    starts = np.frombuffer(data, "<u4", N + 1)
    nnz = int(starts[-1])
    keys = np.frombuffer(data, "<u2", nnz, starts.nbytes)
    values = np.frombuffer(data, "i1", offset=starts.nbytes + keys.nbytes)
    assert starts[0] == 0 and np.all(starts[1:] >= starts[:-1]) and len(values) == nnz
    assert np.all(values != 0) and nnz == np.count_nonzero(dense)
    for i, (start, end) in enumerate(zip(starts[:-1], starts[1:])):
        cols = keys[start:end]
        assert np.all(cols[1:] > cols[:-1]) and np.array_equal(values[start:end], dense[i, cols])

    def sparse_lookup(i, columns):
        begin, end = starts[i:i+2]
        ids = keys[begin:end]
        found = np.zeros(len(columns), "i1")
        if len(ids):
            position = np.minimum(np.searchsorted(ids, columns), len(ids) - 1)
            valid = ids[position] == columns
            found[valid] = values[begin + position[valid]]
        return found

    pages = [zlib.compress(dense[i:i+PAGE], level=6) for i in range(0, N, PAGE)]
    index = np.cumsum([0, *map(len, pages)], dtype="<u4")
    file = PRIVATE / "pages.bin"
    file.write_bytes(index.tobytes() + b"".join(pages))
    buffer = memoryview(file.read_bytes())
    pointers = np.frombuffer(buffer, "<u4", len(index))
    blocks = buffer[pointers.nbytes:]
    assert pointers[-1] == len(blocks) and np.all(pointers[1:] > pointers[:-1])

    def unpack(page):
        start, stop = pointers[page:page+2]
        return np.frombuffer(zlib.decompress(blocks[start:stop]), "i1").reshape(-1, width)

    def page_lookup(i, columns):
        return unpack(i // PAGE)[i % PAGE, columns]

    for i in range(len(pages)):
        assert np.array_equal(unpack(i), dense[i*PAGE:(i+1)*PAGE])
    return sparse_lookup, page_lookup


def benchmark(core_ids, dense, sparse_lookup, page_lookup, bank, left, right):
    """Time one warm query against 25 public card IDs, including page decompression."""
    rng = np.random.default_rng(20261219)
    count, warmup = 3000, 100
    totals = {k: [] for k in ("sparse", "pages", "int8Cosine", "rank16Extra")}
    for k in range(count + warmup):
        i = int(rng.integers(N))
        cols = rng.choice(core_ids, size=25, replace=False)
        for name, lookup in (("sparse", sparse_lookup), ("pages", page_lookup)):
            start = perf_counter_ns()
            got = lookup(i, cols)
            totals[name].append(perf_counter_ns() - start)
            assert np.array_equal(got, dense[i, cols])
        start = perf_counter_ns()
        v = unit(bank[np.r_[i, N+cols]])
        raw = v[1:].astype(float) @ v[0].astype(float)
        now = perf_counter_ns()
        adjusted = raw + (v[1:] @ right) @ (v[0] @ left)
        totals["rank16Extra"].append(perf_counter_ns() - now)
        totals["int8Cosine"].append(now - start)
        assert np.isfinite(adjusted).all()
    return dict(python=platform.python_version(), numpy=np.__version__, machine=platform.machine(),
                samples=count, warmup=warmup, seed=20261219, cards=25,
                scope="Warm Python microseconds per 25-card query. No app, network or disk loading.",
                percentiles=["p50", "p95"],
                microseconds={k:(np.percentile(v[warmup:], [50, 95])/1000).round(2).tolist()
                              for k, v in totals.items()})


def main():
    s = Study()
    p = s.public
    f = read_features(p)
    x = vectors("gemini2")
    words, raw, offset, mean = load_v1()
    core = [w.lower() for w in json.loads((ROOT / "owner/manifest.json").read_text())["words"]]
    core_ids = np.array([words.index(w) for w in core])
    assert len(set(core_ids)) == 400
    supported = [i for i, w in enumerate(words) if w in INDEX]
    ids = np.array([INDEX[words[i]] for i in supported])
    by_term = np.full(len(TERMS), -1)
    by_term[ids] = supported
    assert set(core_ids) <= set(supported)
    provider = replay_provider(mean)
    assert np.array_equal(provider[:N], raw[:N])
    assert np.array_equal(provider[ids], raw[N + np.array(supported)])
    card_ids = by_term[p.cards]
    covered = ((card_ids >= 0) | ~p.mask).all(1)
    cached = p.clues < N
    assert covered[s.splits["allCC"] | s.splits["strategy"]].all()
    assert not covered[s.splits["connector"]].any()

    PRIVATE.mkdir(exist_ok=True)
    bank = compact_bank(raw, offset)
    params = fit(["gemini_cos", *LINKS], f, p.mask, s.splits["train"], s.targets)
    left, right = projection(s, x, combine(f, params), s.targets)
    scale = params.pop("gemini_cos")
    # Absorb the fixed 0.05 logit correction into a cosine-space projection.
    matrices = PRIVATE / "rank16.bin"
    np.stack([left * (.05/scale), right]).astype("<f4").tofile(matrices)
    left, right = np.fromfile(matrices, "<f4").reshape(2, DIM, 16)
    dense = np.zeros((N, len(words)), "i1")
    dense[:, supported] = bonus(join_graph(ids, params)/scale).T
    sparse_lookup, page_lookup = store_graph(dense)
    # Check every supported clue/card pair, even on partially supported boards.
    pairs = p.mask & cached[:, None] & (card_ids >= 0)
    row, col = np.where(pairs)
    reference = bonus(combine(f, params)/scale)
    assert np.array_equal(dense[p.clues[row], card_ids[row, col]], reference[pairs])
    simulated = score(p, norm(quantize(x).astype("f"))) + np.where(cached[:, None], reference/256, 0)

    # Uncached clues use a replayed float32 provider row, with no graph bonus.
    scores = {k:np.zeros(p.mask.shape) for k in ("v1", "int8", "int8Links", "int8LinksRank16")}
    for i in np.flatnonzero(covered):
        clue = p.clues[i]
        cols = card_ids[i, p.mask[i]]
        c0 = raw[clue] if cached[i] else provider[clue]
        q = unit(bank[[clue]])[0] if cached[i] else c0
        v = unit(bank[N + cols])
        cosine = v.astype(float) @ q.astype(float)
        linked = cosine + (page_lookup(clue, cols)/256 if cached[i] else 0)
        scores["v1"][i, p.mask[i]] = raw[N+cols].astype(float) @ c0.astype(float)
        scores["int8"][i, p.mask[i]] = cosine
        scores["int8Links"][i, p.mask[i]] = linked
        scores["int8LinksRank16"][i, p.mask[i]] = linked + (v @ right) @ (q @ left)
    scores["simulated"] = simulated
    metrics = {k:s.measures(v) for k, v in scores.items()}
    confirmation = s.splits["confirmation"]
    check = json.loads((OUT / "public-boards.json").read_text())
    splits = dict(confirmation=confirmation, cached=confirmation & cached,
                  missing=confirmation & ~cached, strategy=s.splits["strategy"])
    results = {}
    for key, selection in splits.items():
        models = {k:average(v, selection) for k, v in metrics.items()}
        assert models["simulated"]["recall"] == check["results"][key]["models"]["Pack int8"]["recall"]
        if key == "strategy":
            for record in models.values():
                record.pop("avoid", None)
        results[key] = dict(turns=int(selection.sum()), cached=int((selection & cached).sum()), models=models,
                            recallDelta={a+" vs "+b:bootstrap((metrics[a]["recall"]-metrics[b]["recall"])[selection],
                                                               s.families[selection]) for a,b in (
                                ("int8","v1"), ("int8Links","int8"), ("int8Links","v1"),
                                ("int8LinksRank16","int8Links"), ("int8LinksRank16","v1"))})
    a = rank(simulated, p.mask)
    b = rank(scores["int8Links"], p.mask)
    different = (a != b) & (np.arange(a.shape[1]) < s.n[:, None])
    graph_bytes = (PRIVATE/"pages.bin").stat().st_size
    base_bytes = (PRIVATE/"bank.bin").stat().st_size
    cc_rows = np.flatnonzero(s.splits["allCC"])
    hashes = {}
    for model, values in scores.items():
        if model == "simulated":
            continue
        order = rank(values[cc_rows], p.mask[cc_rows])
        prefixes = [row[:n].tolist() for row,n in zip(order, s.n[cc_rows], strict=True)]
        hashes[model] = hashlib.sha256(json.dumps(prefixes,separators=(",",":")).encode()).hexdigest()
    report = dict(
        scope="Private offline prototype. Server v1 still uses float32. No live requests or deployments.",
        inputs=dict(serverReader=digest("server/play-pack.js"), terms=DATA["inputHash"],
                    sources=digest(ROOT.parent/"treats-study/turns.json"),
                    providerReplay=hashlib.sha256(provider).hexdigest(),
                    features=digest(ROOT/"features.npz"), graph=digest(ROOT/"graph.json"),
                    code={name:digest(Path(__file__).with_name(name)) for name in (
                        "graph-pack.py", "public_board.py", "public_features.py", "owner_tables.py",
                        "interpretation.py", "residual.py")}),
        bank=dict(clues=N, dimensions=DIM, words=len(words), core=len(core), coreGraphWords=len(core),
                  graphWords=len(supported), wordsWithoutGraph=len(words)-len(supported),
                  missPolicy="Replay centered float32 provider row for misses with zero lexical bonus. The projection still applies.",
                  connectorBoardsSupported=int(covered[s.splits["connector"]].sum())),
        files={name:dict(bytes=path.stat().st_size, sha256=digest(path)) for name, path in (
            ("v1", SOURCE), ("int8", PRIVATE/"bank.bin"), ("sparse", PRIVATE/"sparse.bin"),
            ("pages", PRIVATE/"pages.bin"), ("rank16", matrices))},
        memory=dict(unit="Resident binary payload if fully loaded. Excludes runtime, decoded metadata and allocator overhead.",
                    humanFloat32Bytes=raw.nbytes, humanInt8Bytes=bank.nbytes, denseBytes=dense.nbytes,
                    nonzero=int(np.count_nonzero(dense)), pageRows=PAGE, maxDecodedPageBytes=PAGE*len(words),
                    packedGraphAndProjectionBytes=graph_bytes + matrices.stat().st_size,
                    int8WithGraphBytes=base_bytes + graph_bytes,
                    int8WithGraphAndProjectionBytes=base_bytes + graph_bytes + matrices.stat().st_size),
        parity=dict(turns=len(cc_rows), orderedPrefixes=hashes, graphPairs=int(pairs.sum()), graphByteMismatches=0, exactV1ReplayRows=N+len(ids),
                    maxAbsClueFloatDiff=float(np.abs(raw[:N]-x[:N]).max()),
                    maxAbsCardFloatDiff=float(np.abs(raw[N+np.array(supported)]-x[ids]).max()),
                    clueByteMismatches=int(np.count_nonzero(bank[:N] != quantize(x[:N]))),
                    changedFirstComparedToSimulation=int((different[:,0] & confirmation).sum()),
                    changedOrderedPrefix=int((different.any(1) & confirmation).sum()),
                    changedFirstCached=int((different[:,0] & confirmation & cached).sum())),
        lookup=benchmark(core_ids, dense, sparse_lookup, page_lookup, bank, left, right),
        comparison="Mean per-turn top-N intended recovery. Pair 5,000 bootstrap samples by approximate clue stem.",
        results=results)
    (OUT / "graph-pack.json").write_text(json.dumps(report, indent=2)+"\n")
    print({k:v["bytes"] for k, v in report["files"].items()}, report["lookup"]["microseconds"])
    print({k:v["recall"] for k, v in results["confirmation"]["models"].items()})


if __name__ == "__main__":
    main()
