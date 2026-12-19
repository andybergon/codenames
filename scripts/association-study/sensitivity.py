"""Run the frozen transfer, storage, forced-guess, tempo and competition checks."""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from hashlib import sha256
from itertools import product
import json
import os
from pathlib import Path
import subprocess

CACHE = Path(".cache/strategy-study/sensitivity")
DOCS = Path("docs/evaluations/association-study")
PLAN = json.loads((DOCS / "sensitivity-protocol.json").read_text())


def verify_inputs():
    assert sha256((DOCS / "strategy-protocol.json").read_bytes()).hexdigest() == PLAN["prior"]
    for key, path in PLAN["paths"].items():
        assert sha256(Path(path).read_bytes()).hexdigest() == PLAN["hashes"][key], path


def arms(stage):
    if PLAN.get("knownPartner"):
        choice = None
        if stage in ("confirmation","duel","stress") and not PLAN.get("vocabulary"):
            result = json.loads((DOCS / "partner-screen.json").read_text())
            choice = result["choice"]
            if not choice or choice not in PLAN["candidates"]:
                raise ValueError("No known-partner alternative qualified")
        for owners, listeners, modes in PLAN["cells"][stage]:
            resolved = list(dict.fromkeys(x.replace("CHOICE",choice or "") for x in owners))
            yield from product(resolved,listeners,modes)
        return
    main, panel, modes = PLAN["primary"], PLAN["listeners"], PLAN["modes"]
    if stage == "preflight":
        yield from [("bge-small", panel[0], "native"), ("four-byte", main, "matched"),
                    ("four", main, "compulsory"), ("four-blue", main, "native"),
                    ("four-red", main, "native"), ("four-legal", panel[1], "native")]
    elif stage == "transfer":
        # Distribute the expensive BGE initializations between the workers.
        for mode in ("matched", "compulsory", "native"):
            group = PLAN["arms"]["native" if mode == "native" else "other"]
            yield from product(group, panel, [mode])
    elif stage == "duel":
        yield from product(PLAN["arms"]["duel"], [main], ["native", "matched"])
    elif stage == "pace":
        yield from product(PLAN["arms"]["pace"], [p for p in panel if p != main], ["native"])
    elif stage == "paceConfirmation":
        result = json.loads((DOCS / "pace-screen.json").read_text())
        winner = result["choice"]
        if winner == PLAN["main"]:
            raise ValueError("No pace alternative qualified")
        assert winner in PLAN["arms"]["pace"]
        yield from product([PLAN["main"], winner], panel, ["native"])


def validate(job, path):
    owner, listener, mode, start, n = job
    report = json.loads(path.read_text())
    c = report["configuration"]
    behavior = c["operative"]["partnerPolicy"]
    assert c["operative"]["modelIndex"]["id"] == listener
    assert c["operative"]["modelIndex"]["manifestSha256"] == PLAN["indexes"][listener]
    assert behavior["mode"] == mode and behavior["adapter"] == PLAN["hashes"]["adapter"]
    assert c["spymaster"]["multiClueTolerance"] == (0 if owner == "bge-zero" else 10)
    assert c["spymaster"]["vocabularySize"] == PLAN.get("vocabulary",30000)
    r = c["spymaster"]["clueReranker"]
    if owner.startswith("bge-"):
        assert not r
    else:
        assert r["selector"] + ("" if r["side"] == "both" else "-"+r["side"]) == owner
        assert r["config"] == PLAN["candidates"][r["selector"]]
        for field in ("implementation", "adapter", "manifest"):
            assert r[field] == PLAN["hashes"][field]
        if r["config"].get("packed"):
            assert all(r[k] == PLAN["hashes"][k] for k in ("pack", "decoder"))
    data = report["policies"]["hybrid"]
    assert data["completedGames"] == n
    assert [g["board"] for g in data["gameResults"]] == list(range(start+1, start+n+1))
    if mode == "compulsory":
        assert data["operativeGuessQuality"]["preDeclaredPasses"] == 0
    for g in data["gameResults"]:
        assert not g["stalled"] and not g["bonusGuesses"]
        if "duel" in g:
            for field, outer in (("turns", "turns"), ("correct", "correctGuesses"),
                    ("opponent", "wrongTeamHits"), ("neutral", "neutralHits"),
                    ("vet", "assassinHits"), ("fallbacks", "fallbackClues")):
                assert sum(side[field] for side in g["duel"].values()) == g[outer]


def run(job):
    owner, listener, mode, start, n = job
    stem = CACHE / f"{owner}__{listener}+{mode}__{start}-{n}"
    path = stem.with_suffix(".json")
    if path.exists():
        validate(job, path)
        print(stem.name, "verified", flush=True)
        return
    pending = stem.with_suffix(".pending.json")
    args = ["node", PLAN["paths"]["adapter"], "--comparison-only", "--split", "custom",
            "--board-offset", str(start), "--boards", str(n), "--output", str(pending),
            "--operative-model", listener, "--partner-policy", mode]
    if "vocabulary" in PLAN:
        args += ["--candidates",str(PLAN["vocabulary"])]
    if mode == "noisy":
        args += ["--operative-noise","standard"]
    if owner == "bge-zero":
        args += ["--multi-tolerance", "0"]
    elif owner != "bge-small":
        duel = owner.endswith(("-blue", "-red"))
        args += ["--listener-search", owner.rsplit("-", 1)[0] if duel else owner]
        if duel:
            args += ["--listener-side", owner.rsplit("-", 1)[1]]
    log = stem.with_suffix(".log")
    with log.open("w") as stream:
        result = subprocess.run(args, stdout=stream, stderr=stream, check=False,
            env={**os.environ,"ALLOW_REMOTE_MODELS":"0"})
    if result.returncode:
        raise RuntimeError(f"{stem.name}: inspect {log}")
    validate(job, pending)
    pending.replace(path)
    print(stem.name, "complete", flush=True)


def main():
    global PLAN, CACHE
    parser = argparse.ArgumentParser()
    parser.add_argument("stages", nargs="+")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--known", action="store_true")
    group.add_argument("--tier", choices=["3000","10000","20000","30000","100000"])
    parser.add_argument("--workers", type=int, choices=range(1, 7), default=6)
    args = parser.parse_args()
    if args.known:
        PLAN = json.loads((DOCS / "partner-protocol.json").read_text())
        CACHE = Path(".cache/strategy-study/partner/games")
    elif args.tier:
        schedule = json.loads((DOCS / "vocabulary-protocol.json").read_text())
        PLAN = {**schedule["common"],"vocabulary":int(args.tier)}
        for field in ("paths","hashes"):
            PLAN[field] = {**PLAN[field],**schedule["tables"][args.tier][field]}
        CACHE = Path(".cache/strategy-study/partner/tiers") / args.tier
    if not set(args.stages).issubset(PLAN["ranges"]):
        parser.error("Use a stage defined in the selected protocol")
    verify_inputs()
    CACHE.mkdir(parents=True, exist_ok=True)
    jobs = []
    for stage in args.stages:
        first, last = PLAN["ranges"][stage]
        for offset in range(first-1, last, PLAN["chunk"]):
            jobs.extend((*cell, offset, min(PLAN["chunk"], last-offset)) for cell in arms(stage))
    assert jobs and len(jobs) == len(set(jobs))
    print(len(jobs), "batches", sum(t[-1] for t in jobs), "games", flush=True)
    with ThreadPoolExecutor(args.workers) as pool:
        pending = [pool.submit(run, job) for job in jobs]
        try:
            for future in as_completed(pending):
                future.result()
        except BaseException:
            for future in pending:
                future.cancel()
            raise
    verify_inputs()


if __name__ == "__main__":
    main()
