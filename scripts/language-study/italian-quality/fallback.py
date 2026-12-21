"""Measure whether a second attempt improves fixed-target coverage on fresh boards."""

import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
from jobs import verify_inputs
from quality_common import CACHE, DOC, HERE, PLAN, READERS, digest, load, save, sha
from statistics_it import interval, weights
from summarize import tidy


def replay(phase):
    verify_inputs("test")
    inputs = {
        "selection": digest(DOC / "freeze.json"),
        "plan": digest(DOC / "fallback-plan.json"),
        "scripts": {name: digest(HERE / name) for name in ["fallback.mjs", Path(__file__).name]},
    }
    cache = CACHE / f"fallback-{phase}.json"
    if not cache.exists():
        output = subprocess.check_output(["node", str(HERE / "fallback.mjs"), phase])
        save(cache, {"inputs": inputs, "run": json.loads(output)})
    rec = load(cache)
    assert rec["inputs"] == inputs
    data = rec["run"]
    readers = data["readers"]
    assert readers == READERS + ["same"]
    bounds = PLAN["boards"]["openings"] if phase == "check" else load(DOC / "fallback-plan.json")["boards"]
    assert bounds == [data["start"], data["last"]]
    eligible = data["values"]
    avail = np.array([[a is not None, b is not None] for a, b in eligible])
    missed = [0] * len(readers)
    scores = np.array([[a or missed, b or missed, b or a or missed] for a, b in eligible])
    assert scores.shape == (len(eligible), 3, len(readers)) and np.isin(scores, [-1, 0, 1]).all()
    assert np.array_equal(scores[:, 2, :], np.where(avail[:, 1, None], scores[:, 1, :], scores[:, 0, :]))
    panels = {}
    for name in [*readers, "outside"]:
        sample = scores[:, :, :-1] if name == "outside" else scores[:, :, [readers.index(name)]]
        panels[name] = {}
        for label, target in [("exact", 1), ("vet", -1)]:
            v = (sample == target).mean(axis=2)
            result = {k: float(v[:, i].mean()) for i, k in enumerate(["wide", "revised", "fallback"])}
            for i, k in enumerate(["wide", "revised"]):
                delta = v[:, 2] - v[:, i]
                result["fallback-" + k] = interval(float(delta.mean()), weights(len(v)) @ delta)
            panels[name][label] = result
    totals = {
        "boards": bounds[1] - bounds[0] + 1,
        "assigned": len(eligible),
        "bothOffered": int(avail.all(1).sum()),
        "wideOffers": int(avail[:, 0].sum()),
        "revisedOffers": int(avail[:, 1].sum()),
        "fallbackOffers": int(avail.any(1).sum()),
    }
    if phase == "check":
        previous = load(DOC / "fixed-pairs.json")
        assert all(previous[k] == v for k, v in totals.items() if k != "fallbackOffers")
        for p in panels:
            for a in ["wide", "revised"]:
                assert abs(previous["panels"][p]["assigned"][a] - panels[p]["exact"][a]) < 1e-8
        print("Reproduced prior fixed-pair results", len(eligible), "boards")
        return
    assert (CACHE / "fallback-check.json").exists()
    save(
        DOC / "fallback.json",
        tidy(
            {
                **inputs,
                **totals,
                "words": data["boards"],
                "againstEarlierSeeds": bounds[0],
                "observations": sha(json.dumps(eligible).encode()),
                "panels": panels,
            }
        ),
    )
    print(totals, panels["outside"])


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("step", choices=["check", "fresh"])
    step = p.parse_args().step
    replay("check")
    if step == "fresh":
        replay("fresh")
