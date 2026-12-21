"""Reproducible, offline game matrix. Confirmatory boards require a frozen policy."""

import argparse
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from itertools import product

from batch import fingerprint
from quality_common import (
    CACHE,
    DOC,
    HERE,
    LOCK,
    OLD,
    PLAN,
    PREVIOUS,
    READERS,
    digest,
    load,
    save,
)

ORIGINALS = list(LOCK["policies"])
PLAIN = ["control", "wide"]
NEW = ["revised", "revisedHuman", "guidedNew", "guidedNewHuman"]
GUIDES = ["guidedOld", "guidedOldHuman"]
DIAGNOSTICS = ["uniform", "ratings", "gloss", "veto"]
ARMS = [*ORIGINALS, *GUIDES, *NEW, *DIAGNOSTICS]
FULL_EXTRA = {"wide", "revised", "fourWide", "guidedOld", "guidedNew", *DIAGNOSTICS}
VERSUS = [
    ("wide", "control"),
    ("revised", "control"),
    ("revised", "wide"),
    ("revisedHuman", "wideHuman"),
    ("revisedHuman", "revised"),
    ("fourWide", "control"),
    ("fourWide", "wide"),
    ("all", "control"),
    ("guidedNew", "guidedOld"),
    ("guidedNew", "fourWide"),
    ("guidedNew", "revised"),
    ("guidedNewHuman", "guidedOldHuman"),
    ("guidedNewHuman", "guidedNew"),
]
CHECKS = [("revised", "wide"), ("revised", "control"), ("guidedNew", "guidedOld")]
ENGINE = ["run.mjs", "binding.mjs", "tables.mjs", "sparse.mjs", "simulate.mjs"]


def specs(tag=None):
    rows = {k: {"bank": "original", "policy": p} for k, p in LOCK["policies"].items()}
    for suffix, base in [("", "fourWide"), ("Human", "all")]:
        rows["guidedOld" + suffix] = {"bank": "original", "policy": dict(rows[base]["policy"], meaning=0.4, check=0.5)}
        if tag:
            rows["guidedNew" + suffix] = {"bank": tag, "policy": rows["guidedOld" + suffix]["policy"]}
            rows["revised" + suffix] = {"bank": tag, "policy": rows["wide" + suffix]["policy"]}
    if tag:
        for key in DIAGNOSTICS:
            rows[key] = {"bank": key, "policy": rows["wide"]["policy"]}
    return rows


def path(stage, interval, a, p="open", b=None):
    return CACHE / "runs" / stage / f"{interval}-{a}-{b or a}-{p}.json"


def rows(stage, interval, a, p="open", b=None):
    file = path(stage, interval, a, p, b)
    if p == "open" and not file.exists():
        p = "full"
        file = path(stage, interval, a, p, b)
    obj = load(file)
    meta = obj["meta"]
    lo, hi = PLAN["boards"][interval]
    assert (meta["interval"], meta["start"], meta["last"], meta["blue"], meta["red"], meta["task"]) == (
        interval,
        lo,
        hi,
        a,
        b or a,
        p,
    )
    assert meta["sources"] == [digest(HERE / name) for name in ENGINE]
    assert [r["board"] for r in obj["rows"]] == list(range(lo, hi + 1))
    for k, data in zip((a, b or a), meta["spec"], strict=True):
        expected = load(file.parent / f"policy-{k}.json")[k]
        assert all(data[x] == expected[x] for x in ("bank", "policy"))
        if data["bank"] != "original":
            ref = load(CACHE / "tables" / data["bank"] / "ready.json")
            assert all(data[x] == ref[x] for x in ("support", "warning", "owner"))
    return obj["rows"]


def verify_inputs(stage):
    assert stage in ["dev", "test"]
    assert fingerprint() == LOCK["inputs"]
    readers = READERS[:2] if stage == "dev" else READERS
    for reader in ["e5", "gemma", "mpnet", "mini", *readers]:
        assert digest(OLD / (reader + ".f32mat")) == LOCK["geometry"][reader]["grid"], reader
    if stage == "dev":
        return None
    frozen = load(DOC / "freeze.json")
    assert frozen["rules"] == digest(DOC / "protocol.json")
    assert frozen["method"] == digest(DOC / "method.json")
    assert frozen["prior"] == digest(PREVIOUS / "selection.json")
    assert frozen["development"] == digest(DOC / "development.json")
    assert frozen["policies"] == specs(frozen["bank"])
    for f, h in frozen["scripts"].items():
        assert digest(HERE / f) == h, f
    for f, h in frozen["tables"].items():
        assert digest(CACHE / "tables" / f) == h, f
    return frozen


def run(stage, variants, jobs, workers):
    assert 1 <= workers <= 3 and len(set(jobs)) == len(jobs)
    dev = stage == "dev"
    frozen = verify_inputs(stage)
    if not dev:
        assert all(frozen["policies"][name] == v for name, v in variants.items())
    dest = CACHE / "runs" / stage
    dest.mkdir(parents=True, exist_ok=True)
    for k, v in variants.items():
        assert k.isalnum()
        save(dest / f"policy-{k}.json", {k: v})
    pairs = {}
    for interval, a, b, task in jobs:
        assert interval.startswith("development") == dev and a in variants and b in variants
        key = tuple(sorted({a, b}))
        if key not in pairs:
            spec = dest / ("policy-" + "-".join(key) + ".json")
            save(spec, {k: variants[k] for k in key})
            pairs[key] = spec

    def execute(job):
        interval, a, b, task = job
        output = path(stage, interval, a, task, b)
        spec = pairs[tuple(sorted({a, b}))]
        if output.exists():
            rows(stage, interval, a, task, b)
            return
        start = time.monotonic()
        result = subprocess.run(
            ["node", str(HERE / "run.mjs"), str(spec), interval, a, b, task, str(output)],
            text=True,
            check=True,
            stdout=subprocess.PIPE,
        )
        rows(stage, interval, a, task, b)
        print(result.stdout.strip(), round(time.monotonic() - start, 1), "s", flush=True)

    with ThreadPoolExecutor(max_workers=workers) as pool:
        list(pool.map(execute, jobs))


def schedule(stage, variants, mode, names):
    dev = stage.startswith("dev")
    partners = READERS[:2] + ["same"] if dev else READERS + ["same"]
    assert names and set(names) <= variants.keys()
    if mode in ["open", "blind"]:
        interval = (
            ("development" + ("Openings" if mode == "open" else "Blind"))
            if dev
            else ("openings" if mode == "open" else "blind")
        )
        return [
            (interval, a, a, "full" if (a in FULL_EXTRA or dev and variants[a]["policy"]["depth"] == 30000) else "open")
            for a in names
        ]
    if mode == "games":
        return [("developmentGames" if dev else "games", a, a, p) for a, p in product(names, partners)]
    if mode in ["duels", "replication"]:
        assert not dev
        matches = VERSUS if mode == "duels" else CHECKS
        return [(mode, a, b, p) for x, y in matches for p in partners for a, b in [(x, y), (y, x)]]
    raise ValueError(mode)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("stage", choices=["dev", "test"])
    parser.add_argument("mode", choices=["open", "blind", "games", "duels", "replication"])
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--banks", nargs="*", default=[])
    parser.add_argument("--arms", nargs="+")
    args = parser.parse_args()
    if args.stage == "dev":
        pool = specs()
        for tag in args.banks:
            name = tag.replace("-", "").capitalize()
            assert name not in pool
            pool[name] = specs(tag)["revised"]
            pool["guide" + name] = specs(tag)["guidedNew"]
    else:
        assert not args.banks
        pool = load(DOC / "freeze.json")["policies"]
        assert set(pool) == set(ARMS)
    jobs = schedule(args.stage, pool, args.mode, args.arms or list(pool))
    run(args.stage, pool, jobs, args.workers)


if __name__ == "__main__":
    main()
