"""Two prespecified development follow-ups using the frozen local simulator."""

import argparse
import subprocess
from concurrent.futures import ThreadPoolExecutor
from itertools import product
from pathlib import Path

from jobs import ENGINE, rows, specs, verify_inputs
from quality_common import CACHE, DOC, HERE, PLAN, READERS, digest, load, save, sha
from statistics_it import (
    GAME,
    KINDS,
    OPEN,
    duel,
    games,
    opening,
    point,
    summarize_matches,
)
from summarize import OUTSIDE, tidy

OUT = CACHE / "supplement"
ACTIVE = [*READERS, "same"]
TRIAL = load(DOC / "gloss-plan.json")
VARIANTS = load(DOC / "sensitivity-plan.json")
CONTROL = TRIAL["challenger"]
RIVALS = TRIAL["opponents"]
NAMES = list(VARIANTS["scoreFiles"])


def settings():
    frozen = verify_inputs("test")
    assert VARIANTS["selection"] == digest(DOC / "freeze.json")
    assert sorted([*NAMES, frozen["bank"]]) == sorted(load(DOC / "development.json")["ranking"])
    assert CONTROL == "gloss" and RIVALS == ["control", "wide", "revised"]
    assert TRIAL["phases"] == ["duels", "replication"]
    for tag, files in VARIANTS["scoreFiles"].items():
        for name, value in files.items():
            assert digest(CACHE / "tables" / tag / name) == value
    policies = {name: frozen["policies"][name] for name in [CONTROL, *RIVALS]}
    for name in NAMES:
        policies[name] = specs(name)["revised"]
        assert policies[name]["policy"] == policies["revised"]["policy"]
    return policies


def schedule():
    for name in NAMES:
        yield ("openings", name, name, "full")
        for p in ACTIVE:
            yield ("games", name, name, p)
    for phase, rival, p in product(TRIAL["phases"], RIVALS, ACTIVE):
        yield (phase, CONTROL, rival, p)
        yield (phase, rival, CONTROL, p)


def file(job):
    return OUT / ("-".join(job) + ".json")


def load_rows(policies, phase, a, b, task):
    result = load(file((phase, a, b, task)))
    meta = result["meta"]
    lo, hi = PLAN["boards"][phase]
    assert (meta["interval"], meta["start"], meta["last"], meta["blue"], meta["red"], meta["task"]) == (
        phase,
        lo,
        hi,
        a,
        b,
        task,
    )
    assert meta["sources"] == [digest(HERE / name) for name in ENGINE]
    assert meta["readers"] == (ACTIVE if task == "full" else [])
    for name, ids in zip((a, b), meta["spec"], strict=True):
        expected = policies[name]
        assert all(ids[k] == v for k, v in expected.items())
        if ids["bank"] != "original":
            table = load(CACHE / "tables" / ids["bank"] / "ready.json")
            assert all(table[k] == ids[k] for k in ("support", "warning", "owner"))
    values = result["rows"]
    assert [r["board"] for r in values] == list(range(lo, hi + 1))
    if task != "full":
        for r in values:
            assert r["reason"] in ("agents", "assassin") and r["vet"] == int(r["reason"] == "assassin")
            assert r["winner"] in ("blue", "red") and 0 < r["turns"] < 200
            assert 0 <= r["correct"] + r["wrong"] <= 17 and 0 <= r["neutral"] <= 7
            assert 0 <= r["extraTwos"] <= r["twos"] <= r["multi"] <= r["turns"]
            assert 0 <= r["extraExact"] <= r["exact"] <= r["both"] <= r["firstTwo"] <= r["twos"]
            if a != b:
                assert r[r["winner"]]["vet"] == 0
                assert all(
                    r[k] == r["blue"][k] + r["red"][k] for k in ("turns", "vet", "tail", "correct", "early", "exact")
                )
    return values


def execute(policies, workers):
    assert 1 <= workers <= 3
    OUT.mkdir(exist_ok=True, parents=True)
    spec = OUT / "policies.json"
    save(spec, policies)

    # Use exactly the main runner, including its provenance and legality checks.
    def run(job):
        filename = file(job)
        if not filename.exists():
            subprocess.run(["node", str(HERE / "run.mjs"), str(spec), *job, str(filename)], check=True)
        load_rows(policies, *job)

    with ThreadPoolExecutor(max_workers=workers) as pool:
        list(pool.map(run, schedule()))


def sensitivity(policies):
    refs = ["wide", "revised"]
    candidates = [*refs, *NAMES]
    offers = {
        a: rows("test", "openings", a) if a in refs else load_rows(policies, "openings", a, a, "full") for a in candidates
    }
    played = {
        (a, p): rows("test", "games", a, p) if a in refs else load_rows(policies, "games", a, a, p)
        for a, p in product(candidates, ACTIVE)
    }
    out = {}
    for panel, readers in OUTSIDE.items():
        stats = {a: games([played[a, p] for p in readers]) for a in candidates}
        summary = {a: {"games": point(stats[a], GAME)} for a in candidates}
        for kind in KINDS:
            for a in candidates:
                summary[a][kind] = point(opening(offers[a], readers, kind), OPEN)
        for k in refs:
            for source, section in [("games", "games"), ("openings", "natural")]:
                known = load(DOC / (source + ".json"))["means"][panel]
                reference = known if source == "games" else known[section]
                assert tidy(summary[k][section]) == reference[k]
        out[panel] = summary
    return {"count": sum(len(played[a, p]) for a, p in product(NAMES, ACTIVE)), "scores": out}


def matches(policies, phase):
    comparisons = {}
    count = 0
    for b in RIVALS:
        raw = {}
        for p in ACTIVE:
            blue = load_rows(policies, phase, CONTROL, b, p)
            red = load_rows(policies, phase, b, CONTROL, p)
            raw[p] = duel(blue, red)
            count += len(blue) + len(red)
        summary = {key: summarize_matches([raw[p] for p in partners]) for key, partners in OUTSIDE.items()}
        for p in ACTIVE:
            wins = sum(
                item["winner"] == color
                for x, y, color in [(CONTROL, b, "blue"), (b, CONTROL, "red")]
                for item in load_rows(policies, phase, x, y, p)
            )
            assert wins == summary[p]["wins"]
        comparisons[CONTROL + "-" + b] = summary
    return {"count": count, "comparisons": comparisons}


def summarize(policies):
    results = {"sensitivity": sensitivity(policies), **{p: matches(policies, p) for p in TRIAL["phases"]}}
    checks = "\n".join(f"{file(job).name}:{digest(file(job))}" for job in schedule())
    count = sum(d["count"] for d in results.values())
    assert count == 16384 and settings() == policies
    save(
        DOC / "supplement.json",
        tidy(
            {
                "selection": digest(DOC / "freeze.json"),
                "plans": {k: digest(DOC / (k + "-plan.json")) for k in ["gloss", "sensitivity"]},
                "script": digest(Path(__file__)),
                "outcomesDigest": sha(checks.encode()),
                "validatedGames": count,
                "additionalRequests": 0,
                "note": "Both experiments use the same held-out boards and readers as the main study. Existing baselines appear for comparison and do not count as additional games.",
                **results,
            }
        ),
    )
    print("Validated additional games", count)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("step", choices=["plan", "run", "summarize"])
    p.add_argument("--workers", type=int, default=3)
    args = p.parse_args()
    policies = settings()
    jobs = list(schedule())
    assert len(set(jobs)) == len(jobs) == 68
    print(len(jobs), "cells", sum(file(j).exists() for j in jobs), "already present", flush=True)
    if args.step == "run":
        execute(policies, args.workers)
    if args.step == "summarize":
        summarize(policies)
