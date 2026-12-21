"""Second round, with disjoint development, frozen confirmation and side-swapped games."""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import runpy
import re
import subprocess

from italian_evidence import ROOT, sha, read

HERE=Path(__file__).parent
OUT=Path("docs/evaluations/language-study")
PLAN=json.loads((OUT/"owner-protocol.json").read_bytes())
CHECK=runpy.run_path(str(HERE/"italian-check.py"))
RESULT=runpy.run_path(str(HERE/"italian-results.py"))
SCORE=runpy.run_path(str(HERE/"italian-screen.py"))
PARTNERS=PLAN["development"]["partners"]


def saved(path, value):
    if path.exists():
        assert json.loads(path.read_bytes())==json.loads(json.dumps(value)), path
        return
    with path.open("x") as f:
        json.dump(value,f,indent=2,ensure_ascii=False,allow_nan=False)
        f.write("\n")


def ordered(tasks, fn, workers):
    results=[]
    jobs=list(tasks)
    assert len(set(jobs))==len(jobs)
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for i,r in enumerate(pool.map(fn,jobs),1):
            results.append(r)
            if i%4==0 or i==len(jobs):
                print(i,"of",len(jobs),"verified",flush=True)
    return results


def validate(key):
    assert re.fullmatch(r"[a-z0-9]+",key)
    if key!="e5":
        assert (ROOT/(key+".json")).is_file()


def games(a,b,listener,bounds,k=10000):
    validate(a)
    validate(b)
    begin,end=bounds
    for start in range(begin,end+1,32):
        yield (a,b,listener,start,min(32,end+1-start),k)


def develop(arms,partners,group):
    assert set(partners)<=set(PARTNERS)
    assert group in ["games","additional"]
    return [task for arm in arms for p in partners
            for task in games(arm,arm,p,PLAN["development"][group])]


def rows(tasks):
    return [r for t in tasks for r in json.loads(CHECK["file"](t).read_bytes())]


def opening(arm):
    validate(arm)
    first,last=PLAN["development"]["openings"]
    n=last-first+1
    path=ROOT/f"{arm}-10000-{first}-{n}.json"
    if not path.exists():
        subprocess.run(["node",str(HERE/"italian-openings.mjs"),arm,str(first),str(n),"10000"],
                       check=True,stdout=subprocess.PIPE)
    data=SCORE["inputs"](arm,first,n,10000)
    assert all(1<=r["number"]<=9 for r in data)
    return {m:SCORE["mean"](SCORE["metrics"](data,read(m))) for m in PARTNERS if m!="same"}


def dev_report(arms,group):
    body={}
    for arm in arms:
        scores={}
        for p in PARTNERS:
            tasks=develop([arm],[p],group)
            if not all(CHECK["file"](t).is_file() for t in tasks):
                continue
            data=rows(tasks)
            lo,hi=PLAN["development"][group]
            assert [r["board"] for r in data]==list(range(lo,hi+1))
            s=lambda col:sum(r[col] for r in data)
            scores[p]={k:round(s(k)/s("turns"),5) for k in ["correct","multi","wrong","neutral"]}
            scores[p].update(vet=s("vet"),games=len(data),turns=s("turns"))
        body[arm]=scores
    return body


def show(body):
    print("Each partner: correct / wrong / neutral / Vet count or fraction / multi")
    for arm,scores in body.items():
        print(arm,"  ".join(p+" "+" ".join(str(round(v[k],3)) for k in
            ["correct","wrong","neutral","vet","multi"]) for p,v in scores.items()))


def export(arms):
    # Export only aggregates. A distinct guesser cannot affect a compulsory
    # transfer game. Reuse those rows only after verifying identical Owners.
    def complete(key):
        scores=dev_report([key],"games")[key]
        if key.endswith("pair"):
            source=key[:-4]
            merged=json.loads((ROOT/(key+".json")).read_bytes())
            source_data=json.loads((ROOT/(source+".json")).read_bytes())
            original=json.loads((ROOT/"clean30.json").read_bytes())
            owner=merged.pop("owner")
            assert merged==original
            expected={k:v for k,v in source_data.items() if k not in ["version","terms"]}
            if "data" not in owner:
                assert expected.pop("width")==original["width"]
                full_table=base64.b64decode(original["data"])
                assert full_table.startswith(base64.b64decode(expected.pop("data")))
            assert owner==expected
            source_scores=dev_report([source],"games")[source]
            assert "same" not in source_scores and set(scores)=={"same"}
            scores.update(source_scores)
        if key not in ("e5","clean30"):
            body=json.loads((ROOT/(key+".json")).read_bytes())
            body.pop("owner")
            assert body==json.loads((ROOT/"clean30.json").read_bytes())
        assert set(scores)==set(PARTNERS),key
        return scores

    positions={}
    for path in sorted(ROOT.glob("positions-*-24301-135.json")):
        key=path.stem.split("-")[1]
        sample=json.loads(path.read_bytes())
        assert set(sample)=={"e5","qwen","labse","bge3"} and all(s["positions"]==135 for s in sample.values())
        sample["same"]=sample.pop("e5")
        positions[key]=sample
    openings={}
    for path in sorted(ROOT.glob("*-10000-22001-160.json")):
        key=path.stem.split("-")[0]
        if (key in ("e5","clean","wide","gem24") or key.startswith(("backed","risk"))
            or key.startswith("o") and key!="open"):
            openings[key]=opening(key)
    finals={key:complete(key) for key in arms}
    extra={k:v for k,v in dev_report(arms,"additional").items() if v}
    assert all(set(v)=={"bge3","same"} for v in extra.values())
    report=dict(method="Selection data only. Counts for intermediate positions and Vet losses. "
        "Other game statistics except turns are per-turn ratios. The 300-board comparison shares "
        "135 board seeds with the position screen. It is not a new held-out result.",
        plan=sha((OUT/"owner-protocol.json").read_bytes()),
        openings=openings,positions=positions,finalists=finals,
        transferOnly=dev_report(["ogemstrong","omedian"],"games"),additional=extra)
    saved(OUT/"owner-development.json",report)
    print(len(openings),"openings arms,",len(positions),"positions arms,",len(finals),"game arms")
    show(finals)
    show(extra)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("action",choices=["open","games","measure","export"])
    parser.add_argument("arms",nargs="+")
    parser.add_argument("--group",choices=["games","additional"],default="games")
    parser.add_argument("--partners",nargs="+",default=PARTNERS)
    parser.add_argument("--workers",type=int,default=5)
    opts=parser.parse_args()
    if opts.action=="export":
        export(opts.arms)
    elif opts.action=="open":
        show(dict(zip(opts.arms,ordered(opts.arms,opening,opts.workers),strict=True)))
    else:
        if opts.action=="games":
            ordered(develop(opts.arms,opts.partners,opts.group),CHECK["run"],opts.workers)
        show(dev_report(opts.arms,opts.group))


if __name__=="__main__":
    main()
