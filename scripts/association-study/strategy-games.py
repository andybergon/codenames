"""Run matched English 30k games outside reserved benchmark offsets."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from itertools import product
import json
from pathlib import Path
import subprocess

ROOT = Path(".cache/strategy-study")
EXP = Path(".cache/embedding-experiments")
OLD = Path(".cache/treats-study")
SPLITS = {"preflight": (5200, 2), "matrix": (5400, 16), "screen": (5600, 32),
          "development": (5800, 96), "confirmation": (6200, 512),
          "duel-test": (6800, 2), "duel": (7000, 512)}
OWNERS = ["bge-small", "blend-minilm-l12", "gemma2", "gemini2"]
PANEL = ["mpnet-base", "voyage-4-large", "minilm-l6", "gemma2", "same"]


def run(job):
    owner, listener, offset, n, side = job
    assert offset >= 5200 and n > 0
    pairing = owner if side == "both" else f"{owner}-{side}"
    root = ROOT / f"{pairing}__{listener}__{offset}-{n}"
    args = ["node", "scripts/benchmark-play-policy.mjs", "--comparison-only", "--split", "custom",
            "--board-offset", str(offset), "--boards", str(n), "--output", f"{root}.json",
            "--operative-model", listener]
    if owner not in OWNERS:
        args += ["--listener-search", owner]
        if side != "both":
            args += ["--listener-side", side]
    elif owner != "bge-small":
        info = (ROOT if owner == "gemini2" else OLD) / f"{owner}-scale.json"
        args += ["--model", owner, "--index-dir", str(EXP / owner / "index"),
                 *json.loads(info.read_text())["commandArguments"]]
    with open(f"{root}.log", "w") as log:
        subprocess.run(args, stdout=log, stderr=log, check=True)
    rep = json.loads(Path(f"{root}.json").read_text())
    cell = rep["policies"]["hybrid"]
    assert [g["board"] for g in cell["gameResults"]] == list(range(offset+1, offset+n+1))
    assert cell["completedGames"] == n and rep["configuration"]["spymaster"]["vocabularySize"] == 30000
    assert rep["configuration"]["operative"]["modelIndex"]["id"] == listener
    if side != "both":
        assert rep["configuration"]["spymaster"]["clueReranker"]["side"] == side
        for g in cell["gameResults"]:
            stats = g["duel"].values()
            for name, total in (("turns","turns"), ("correct","correctGuesses"),
                                ("opponent","wrongTeamHits"), ("neutral","neutralHits"), ("vet","assassinHits")):
                assert sum(row[name] for row in stats) == g[total]
    print(root, n, "complete", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--stage", choices=list(SPLITS), required=True)
    parser.add_argument("--owners", nargs="+", default=OWNERS)
    parser.add_argument("--listeners", nargs="+", default=PANEL)
    parser.add_argument("--workers", type=int, choices=range(1, 7), default=4)
    parsed = parser.parse_args()
    start, size = SPLITS[parsed.stage]
    duel = parsed.stage.startswith("duel")
    if duel and set(parsed.owners).intersection(OWNERS):
        parser.error("Duel requires an experimental Owner against production BGE")
    jobs = [(owner, listener, offset, min(32, start+size-offset), side)
            for offset, owner, listener, side in product(range(start, start+size, 32), parsed.owners,
                parsed.listeners, ["blue", "red"] if duel else ["both"])
            if owner != listener]
    assert len(set(jobs)) == len(jobs)
    with ThreadPoolExecutor(parsed.workers) as pool:
        list(pool.map(run, jobs))
