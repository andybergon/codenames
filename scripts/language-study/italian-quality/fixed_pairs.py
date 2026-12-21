"""Secondary stress test on targets chosen first by the unmodified 10k strategy."""

import argparse
import json
import subprocess

import numpy as np
from jobs import rows, specs, verify_inputs
from quality_common import DOC, HERE, READERS, digest, load, save
from statistics_it import interval, weights


def run(stage):
    verify_inputs(stage)
    check = stage == "dev"
    path = DOC / "freeze.json"
    frozen = specs("identity") if check else load(path)["policies"]
    a, b = (frozen[k] for k in ("wide", "revised"))
    assert a["policy"] == b["policy"]
    existing = rows(stage, "developmentOpenings" if check else "openings", "control")
    cases = [{"board": r["board"], "targets": r["pair"]["intended"]} for r in existing if r["pair"]]
    if check:
        cases = cases[:16]
    readers = (READERS[:2] if check else READERS) + ["same"]
    payload = json.dumps({"policies": [a, b], "cases": cases, "readers": readers})
    src = HERE / "fixed-pairs.mjs"
    data = json.loads(subprocess.check_output(["node", str(src)], text=True, input=payload))
    assert [r["board"] for r in data] == [c["board"] for c in cases]
    valid = np.array([[h is not None for h in r["hits"]] for r in data])
    joint = valid.all(axis=1)
    same = np.array([r["same"] for r in data])
    scores = np.array([[h or [0] * len(readers) for h in r["hits"]] for r in data])
    assert scores.shape == (len(data), 2, len(readers)) and np.isin(scores, [0, 1]).all()
    if check:
        assert np.array_equal(valid[:, 0], valid[:, 1]) and np.array_equal(same, joint)
        assert np.array_equal(scores[:, 0], scores[:, 1])
        print(len(data), "fixed pairs,", int(joint.sum()), "identical valid proposals")
        return
    panels = {}
    for name in ["outside", *readers]:
        vals = scores[:, :, :-1].mean(axis=2) if name == "outside" else scores[:, :, readers.index(name)]
        pairs = {}
        for label, mask in [
            ("assigned", np.ones(len(data), dtype=bool)),
            ("bothOffered", joint),
            ("differentClues", joint & ~same),
        ]:
            v = vals[mask]
            if not len(v):
                continue
            d = v[:, 1] - v[:, 0]
            pairs[label] = {
                "pairs": len(v),
                "wide": float(v[:, 0].mean()),
                "revised": float(v[:, 1].mean()),
                "difference": interval(float(d.mean()), weights(len(v)) @ d),
            }
        panels[name] = pairs
    save(
        DOC / "fixed-pairs.json",
        {
            "selection": digest(path),
            "scripts": {p.name: digest(p) for p in (src, HERE / "fixed_pairs.py")},
            "design": "Same 25 words and two intended cards chosen by the current 10k strategy. Other friendly cards count as neutral during clue search. Both 30k strategies must use the extra words. Count missing offers as failures on all assigned pairs. Overlap subsets describe selection.",
            "boards": len(existing),
            "assigned": len(cases),
            "wideOffers": int(valid[:, 0].sum()),
            "revisedOffers": int(valid[:, 1].sum()),
            "sameClue": int(same.sum()),
            "bothOffered": int(joint.sum()),
            "panels": panels,
        },
    )
    print(len(data), "fixed pairs", panels["outside"])


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("stage", choices=["dev", "test"])
    run(p.parse_args().stage)
