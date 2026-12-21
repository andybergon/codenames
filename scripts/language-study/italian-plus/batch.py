"""Run paired simulations. Development, selection and confirmation use different seeds."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import time
from geometry import CACHE, DOC, sha, write

HERE = Path(__file__).parent
PLAN = json.loads((DOC / "protocol.json").read_bytes())
READERS = ["itbert", "use", "m3"]
ARMS = ["control", "wide", "human", "four", "wideHuman", "fourHuman", "fourWide", "all"]


def factorial(four, source, weight, operative=.12):
    signal = dict(source=source, weight=weight)
    result = {}
    for key in ARMS:
        enable = key in ("human", "wideHuman", "fourHuman", "all")
        spec = {"depth": 30000 if key in ("wide", "wideHuman", "fourWide", "all") else 10000}
        if key in ("four", "fourHuman", "fourWide", "all"):
            spec.update(four)
        if enable:
            spec.update(signal=signal, operative=dict(source=source, weight=operative))
        result[key] = spec
    return result


def variants():
    models = factorial({"four": True}, "native", .16)
    for name, changes in {
        "slow": {"scale": .78},
        "fast": {"scale": 1.15},
        "pairs": {"policy": {"pairBonus": .25}},
        "matched": {"check": .75, "policy": {"pairBonus": .18}},
        "guarded": {"meaning": .48, "check": .65, "policy": {"pairBonus": .22}},
        "pace": {"meaning": .45, "check": .75, "policy": {"pairBonus": .41}},
        "supports": {"meaning": .55, "policy": {"support": True, "pairBonus": .35}},
    }.items():
        models[name] = dict(depth=10000, four=True, **changes)
    for source, weight in [("direct", .16), ("native", .08), ("native", .25), ("profile", .16)]:
        for engine in ("control", "four"):
            key = engine + source + str(round(weight*100))
            models[key] = dict(models[engine], signal=dict(source=source, weight=weight))
    return models


def files():
    return [HERE / p for p in ("engines.mjs", "frozen.mjs", "run.mjs", "geometry.py", "prepare.mjs",
                               "operative.mjs", "human.py", "encode.mjs", "panel.py", "metrics.py",
                               "external.py", "typed.mjs", "batch.py", "switch.py", "pace.py")] + [
        HERE.parent / "play_cli.py", HERE.parent / "decision_metrics.py", HERE.parent / "italian-runtime.mjs",
        HERE.parent.parent / "generate-italian-data.mjs",
        Path("src/model.js"), Path("src/play/bots.js"), Path("src/play/game-state.js"),
        Path("server/partner-engine.js"), Path("scripts/association-study/listener-search.mjs"),
        DOC / "protocol.json", CACHE / "geometry.json", CACHE / "human.json", CACHE / "filters.json",
        CACHE / "native.json", CACHE / "tail.u16", CACHE / "operative.f32mat",
        *(CACHE / f"{m}.f32mat" for m in ["support","warning","guess"])]


def fingerprint():
    return {f.name: sha(f.read_bytes()) for f in files()}


def load(p):
    return json.loads(p.read_bytes())


def execute(stage, variants, jobs, workers):
    assert 1 <= workers <= 3
    folder = CACHE / stage
    folder.mkdir(exist_ok=True, parents=True)
    spec = folder / "policies.json"
    write(spec, json.dumps(variants, indent=2).encode())
    def work(job):
        interval, a, b, partner = job
        first, end = PLAN["boards"][interval]
        key = f"{interval}-{a}-{b}-{partner}"
        output = folder / (key+".json")
        if output.exists():
            obj = load(output)
            meta = obj["meta"]
            assert (meta["task"], meta["first"], meta["n"]) == (partner, first, end-first+1)
            assert meta["spec"] == [variants[a], variants[b]] and len(obj["rows"]) == end-first+1
            assert meta["scripts"] == [sha((HERE / f).read_bytes())
                                       for f in ("frozen.mjs", "engines.mjs", "run.mjs")]
            return
        assert a in variants and b in variants
        print("start",key,flush=True)
        started = time.monotonic()
        result = subprocess.run(["node", str(HERE/"run.mjs"), str(spec), a, b, partner,
                                str(first), str(end-first+1), str(output)], stdout=subprocess.PIPE,
                                text=True, check=True)
        print("done",key,round(time.monotonic()-started,1),result.stdout.splitlines()[-1],flush=True)
    assert len(set(jobs)) == len(jobs)
    with ThreadPoolExecutor(max_workers=workers) as pool:
        list(pool.map(work, jobs))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("stage", choices=["dev", "final"])
    parser.add_argument("test", choices=["open", "games", "blind", "duels", "extra", "switch"])
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--only", nargs="+")
    args = parser.parse_args()
    dev = args.stage == "dev"
    if dev:
        models = variants()
    else:
        lock = load(DOC / "selection.json")
        assert lock["inputs"] == fingerprint()
        models = lock["policies"]
        assert list(models) == ARMS
        models = {**models, **lock["switch"]}
    keys = args.only or (list(models) if dev else ARMS)
    if args.test == "open":
        jobs = [("developmentOpenings" if dev else "openings", k,k,"open") for k in keys]
    elif args.test == "games":
        partners = (READERS[:2] if dev else READERS) + ["same"]
        jobs = [("developmentGames" if dev else "games", k,k,p) for p in partners for k in keys]
    elif args.test == "extra":
        jobs = [("developmentGames" if dev else "games", k,k,"plus") for k in keys if "operative" in models[k]]
    elif args.test == "blind":
        assert not dev
        jobs = [("blind",k,k,"open") for k in keys]
    elif args.test == "switch":
        assert not dev
        jobs = [("games",k,k,p) for p in READERS+["same"] for k in lock["switch"]]
    else:
        assert not dev
        jobs = [("duels",a,b,p) for key in [lock["duel"], *lock["switch"]] for p in READERS+["same"]
                for a,b in [(key,"control"),("control",key)]]
    execute(args.stage,models,jobs,args.workers)


if __name__ == "__main__":
    main()
