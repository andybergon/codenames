"""A decision check on 240 fresh boards within the original subscription cap."""

import argparse
import json
import subprocess

from jobs import rows, verify_inputs
from jury import LIMIT, MODELS, ROOT, cli, collect, project, score
from quality_common import DOC, HERE, PLAN, digest, load, save, sha
from statistics_it import OPEN, compare, opening, point
from summarize import BLIND, OPEN_KEYS, tidy

TRIAL = load(DOC / "repeat-plan.json")
FOLDER = ROOT / "repeat"


def generate(mode):
    verify_inputs("test")
    assert TRIAL["arms"] == ["control", "wide", "revised"]
    assert PLAN["blind"]["maxCallsPerSelector"] == 300
    meta = {
        "selection": digest(DOC / "freeze.json"),
        "plan": digest(DOC / "repeat-plan.json"),
        "scripts": {f: digest(HERE / f) for f in ["repeat.mjs", "repeat.py"]},
    }
    filename = FOLDER / (mode + ".json")
    if not filename.exists():
        output = subprocess.check_output(["node", str(HERE / "repeat.mjs"), mode])
        save(filename, {"meta": meta, "data": json.loads(output)})
    disk = load(filename)
    assert disk["meta"] == meta
    return disk["data"], meta


def check():
    sample, _ = generate("check")
    for a, data in sample["offers"].items():
        old = rows("test", "blind", a)
        for v, r in zip(data, old[:12], strict=True):
            for field in ("natural", "pair", "extra"):
                if r[field]:
                    r[field]["observers"] = {}
            assert v == r
    print("Reproduced 36 initial cases with unchanged clue generators", flush=True)


def summarized(data):
    means, paired = {}, {}
    for panel, readers in BLIND.items():
        means[panel], paired[panel] = {}, {}
        for kind in ["natural", "extra"]:
            arms = TRIAL["arms"] if kind == "natural" else ["wide", "revised"]
            vectors = {a: opening(data[a], readers, kind) for a in arms}
            means[panel][kind] = {a: point(v, OPEN) for a, v in vectors.items()}
            key = "correct" if kind == "natural" else "exact"
            metrics = {k: OPEN[k] for k in OPEN_KEYS[kind]}
            paired[panel][kind] = {
                "revised-" + b: compare(
                    vectors["revised"], vectors[b], metrics, [key] if b == "wide" and panel == "pooled" else []
                )
                for b in arms[:-1]
            }
    return {"means": means, "paired": paired}


def run(plan_only, live, workers):
    check()
    sample, meta = generate("sample")
    start, end = TRIAL["boards"]
    data, cards = sample["offers"], sample["cards"]
    assert len(cards) == end - start + 1 == 240
    for series in data.values():
        for item in series:
            item["pair"] = None
    keys, locations, groups = project(data, cards, start)
    previous = sum(load(ROOT / stage / "manifest.json")["callsPerReader"] for stage in ["dev", "test"])
    assert previous + len(groups) <= LIMIT["maxCallsPerSelector"]
    old = {p.name for stage in ["dev", "test"] for p in (ROOT / stage / "responses").glob("*.json")}
    assert len(old) == previous * len(MODELS)
    assert not old.intersection(cli.path_for(cli.identity(m, v, "guess", "Italian")).name for v in groups for m in MODELS)
    manifest = {
        "words": sample["words"],
        "boards": len(cards),
        "distinct": len(locations),
        "offers": len(keys),
        "callsPerReader": len(groups),
        "previousPerReader": previous,
        "prompts": sha(cli.encode(groups).encode()),
        "references": sha(cli.encode(sorted(keys.items())).encode()),
        **meta,
    }
    saved = FOLDER / "manifest.json"
    if plan_only:
        save(saved, manifest)
    assert manifest == load(saved)
    print(
        "Repeat",
        len(cards),
        "boards",
        len(locations),
        "distinct offers",
        len(groups),
        "calls per reader",
        "including earlier rounds",
        previous + len(groups),
        flush=True,
    )
    if plan_only:
        return
    answers, execution = collect("repeat", groups, live, workers)
    score(data, cards, keys, locations, answers)
    stats = summarized(data)
    # Recompute the endpoint directly from the guesses, without tally or opening.
    for arm in TRIAL["arms"]:
        total = 0
        for i, board in enumerate(cards):
            targets = {c["word"].lower() for c in board if c["team"] == "friendly"}
            g, j = locations[keys[arm, i, "natural"]]
            for m in MODELS:
                for word in answers[m][g][j]:
                    if word not in targets:
                        break
                    total += 1
        assert abs(total / (len(cards) * len(MODELS)) - stats["means"]["pooled"]["natural"][arm]["correct"]) < 1e-8
    save(
        DOC / "repeat.json",
        tidy({**manifest, "execution": execution, "meteredUsd": 0, "retries": 0, "fallbacks": 0, **stats}),
    )
    print("Repeat vs current 10k", stats["paired"]["pooled"]["natural"]["revised-control"]["correct"])


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    flags = p.add_mutually_exclusive_group()
    flags.add_argument("--check", action="store_true")
    flags.add_argument("--plan", action="store_true")
    flags.add_argument("--collect", action="store_true")
    p.add_argument("--workers", type=int, default=2)
    a = p.parse_args()
    if a.check:
        check()
    else:
        run(a.plan, a.collect, a.workers)
