"""Offline construction only. Isolated vocabulary calls with no boards or study results."""

import argparse
import re
import unicodedata

import numpy as np
import play_cli as cli
from lexical_cli import FLOW, SELECTOR, SIZES, identity, request, request_path, verify
from meaning_panel import capacity
from quality_common import (
    START,
    TAIL,
    TERMS,
    N,
    W,
    aligned,
    digest,
    features,
    legal,
    load,
    save,
    sha,
)

__all__ = [
    "FLOW",
    "SELECTOR",
    "SIZES",
    "decoded",
    "identity",
    "load_columns",
    "parse",
    "prompts",
    "question",
    "request",
    "request_path",
    "shuffle_pairs",
    "test_probe",
    "verify",
]

PROBES = [
    ("mare", "sea", "spiaggia", "martello"),
    ("ape", "bee", "miele", "gorilla"),
    ("partita", "match", "calcio", "patata"),
    ("dottore", "doctor", "ospedale", "torta"),
    ("formaggio", "cheese", "latte", "formica"),
    ("architetto", "architect", "palazzo", "gatto"),
    ("bottiglia", "bottle", "vino", "biglia"),
    ("stella", "star", "cielo", "sella"),
    ("medievale", "medieval", "castello", "medicina"),
    ("burro", "butter", "pane", "asino"),
    ("aereo", "plane", "volo", "albero"),
    ("forchetta", "fork", "coltello", "foresta"),
    ("bicicletta", "bike", "pedale", "bicchiere"),
    ("libreria", "book", "libro", "libertà"),
    ("pesca", "peach", "frutta", "peste"),
    ("pilota", "pilot", "aereo", "pila"),
]
EXTRA = {
    "aereo": ["aircraft", "airplane"],
    "bicicletta": ["bicycle"],
    "pesca": ["fishing"],
    "partita": ["game"],
    "mare": ["ocean"],
    "dottore": ["physician"],
    "stella": ["star"],
}


def shortlist():
    # Keep eight best *legal* old target scores plus three strong complementary
    # candidates. Nothing from a reader, assigned team, development or test turn.
    allowed = legal()[START:]
    score = features("support")[START:]
    main = np.argsort(-np.where(allowed, score, -10), axis=1, kind="stable")[:, :8]
    aux = 0.6 * aligned("gemma")[START:] + 0.2 * aligned("mpnet")[START:] + 0.2 * aligned("mini")[START:]
    aux = np.where(allowed, aux, -10)
    r = np.arange(TAIL)[:, None]
    aux[r, main] = -10
    extra = np.argsort(-aux, axis=1, kind="stable")[:, :3]
    aux[r, extra] = -10
    # Independent random low-evidence position, shuffled into every list.
    rng = np.random.default_rng(600413)
    control = np.argmax(
        np.where((aux > -0.1) & (aux < 0.04) & (score < 0.10), rng.random(aux.shape, dtype=np.float32), -1), axis=1
    )
    cols = np.column_stack([main, extra, control])
    assert np.all(allowed[r, cols]) and np.all(np.diff(np.sort(cols, axis=1), axis=1) > 0)
    return cols


def make_probe(seed):
    rng = np.random.default_rng(seed)
    spec = []
    for cue, _, good, bad in PROBES:
        extra = [t for t in rng.permutation(TERMS[:W]).tolist() if t not in (good, bad, cue)][:10]
        cols = rng.permutation([good, bad, *extra]).tolist()
        spec.append((cue, cols, cols.index(good), cols.index(bad)))
    return spec


def shuffle_pairs(cols):
    order = np.random.default_rng(120437).permuted(np.broadcast_to(np.arange(12), cols.shape), axis=1)
    return np.take_along_axis(cols, order, axis=1), np.argmax(order == 11, axis=1)


def question(cue, links=None):
    if links is None:
        return cue
    assert len(links) == len(set(links)) == 12 and cue not in links
    return cue + ": " + " / ".join(" ".join(links[i : i + 4]) for i in [0, 4, 8])


def prompts(kind, probe=False):
    if probe:
        return [[question(c, t if kind == "rating" else None) for c, t, _, _ in make_probe(708)]]
    rng = np.random.default_rng(20261221 + (kind == "rating"))
    order = rng.permutation(np.arange(START, N))
    if kind == "rating":
        cols = load_columns()
    size = SIZES[kind]

    def q(i):
        return question(TERMS[i], [TERMS[j] for j in cols[i - START]] if kind == "rating" else None)

    batches = [[q(i) for i in order[o : o + size]] for o in range(0, len(order), size)]
    assert sum(map(len, batches)) == TAIL
    return batches


def load_columns():
    meta = load(FLOW / "columns.json")
    f = FLOW / "columns.u16"
    assert meta["vocabulary"] == sha("\n".join(TERMS).encode()) and digest(f) == meta["hash"]
    return np.frombuffer(f.read_bytes(), "<u2").reshape(TAIL, 12)


def build_columns():
    from geometry import write

    FLOW.mkdir(parents=True, exist_ok=True)
    raw, negative = shuffle_pairs(shortlist())
    b = raw.astype("<u2").tobytes()
    write(FLOW / "columns.u16", b)
    write(FLOW / "negative.u8", negative.astype("u1").tobytes())
    save(
        FLOW / "columns.json",
        {"hash": sha(b), "negative": digest(FLOW / "negative.u8"), "vocabulary": sha("\n".join(TERMS).encode())},
    )
    assert np.array_equal(load_columns(), raw)
    print("Shuffled lexical links", raw.shape, digest(FLOW / "columns.u16")[:14])


def parse(kind, s):
    if kind == "rating":
        digits = "".join(s.split())
        return [int(x) for x in digits] if re.fullmatch(r"[0-5]{12}", digits) else None
    bits = unicodedata.normalize("NFC", s.lower()).strip().split("|")
    if len(bits) != 3 or bits[0].strip() not in ("0", "1", "2", "3"):
        return None
    n, en, associates = bits
    en = en.strip()
    values = [w.strip() for w in associates.split(",")]
    words = list(dict.fromkeys(t for t in values if re.fullmatch(r"[a-zàèéìòù]+", t) and len(t) > 1))
    valid = re.fullmatch(r"[a-z]+(?:[ '-][a-z]+){0,5}", en)
    return [int(n), en if valid else "", words[:4]]


def decoded(kind, rec):
    return [parse(kind, rec["result"][key]) for key in rec["identity"]["schema"]["required"]]


def test_probe(kind, live):
    rec = request(kind, prompts(kind, True)[0], live)
    rows = decoded(kind, rec)
    assert all(r is not None for r in rows)
    if kind == "meaning":
        wins = [any(s in r[1] for s in [en, *EXTRA.get(c, [])]) for (c, en, _, _), r in zip(PROBES, rows, strict=True)]
    else:
        wins = [r[a] > r[b] for (_, _, a, b), r in zip(make_probe(708), rows, strict=True)]
    print(
        kind,
        sum(wins),
        "of",
        len(wins),
        "contrasts",
        round(rec["seconds"], 1),
        "s",
        rec["usage"]["output_tokens"],
        "output tokens",
        flush=True,
    )
    assert sum(wins) >= 14
    return int(sum(wins))


def run(kind, start, stop, live):
    test_probe(kind, False)
    batches = prompts(kind)
    assert 0 <= start < min(stop or len(batches), len(batches))
    good = total = 0
    for i, part in enumerate(batches):
        if i < start or i >= (stop or len(batches)):
            continue
        rec = request(kind, part, live)
        rows = decoded(kind, rec)
        valid = sum(v is not None for v in rows)
        good += valid
        total += len(rows)
        print(
            kind,
            i + 1,
            "/",
            len(batches),
            "valid",
            good,
            "/",
            total,
            round(rec["seconds"], 1),
            "s",
            rec["usage"]["output_tokens"],
            "tokens",
            flush=True,
        )
        assert good / total >= 0.97


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Turn Python assertions on")
    p = argparse.ArgumentParser()
    p.add_argument("stage", choices=["columns", "plan", "probe", "batch"])
    p.add_argument("kind", nargs="?", choices=list(SIZES))
    p.add_argument("--collect", action="store_true")
    p.add_argument("--start", type=int, default=0)
    p.add_argument("--stop", type=int)
    a = p.parse_args()
    if a.stage == "columns":
        build_columns()
    elif a.stage == "plan":
        print(cli.VERSION, "subscription used", capacity(), "%")
        for kind in SIZES:
            rows = prompts(kind)
            paths = [request_path(identity(kind, r)) for r in rows]
            assert len(set(paths)) == len(rows)
            print(kind, len(rows), "requests", sum(x.exists() for x in paths), "present")
    elif a.stage == "probe":
        test_probe(a.kind, a.collect)
    else:
        run(a.kind, a.start, a.stop, a.collect)
