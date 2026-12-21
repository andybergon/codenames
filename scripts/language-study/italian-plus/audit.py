"""Independent checks for content hashes, denominator choice and hidden-card boundaries."""
import base64
import json
from pathlib import Path
import subprocess
import sys
import numpy as np

from geometry import CACHE, DOC, MODELS, IDS, PUBLIC, TERMS, matrix, sha, write
from batch import ARMS, PLAN, READERS, HERE, fingerprint, load
from metrics import result


def require(ok, label):
    if not ok:
        raise ValueError(f"Evidence mismatch: {label}")


def verify_inputs():
    selection = load(DOC/"selection.json")
    require(fingerprint()==selection["inputs"],"frozen inputs")
    require(sha((DOC/"development.json").read_bytes())==selection["development"],"development")
    for tag in MODELS:
        expected = selection["geometry"][tag]["grid"]
        require(sha(matrix(tag))==expected,tag)
    index = CACHE/"index"
    original = load(PUBLIC/"manifest.json")
    manifest = load(index/"manifest.json")
    for desc in original["shards"]:
        part = desc["file"]
        require((PUBLIC/part).read_bytes()==(index/part).read_bytes(),"shard "+part)
    for field in ("model","quantization","centering"):
        require(manifest[field]==original[field],"index "+field)
    pieces = [load(index/p["file"]) for p in manifest["shards"]]
    vectors = b"".join(base64.b64decode(p["vectors"],validate=True) for p in pieces)
    require([w for p in pieces for w in p["clues"]]==TERMS,"index word order")
    require(sha(vectors)==selection["geometry"]["e5"]["vectors"],"int8 clue bytes")
    # Verify the vectors in use in Node, not just the first compatible cache
    # metadata file found by Python. The descriptor also pins the word order.
    script = """
    import { byWord,words } from "./scripts/language-study/italian-runtime.mjs";
    import { createHash } from "node:crypto";
    const hash=createHash("sha256");
    for (const word of words) hash.update(byWord.get(word));
    console.log(hash.digest("hex"));
    """
    actual = subprocess.check_output(["node","--input-type=module","-e",script],text=True).strip()
    require(actual==selection["geometry"]["e5"]["cards"],"live board vectors")
    print("Verified",len(selection["inputs"]),"locked inputs,",len(MODELS),"matrix hashes and the runtime card bank")


def boards():
    extra = load(DOC/"extension-plan.json")
    ranges = [s for s in PLAN["boards"].values() if isinstance(s,list)]
    ranges += [extra[k] for k in ("developmentOpenings","developmentGames","confirmationOpenings","confirmationGames")]
    ranges += [load(DOC/"replication-plan.json")["boards"]]
    ids = [b for a,z in ranges for b in range(a,z+1)]
    require(len(ids)==len(set(ids)),"disjoint seed ranges")
    code = """
    import {makeBoard} from "./scripts/language-study/italian-runtime.mjs";
    import {readFileSync} from "node:fs";
    const seeds=JSON.parse(readFileSync(0));
    console.log(JSON.stringify(seeds.map(n=>makeBoard(n).cards)));
    """
    data = json.loads(subprocess.check_output(["node","--input-type=module","-e",code],
                                               input=json.dumps(ids).encode()))
    games = dict(zip(ids,data,strict=True))
    require(len({tuple(sorted(c["word"] for c in r)) for r in data})==len(ids),"distinct starting word sets")
    return games


def independent_openings(games):
    # First rank public card columns independently in NumPy. Only then join
    # roles and compare the complete measured record from the Node process.
    grids = {tag:matrix(tag) for tag in READERS}
    summary = load(DOC/"openings.json")
    checked = 0
    values = {}
    for key in ARMS:
        by_board = []
        for record in result("final","openings",key)["rows"]:
            cards = games[record["board"]]
            words = [IDS[c["word"].lower()] for c in cards]
            for kind in ("natural","pair"):
                clue = record[kind]
                if clue is None:
                    require(kind=="pair","missing natural clue")
                    continue
                row,n = IDS[clue["clue"]],clue["number"]
                scores = []
                for p,grid in grids.items():
                    order = np.argsort(-grid[row,words],kind="stable")[:n]
                    ids = [cards[i]["layoutId"] for i in order]
                    outcomes = [cards[i]["team"] for i in order]
                    stop = next((i for i,t in enumerate(outcomes) if t!="friendly"),n)
                    expected = dict(hits=stop, error=outcomes[stop] if stop<n else None,
                        targets=len(set(ids)&set(clue["intended"])), weak=clue["weak"] in ids)
                    require(expected==clue["observers"][p],f"{key} {p} {kind}")
                    scores.append(stop)
                    checked += 1
                if kind=="natural":
                    by_board.append(np.mean(scores))
        values[key]=np.asarray(by_board)
        require(abs(values[key].mean()-summary["natural"]["scores"][key]["correct"])<1e-6,key)
    rng = np.random.default_rng(PLAN["bootstrap"]["seed"])
    size = len(values["control"])
    reps = rng.multinomial(size,[1/size]*size,PLAN["bootstrap"]["draws"])
    for key in ("four","wide","human","all"):
        dif = values[key]-values["control"]
        bounds = np.quantile(reps@dif/size,[.00625,.99375])
        expected = summary["natural"]["paired95"]["control to "+key]["primary9875"]
        require(np.allclose([dif.mean(),*bounds],expected,atol=1.e-6,rtol=0),key+" adjusted interval")
    return checked


def verify_results():
    from extension_report import pins, KEEP
    import replication
    from compare import rounded
    require(load(DOC/"extension-selection.json")["inputs"]==pins(),"extension inputs")
    repeat = load(DOC/"replication.json")
    require(rounded(replication.report())=={k:v for k,v in repeat.items() if k!="selection"},"fresh duels")
    replication_n = sum(r["games"] for panels in repeat["matches"].values() for p,r in panels.items()
                        if p!="transfer")
    # 32 boards were used to time the opening search before any gameplay on them.
    # Repeat the check excluding those boards to rule out dependence on that slice.
    def exclude_timing(*args):
        return {"rows":replication.checked(*args)["rows"][32:]}
    without_timing = {}
    for a,b,players in replication.SPEC["matches"]:
        r = replication.duel_entry(a,players,b,exclude_timing)
        without_timing[a+" vs "+b]=dict(games=r["games"],wins=int(r["wins"]),win95=rounded(r["win95"]))
    extra_n = 0
    from extension import EX, contestants
    start,end=load(DOC/"extension-plan.json")["confirmationGames"]
    for key in KEEP:
        for p in READERS+["same"]:
            bank = contestants()[key]["bank"]
            rows = load(EX/("bank-"+bank)/CACHE/f"confirmation-{key}-{p}.json")["rows"]
            require([r["board"] for r in rows]==list(range(start,end+1)),"extension coverage")
            for r in rows:
                require(r["reason"] in ("agents","assassin") and r["vet"]==int(r["reason"]=="assassin"),
                        "extension end")
            extra_n+=len(rows)
    games = boards()
    count = independent_openings(games)
    duels = load(DOC/"duels.json")["challengers"] | load(DOC/"additional-duels.json")["challengers"]
    verified = 0
    for key,summary in duels.items():
        for p in READERS+["same"]:
            wins = 0
            for a,b,side in [(key,"control","blue"),("control",key,"red")]:
                for r in result("final","duels",a,p,b)["rows"]:
                    wins += int(r["winner"]==side)
                    require(r["turns"]==r["red"]["turns"]+r["blue"]["turns"],"duel turns")
                    require(r["reason"] in ("agents","assassin"),"duel end")
                    if r["reason"]=="assassin":
                        require(r[r["winner"]]["vet"]==0 and r["vet"]==1,"Vet winner")
                    verified += 1
            require(wins==summary[p]["wins"],"duel totals "+key)
    regular = 0
    for p in ["same"]+READERS+["plus"]:
        for arm in [*ARMS,"switch1_10"]:
            if p=="plus" and "operative" not in load(DOC/"selection.json")["policies"].get(arm,{}):
                continue
            rows = result("final","games",arm,p)["rows"]
            for row in rows:
                require(row["reason"] in ("agents","assassin"),"game end")
                require(0<=row["both"]<=row["firstTwo"]<=row["twos"]<=row["multi"]<=row["turns"],"pair counts")
                if p in READERS:
                    require(row["early"]==row["forced"]==0,"compulsory reader")
                regular+=1
    print("Checked",len(games),"starting grids,",count,"public rankings,",regular,"regular games,",verified,"duels")
    sources = sorted([*HERE.glob("*.py"),*HERE.glob("*.mjs")])
    data = sorted(p for p in DOC.glob("*.json") if p.name not in ("audit.json",) and not p.name.endswith("-report.json"))
    record = dict(lockedCommit="1f4095c", startBoards=len(games), rescored=count, primaryContrasts=4,
                  regularGames=regular, duels=verified, extensionGames=extra_n, replicationGames=replication_n,
                  totalGames=regular+verified+extra_n+replication_n,
                  replicationWithoutTimingBoards=without_timing,
                  provenance="The analysis scripts and final aggregates were added after the selection commit.",
                  files={str(f.resolve().relative_to(Path.cwd())):sha(f.read_bytes()) for f in sources+data})
    write(DOC/"audit.json",(json.dumps(record,indent=2)+"\n").encode())


if __name__=="__main__":
    if not __debug__:
        raise RuntimeError("Run without Python optimization so that integrity assertions are on")
    verify_inputs()
    if sys.argv[1:]==["--results"]:
        verify_results()
    elif sys.argv[1:]:
        sys.exit("usage: audit.py [--results]")
