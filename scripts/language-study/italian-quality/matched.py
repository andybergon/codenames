"""Blinded follow-up holding both targets fixed on unseen boards."""

import argparse
import json
import random
import subprocess

import numpy as np
from jobs import verify_inputs
from jury import LIMIT, MODELS, ROOT, cli, collect, groups_for, public
from quality_common import CACHE, DOC, HERE, IDS, READERS, digest, load, save, sha
from statistics_it import interval, weights
from summarize import BLIND, OUTSIDE, tidy

STAGE = "matched"
PLAN = load(DOC / "matched-plan.json")
FOLDER = ROOT / STAGE
ARMS = ("wide", "revised", "fallback")


def generate(check=False):
    verify_inputs("test")
    meta = {
        "selection": digest(DOC / "freeze.json"),
        "plan": digest(DOC / "matched-plan.json"),
        "scripts": {f: digest(HERE / f) for f in ["matched.mjs", "matched.py"]},
    }

    def run(mode):
        return json.loads(subprocess.check_output(["node", str(HERE / "matched.mjs"), mode]))

    if check:
        sample = run("check")
        compare = load(CACHE / "fallback-check.json")["run"]
        assert sample["start"] == compare["start"] and sample["last"] == sample["start"] + 15
        exact = [[v and v["hits"] for v in x["offers"]] for x in sample["trials"]]
        assert len(exact) >= 12 and compare["values"][: len(exact)] == exact
        print("Reproduced prior fixed-pair reader scores on", len(exact), "targets", flush=True)
        return
    filename = FOLDER / "sample.json"
    if not filename.exists():
        save(filename, {"meta": meta, "data": run("sample")})
    data = load(filename)
    assert data["meta"] == meta
    sample = data["data"]
    assert PLAN["boards"] == [sample["start"], sample["last"]]
    return sample, meta


def prepare():
    sample, meta = generate()
    start, last = PLAN["boards"]
    assert last - start + 1 == 224
    trials = sample["trials"]
    seeds = [r["seed"] for r in trials]
    assert seeds == sorted(set(seeds)) and start <= seeds[0] <= seeds[-1] <= last
    cases, keys, seen = [], {}, {}
    for turn in [0, 1]:
        for idx, r in enumerate(trials):
            seed = r["seed"]
            side = turn ^ random.Random(seed * 7181).randrange(2)
            v = r["offers"][side]
            if not v:
                continue
            assert IDS[v["clue"].lower()] >= 10000
            case = public(r["cards"], seed, v)
            assert case["number"] == len(set(r["targets"])) == 2 and set(r["targets"]) <= set(case["remaining"])
            key = (seed, case["clue"])
            if key not in seen:
                seen[key] = len(cases)
                cases.append(case)
            assert case == cases[seen[key]]
            keys[idx, side] = seen[key]
    locations, groups = groups_for(cases)
    earlier = ["dev", "test", "repeat"]
    used = sum(load(ROOT / s / "manifest.json")["callsPerReader"] for s in earlier)
    for stage in earlier:
        folder = ROOT / stage / "responses"
        assert not list(folder.glob("*.inflight")) and not list(folder.glob("*.stop"))
    old = {p.name for s in earlier for p in (ROOT / s / "responses").glob("*.json")}
    assert len(old) == used * len(MODELS) and (DOC / "repeat.json").exists()
    assert not old.intersection(cli.path_for(cli.identity(m, b, "guess", "Italian")).name for b in groups for m in MODELS)
    assert used + len(groups) <= LIMIT["maxCallsPerSelector"] and len(groups) <= 60
    manifest = {
        **meta,
        "words": sample["words"],
        "boards": last - start + 1,
        "assigned": len(trials),
        "distinct": len(cases),
        "offers": len(keys),
        "callsPerReader": len(groups),
        "previousPerReader": used,
        "prompts": sha(cli.encode(groups).encode()),
        "references": sha(cli.encode(sorted(keys.items())).encode()),
        "sample": digest(FOLDER / "sample.json"),
    }
    return trials, keys, locations, groups, manifest


def summarize(trials, keys, locations, answers):
    readers = [*MODELS, *READERS, "same"]
    valid = np.array([[(i, s) in keys for s in range(2)] for i in range(len(trials))])
    joint = valid.all(axis=1)
    different = np.array([joint[i] and keys[i, 0] != keys[i, 1] for i in range(len(trials))])
    exact = np.zeros((len(trials), 3, len(readers)))
    for (i, s), k in keys.items():
        trial = trials[i]
        g, j = locations[k]
        for col, reader in enumerate(MODELS):
            exact[i, s, col] = set(answers[reader][g][j]) == set(trial["targets"])
        exact[i, s, len(MODELS) :] = np.asarray(trial["offers"][s]["hits"]) == 1
    assert np.array_equal(exact[joint & ~different, 0], exact[joint & ~different, 1])
    exact[:, 2] = np.where(valid[:, 1, None], exact[:, 1], exact[:, 0])
    panels = {}
    for name, group in (BLIND | OUTSIDE).items():
        v = exact[:, :, [readers.index(r) for r in group]].mean(axis=2)
        stats = {}
        for label, mask in [
            ("assigned", np.ones(len(trials), bool)),
            ("bothOffered", joint),
            ("differentClues", different),
        ]:
            if not np.any(mask):
                continue
            x = v[mask]
            out = {"pairs": len(x), **{a: float(x[:, s].mean()) for s, a in enumerate(ARMS)}}
            for s in (1, 2):
                delta = x[:, s] - x[:, 0]
                out[ARMS[s] + "-wide"] = interval(float(delta.mean()), weights(len(delta)) @ delta)
            stats[label] = out
        panels[name] = stats
    return {
        "wideOffers": valid[:, 0].sum(),
        "revisedOffers": valid[:, 1].sum(),
        "bothOffered": joint.sum(),
        "sameClue": (joint & ~different).sum(),
        "fallbackOffers": valid.any(axis=1).sum(),
        "panels": panels,
    }


def run(plan_only, live, workers):
    generate(True)
    trials, keys, locations, groups, manifest = prepare()
    path = FOLDER / "manifest.json"
    if plan_only:
        save(path, manifest)
    assert load(path) == manifest
    print(
        "Fixed targets",
        len(trials),
        "boards",
        manifest["distinct"],
        "public cases",
        len(groups),
        "batches per reader",
        flush=True,
    )
    if plan_only:
        return
    answers, execution = collect(STAGE, groups, live, workers)
    stats = summarize(trials, keys, locations, answers)
    save(
        DOC / "matched.json",
        tidy({**manifest, "execution": execution, "meteredUsd": 0, "retries": 0, "fallbacks": 0, **stats}),
    )
    print("Same targets", stats["panels"]["pooled"]["assigned"])


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    flags = p.add_mutually_exclusive_group()
    flags.add_argument("--check", action="store_true")
    flags.add_argument("--plan", action="store_true")
    flags.add_argument("--collect", action="store_true")
    p.add_argument("--workers", type=int, default=2)
    a = p.parse_args()
    if a.check:
        generate(True)
    else:
        run(a.plan, a.collect, a.workers)
