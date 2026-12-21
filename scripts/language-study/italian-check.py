"""Run the exact board ranges specified by the Italian confirmation protocol."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
from italian_evidence import ROOT, sha

OUT = Path("docs/evaluations/language-study")
PLAN = json.loads((OUT/"protocol.json").read_text())["Italian"]["confirmation"]


def jobs(candidate):
    for k, condition, listeners in [
        (10000, "games", [PLAN["listener"]]),
        (10000, "selfGames", ["same"]),
        (10000, "otherGames", PLAN["otherListeners"]),
        (3000, "smallGames", PLAN["smallListeners"]),
    ]:
        first,last=PLAN[condition]
        for name in listeners:
            for start in range(first,last+1,32):
                yield candidate,candidate,name,start,min(last+1-start,32),k
    if candidate!="e5":
        first,last=PLAN["duel"]
        for a,b in [(candidate,"e5"),("e5",candidate)]:
            for start in range(first,last+1,32):
                yield a,b,PLAN["duelListener"],start,min(last+1-start,32),10000


def file(params):
    a,b,listener,start,count,depth=params
    return ROOT/f"games-{a}-{b}-{listener}-{depth}-{start}-{count}.json"


def run(params):
    if not file(params).is_file():
        subprocess.run(["node","scripts/language-study/italian-games.mjs",*map(str,params)],
                       stdout=subprocess.PIPE,text=True,check=True)
    data=json.loads(file(params).read_text())
    assert len(data)==params[4] and [t["board"] for t in data]==list(range(params[3],params[3]+params[4]))
    assert all(r["turns"]>0 and r["winner"] in ("red","blue") and
               r["reason"] in ("assassin","agents") for r in data)
    return dict(job=params, sha256=sha(file(params).read_bytes()))


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("candidate")
    p.add_argument("--workers",type=int,default=4)
    args=p.parse_args()
    if args.candidate!="e5":
        lock=json.loads((OUT/"selection.json").read_text())
        assert lock["name"]==args.candidate and sha((ROOT/(args.candidate+".json")).read_bytes())==lock["sha256"]
        assert lock["protocol"]==sha((OUT/"protocol.json").read_bytes())
        assert all(sha(Path(__file__).with_name(k).read_bytes())==s for k,s in lock["scripts"].items())
        assert all(sha((ROOT/k).read_bytes())==s for k,s in lock["inputs"].items())
    tasks=list(jobs(args.candidate))
    results=[]
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        for i, record in enumerate(pool.map(run,tasks)):
            results.append(record)
            print(i+1, "of", len(tasks), "complete",flush=True)
    target=ROOT/("confirmation-"+args.candidate+".json")
    if target.exists():
        assert json.loads(target.read_text()) == json.loads(json.dumps(results))
    else:
        with target.open("x") as f:
            json.dump(results,f)
