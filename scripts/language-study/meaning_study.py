"""Italian third round. Lock one Owner before testing game transfer or blind guesses."""
import argparse
from datetime import datetime, timezone
from pathlib import Path
import runpy

import numpy as np
from italian_evidence import ROOT, sha, read, term_id

HERE = Path(__file__).parent
PREV = runpy.run_path(str(HERE / "owner-confirm.py"))
STUDY, CHECK, RESULT, LOAD, SAVE, OUT = (PREV[k] for k in ("STUDY","CHECK","RESULT","LOAD","SAVED","OUT"))
PROTOCOL = OUT / "meaning-protocol.json"
CONFIG = LOAD(PROTOCOL)
DEV, PLAN = CONFIG["development"], CONFIG["confirmation"]
CONTROL = LOAD(OUT / "owner-selection.json")
PRIOR = CONTROL["name"]
LOCK = OUT / "meaning-selection.json"
REPORT = OUT / "meaning-development.json"
assert (PLAN["bootstrap"]["draws"], PLAN["bootstrap"]["seed"]) == (RESULT["DRAW_COUNT"], RESULT["SEED"])
assert STUDY["PLAN"]["development"]["games"] == DEV["full"]


def diagnostic(rows):
    pairs = [(r["clue"], c["word"].lower()) for r in rows for c in r["cards"] if c["layoutId"] in r["intended"]]
    i, j = np.array([(term_id[a], term_id[b]) for a,b in pairs]).T
    weak = (read("gemma-en")[i,j] + read("mpnet-en")[i,j]) / 2 < .135
    def similar(a, b):
        return a[:2] == b[:2] or a[-2:] == b[-2:] or len(set(zip(a,a[1:])) & set(zip(b,b[1:]))) >= 2
    echoes = np.array([similar(a,b) for a,b in pairs])
    return dict(pairs=len(pairs), weak=int(weak.sum()), weakEcho=int((weak & echoes).sum()))


def development():
    start, end = DEV["openings"]
    n = end-start+1
    arms = ["e5", PRIOR] + sorted(p.name.split("-")[0] for p in ROOT.glob(f"sem*-10000-{start}-{n}.json"))
    screen = STUDY["SCORE"]
    metrics, positions, games = {}, {}, {}
    original = screen["inputs"]("e5",start,n,10000)
    for name in arms:
        rows = screen["inputs"](name,start,n,10000)
        assert [r["cards"] for r in rows] == [r["cards"] for r in original]
        metrics[name] = dict(diagnostic=diagnostic(rows), correct={
            key:round(float(screen["metrics"](rows,read(key))["correct"].mean()),6)
            for key in DEV["partners"] if key!="same"})
        p = ROOT / f"positions-{name}-24301-135.json"
        if p.exists():
            sample = LOAD(p)
            assert all(v["positions"]==135 for v in sample.values())
            sample["same"] = sample.pop("e5")
            positions[name] = sample
        actual = STUDY["dev_report"]([name],"games")[name]
        if actual:
            assert set(actual)==set(DEV["partners"])
            for key, stats in actual.items():
                sample = STUDY["rows"](STUDY["develop"]([name],[key],"games"))
                stats["fallbacks"] = sum(row.get("fallback",0) for row in sample)
            games[name] = actual
    SAVE(REPORT,dict(protocol=sha(PROTOCOL.read_bytes()), openings=metrics, positions=positions, games=games))
    print("Development",len(metrics),"opening screens,",len(positions),"positions,",len(games),"full game tests")


def jobs(arm):
    for depth, boards, keys in [(10000,"gameBoards",[*PLAN["transfer"],"same"]),
                                (3000,"smallBoards",PLAN["small"])]:
        for key in keys:
            yield from STUDY["games"](arm,arm,key,PLAN[boards],depth)
    if arm not in ("e5", PRIOR):
        for key in PLAN["duel"]:
            for a,b in ((arm,"e5"),("e5",arm)):
                yield from STUDY["games"](a,b,key,PLAN["duelBoards"])


def provenance():
    record = PREV["provenance"]()
    for path in [PROTOCOL, REPORT, OUT/"owner-selection.json", HERE/"semantic-tables.py",
                 HERE/"meaning_study.py", HERE/"meaning_panel.py", HERE/"italian-openings.mjs",
                 HERE/"play_cli.py", HERE/"decision_metrics.py"]:
        record["sources"][str(path)] = sha(path.read_bytes())
    record["sources"] = {str(Path(k).resolve().relative_to(Path.cwd())):v
                         for k,v in record["sources"].items()}
    return record


def freeze(arm, reason):
    assert not LOCK.exists() and arm.startswith("sem") and reason
    assert arm in LOAD(REPORT)["games"] and LOAD(REPORT)["protocol"] == sha(PROTOCOL.read_bytes())
    assert all(not CHECK["file"](job).exists() for job in jobs(arm))
    assert not list(ROOT.glob(f"*-10000-{PLAN['openings'][0]}-*.json"))
    body = (ROOT / f"{arm}.json").read_bytes()
    SAVE(LOCK, dict(name=arm, prior=PRIOR, reason=reason, sha256=sha(body), bytes=len(body),
                    owner=PREV["same_guesser"](arm), guesser=CONTROL["guesser"],
                    frozenAt=datetime.now(timezone.utc).isoformat(), **provenance()))
    print("Frozen",arm,len(body),"bytes")


def locked():
    assert sha((ROOT / f"{PRIOR}.json").read_bytes()) == CONTROL["sha256"]
    lock = LOAD(LOCK)
    for key,value in provenance().items():
        assert lock[key] == value, key
    arm = lock["name"]
    assert sha((ROOT / f"{arm}.json").read_bytes()) == lock["sha256"]
    assert lock["owner"] == PREV["same_guesser"](arm)
    return arm


def manifest(arm):
    return ROOT / f"meaning-manifest-{arm}.json"


def run(arm, workers):
    if arm == PRIOR:
        assert sha((ROOT / f"{PRIOR}.json").read_bytes()) == CONTROL["sha256"]
    tasks = list(jobs(arm))
    print("Checking",arm,len(tasks),"batches,",sum(CHECK["file"](t).exists() for t in tasks),"already present")
    SAVE(manifest(arm), STUDY["ordered"](tasks,CHECK["run"],workers))


def verified(arm):
    groups = {}
    for task,record in zip(jobs(arm),LOAD(manifest(arm)),strict=True):
        assert task == tuple(record["job"])
        f = CHECK["file"](task)
        assert f.is_file() and sha(f.read_bytes()) == record["sha256"]
        rows = LOAD(f)
        a,b,listener,first,count,depth = task
        assert [r["board"] for r in rows] == list(range(first,first+count))
        assert all(r["vet"] == int(r["reason"]=="assassin") and r["turns"]>0 for r in rows)
        key = f"{listener}-{depth}" if a==b else f"duel-{listener}-" + ("blue" if a==arm else "red")
        groups.setdefault(key,[]).extend(rows)
    return groups


def summarize():
    arm = locked()
    samples = {a:verified(a) for a in ("e5", PRIOR, arm)}
    new = samples[arm]
    duels = {k:RESULT["duel"](new[f"duel-{k}-blue"],new[f"duel-{k}-red"]) for k in PLAN["duel"]}
    pairs = {}
    for ref in ("e5",PRIOR):
        original = samples[ref]
        games = {k:RESULT["paired_games"](original[k],new[k]) for k in original}
        means = {}
        for depth, keys in [(10000,PLAN["transfer"]),(3000,[k for k in PLAN["small"] if k!="same"])]:
            means[str(depth)] = PREV["across"]([(original[f"{k}-{depth}"],new[f"{k}-{depth}"]) for k in keys])
        pairs[ref] = dict(paired=games,mean=means)
    main = pairs["e5"]["mean"]["10000"]["metrics"]
    gates = dict(transfer=main["correct"]["interval95"][0]>0, vet=main["vet"]["delta"]<0,
                 self=pairs["e5"]["paired"]["same-10000"]["metrics"]["correct"]["delta"]>=-.02,
                 guesser=bool(PREV["same_guesser"](arm)))
    fallbacks = {name:{k:sum(r.get("fallback",0) for r in rows) for k,rows in data.items()}
                 for name,data in samples.items()}
    # Do not compare the 96 small-bank boards with all 256 large-bank
    # boards. Isolate vocabulary size with the exact same openings.
    by_size = {}
    for name,sample in samples.items():
        comparisons = {}
        for key in PLAN["small"]:
            small = sample[f"{key}-3000"]
            large = sample[f"{key}-10000"][:len(small)]
            comparisons[key] = (small,large)
        by_size[name] = {key:RESULT["paired_games"](*pair) for key,pair in comparisons.items()}
        by_size[name]["transfer"] = PREV["across"]([pair for k,pair in comparisons.items() if k!="same"])
    out = dict(candidate=arm,selection=sha(LOCK.read_bytes()),bootstrap=PLAN["bootstrap"],
               manifests={k:sha(manifest(k).read_bytes()) for k in samples},vs=pairs,
               partners=PLAN["transfer"],duels=duels,fallbacks=fallbacks,bySize=by_size,gates=gates)
    SAVE(OUT/"meaning-games.json",out)
    for k,m in {"mean":pairs["e5"]["mean"]["10000"],**pairs["e5"]["paired"]}.items():
        print(k,m["metrics"]["correct"],"Vet",m["metrics"]["vet"]["delta"])
    print("Duel",{k:v["winRate"] for k,v in duels.items()},"gates",gates)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("step", choices=["development","baseline","prior","freeze","confirm","score"])
    p.add_argument("--arm")
    p.add_argument("--reason")
    p.add_argument("--workers", type=int, default=5, choices=range(1,7))
    opts = p.parse_args()
    if opts.step == "development":
        development()
    elif opts.step == "freeze":
        freeze(opts.arm, opts.reason)
    elif opts.step == "score":
        summarize()
    else:
        run("e5" if opts.step=="baseline" else PRIOR if opts.step=="prior" else locked(),opts.workers)
