"""Verify isolated word responses, separate decoys and compile private evidence."""

import argparse
from itertools import chain

import numpy as np
from lexicon import (
    FLOW,
    SELECTOR,
    decoded,
    identity,
    load_columns,
    prompts,
    request,
    request_path,
    test_probe,
)
from quality_common import (
    CACHE,
    IDS,
    ORIGINAL,
    START,
    TAIL,
    TERMS,
    N,
    W,
    clip,
    digest,
    dump_matrix,
    features,
    from_matrix,
    legal,
    load,
    save,
    sha,
    write,
)
from uniform import align, center

REFERENCE = {
    "translation": "85ff875001c46650cde49a0c10fa59bac271fd594ad23381213551ff2a30a797",
    "associates": "1bacf1be367365cc32f08dfe9853dab791f94c36f07636efeee07731b65b06f6",
}
VECTORS = CACHE / "vectors"


def prior(tag):
    f = ORIGINAL / (tag + ".json")
    assert digest(f) == REFERENCE[tag]
    obj = load(f)
    assert obj["terms"] == sha("\n".join(TERMS[:START]).encode())
    return obj["pivot"]


def summarize(records):
    keys = ("input_tokens", "cached_input_tokens", "output_tokens", "reasoning_output_tokens")
    return dict(
        selector=SELECTOR,
        calls=len(records),
        seconds=sum(r["seconds"] for r in records),
        **{k: sum(r["usage"].get(k, 0) for r in records) for k in keys},
        responses=sha("\n".join(r["checksum"] for r in records).encode()),
        requests=sha("\n".join(request_path(r["identity"]).stem for r in records).encode()),
    )


def collect(kind, partial=False):
    probe = test_probe(kind, False)
    responses = [request(kind, prompts(kind, True)[0])]
    decoded_rows = {}
    unknown = 0
    for part in prompts(kind):
        f = request_path(identity(kind, part))
        if partial and not f.exists():
            continue
        rec = request(kind, part)
        responses.append(rec)
        for q, row in zip(part, decoded(kind, rec), strict=True):
            i = IDS[q.split(": ")[0]] - START
            assert 0 <= i < TAIL and i not in decoded_rows
            decoded_rows[i] = row
            unknown += row is None
    if not partial:
        assert len(decoded_rows) == TAIL
    stats = summarize(responses)
    stats.update(probeSuccess=probe, probeCount=16, words=len(decoded_rows), malformed=unknown)
    return decoded_rows, stats


def meanings(partial=False):
    dic, stats = collect("meaning", partial)
    rows = [dic.get(i) or (0, "", []) for i in range(TAIL)]
    fam = np.array([r[0] for r in rows], dtype="i1")
    en = [r[1] for r in rows]
    linked = [[w for w in r[2] if w != TERMS[i + START]] for i, r in enumerate(rows)]
    rec = {
        "en": en,
        "associates": linked,
        "familiarity": fam.tolist(),
        "vocabulary": sha("\n".join(TERMS[START:]).encode()),
    }
    stats.update(
        glosses=sum(bool(x) for x in en),
        nonEmptyAssociations=sum(bool(x) for x in linked),
        associates=sum(map(len, linked)),
        familiarity=np.bincount(fam, minlength=4).tolist(),
        directResponses=sum(IDS.get(t, N) < W for t in chain.from_iterable(linked)),
    )
    if not partial:
        assert stats["glosses"] > 0.95 * TAIL and stats["nonEmptyAssociations"] > 0.95 * TAIL
        save(FLOW / "meanings.json", rec)
        stats["file"] = digest(FLOW / "meanings.json")
        save(FLOW / "meaning-summary.json", stats)
    return stats


def decoys():
    f = FLOW / "negative.u8"
    assert digest(f) == load(FLOW / "columns.json")["negative"]
    positions = np.frombuffer(f.read_bytes(), "u1")
    assert len(positions) == TAIL and (positions < 12).all()
    return positions


def ratings(partial=False):
    dic, stats = collect("rating", partial)
    cols = load_columns()
    r = np.arange(TAIL)
    marks = np.full((TAIL, 12), -1, dtype="i1")
    for i, arr in dic.items():
        if arr is not None:
            marks[i] = arr
    valid = marks.min(1) >= 0
    pos = decoys()
    control = marks[r, pos].copy()
    old = features("support")[START:]
    assert (old[r, cols[r, pos]] < 0.10).all()
    stats.update(
        positionMeans=marks[valid].mean(0).tolist(), controlHistogram=np.bincount(control[valid], minlength=6).tolist()
    )
    # No shuffled control grade is available to the scoring functions.
    marks[r, pos] = -1
    ranked = np.argsort(-np.where(marks >= 0, old[r[:, None], cols], -100), axis=1, kind="stable")
    ordered = np.take_along_axis(marks, ranked, axis=1)[valid, :11]
    stats.update(
        byOldRank=ordered.mean(0).tolist(),
        validLinks=int((marks >= 0).sum()),
        twoStrong=int(((marks >= 4).sum(1) >= 2).sum()),
        priorBothStrong=int((ordered[:, :2].min(1) >= 4).sum()),
        positiveHistogram=np.bincount(marks[marks >= 0], minlength=6).tolist(),
    )
    if not partial:
        assert valid.sum() > 0.98 * TAIL and np.mean(control[valid] >= 4) < 0.05
        assert np.mean(ordered[:, 0] >= 4) > 4 * np.mean(control[valid] >= 4)
        write(FLOW / "ratings.i8", marks)
        stats["file"] = digest(FLOW / "ratings.i8")
        save(FLOW / "rating-summary.json", stats)
    return stats


def grade_grid():
    f = FLOW / "ratings.i8"
    assert digest(f) == load(FLOW / "rating-summary.json")["file"]
    r = np.arange(TAIL)
    x = np.full((TAIL, W), -1, dtype="i1")
    col = load_columns()
    x[r[:, None], col] = np.fromfile(f, dtype="i1").reshape(TAIL, 12)
    assert (x[r, col[r, decoys()]] == -1).all()
    assert legal()[START:][x >= 0].all()
    return x


def lexical():
    f = FLOW / "meanings.json"
    assert digest(f) == load(FLOW / "meaning-summary.json")["file"]
    m = load(f)
    assert m["vocabulary"] == sha("\n".join(TERMS[START:]).encode())
    return prior("translation") + m["en"], prior("associates") + m["associates"], np.array(m["familiarity"], dtype="f")


def vector(tag, part, kind, strings):
    p = VECTORS / f"{tag}-{part}-{kind}"
    info = load(p.with_suffix(".json"))
    f = p.with_suffix(".f32")
    assert digest(f) == info["vectors"]
    assert info["corpus"] == sha("\n".join(strings).encode()) and info["width"] == 384
    arr = np.memmap(f, dtype="<f4", mode="r", shape=(len(strings), 384))
    assert np.allclose(np.linalg.norm(arr, axis=1), 1, atol=0.00005)
    return arr


def grid(tag, kind, inputs):
    # Hold the historical reference population constant even when new words
    # are supplied by another author. Do not recenter on test cards.
    anchor = vector(tag, "prefix", kind, inputs[:START])
    avg = anchor.mean(axis=0, dtype=np.float64).astype("f")
    if kind == "it":
        return center(anchor, avg)
    extra = vector(tag, "extra", kind, inputs[START:])
    return center(np.concatenate([anchor, extra]), avg)


def explicit(rows):
    x = np.zeros((N, W), dtype="f")
    for i, items in enumerate(rows):
        for rank, t in enumerate(items):
            j = IDS.get(t)
            if j is None or j == i:
                continue
            if j < W:
                x[i, j] = max(x[i, j], 1 - 0.05 * rank)
            if i < W:
                x[j, i] = max(x[j, i], 0.72 - 0.04 * rank)
    freq = (x > 0).sum(0)
    specific = clip(np.log((N + 1) / (freq + 1)) / 5.2).astype("f")
    return x[START:] * np.clip(specific, 0.35, 1)


def build():
    en, assoc, _fam = lexical()
    glosses = [e or t for e, t in zip(en, TERMS, strict=True)]
    linked = [", ".join(row) or t for row, t in zip(assoc, TERMS, strict=True)]
    english = np.zeros((TAIL, W), dtype="f")
    forward = np.zeros_like(english)
    overlap = np.zeros_like(english)
    for model, w in [("mini", 0.28), ("e5", 0.32), ("bge", 0.40)]:
        v = grid(model, "en", glosses)
        english += w * align(v @ v[:W].T)[START:]
        if model == "bge":
            continue
        a = grid(model, "assoc", linked)
        d = grid(model, "it", TERMS)
        forward += 0.5 * align(a @ d[:W].T)[START:]
        overlap += 0.5 * align(a @ a[:W].T)[START:]
    native = load(CACHE / "uniform.json")
    rev = from_matrix("reverse", native["reverse"])
    context = 0.36 * overlap + 0.41 * forward + 0.23 * rev
    direct = explicit(assoc)
    english[np.array([not x for x in en[START:]])] = 0
    no_response = np.array([not x for x in assoc[START:]])
    context[no_response] = 0
    forward[no_response] = 0
    grades = grade_grid()
    audit = {}
    for key, v in [("english", english), ("context", context), ("explicit", direct), ("forward", forward)]:
        assert np.isfinite(v).all()
        audit[key] = {
            "hash": dump_matrix(key, v),
            "perGrade": [float(v[grades == n].mean()) for n in range(6)],
            "strong": int((v >= 0.18).sum()),
            "positive": int((v > 0).sum()),
        }
        assert audit[key]["perGrade"][-1] > audit[key]["perGrade"][0]
    meta = {p.stem: load(p) for p in VECTORS.glob("*.json")}
    assert len(meta) == 12
    for model in ["mini", "e5", "bge"]:
        m = [spec for k, spec in meta.items() if k.startswith(model + "-")]
        assert len({(p["weights"], p["tokenizer"], p["pooling"], p["prompt"]) for p in m}) == 1
    save(
        CACHE / "evidence.json",
        {
            "components": audit,
            "encoders": meta,
            "reference": REFERENCE,
            "meaning": load(FLOW / "meaning-summary.json"),
            "rating": load(FLOW / "rating-summary.json"),
        },
    )
    print({k: np.round(v["perGrade"], 3).tolist() for k, v in audit.items()})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("step", choices=["meaning", "rating", "grid", "preview"])
    op = parser.parse_args().step
    if op == "grid":
        build()
    if op == "preview":
        for data in (ratings(True), meanings(True)):
            print(
                {
                    k: data[k]
                    for k in (
                        "words",
                        "malformed",
                        "controlHistogram",
                        "priorBothStrong",
                        "twoStrong",
                        "glosses",
                        "directResponses",
                    )
                    if k in data
                }
            )
    if op == "rating":
        print(ratings())
    if op == "meaning":
        print(meanings())
