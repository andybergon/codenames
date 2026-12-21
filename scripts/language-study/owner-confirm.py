"""Freeze a distinct Owner and validate it against known and unseen listeners."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import runpy

import numpy as np
from italian_evidence import ROOT, sha

HERE=Path(__file__).parent
STUDY=runpy.run_path(str(HERE/"owner-study.py"))
OUT,CHECK,RESULT=[STUDY[k] for k in ("OUT","CHECK","RESULT")]
PLAN=STUDY["PLAN"]["confirmation"]
SAVED=STUDY["saved"]
LOAD=RESULT["read"]
SELECTION=OUT/"owner-selection.json"
NEW=PLAN["newListeners"]
CONTROLS=PLAN["replication"]
assert PLAN["bootstrap"]==dict(draws=RESULT["DRAW_COUNT"],seed=RESULT["SEED"])


def jobs(candidate):
    for k, bounds, keys in [(10000,"games",NEW+CONTROLS),(10000,"otherGames",PLAN["otherListeners"]),
                             (3000,"smallGames",PLAN["smallListeners"])]:
        for key in keys:
            yield from STUDY["games"](candidate,candidate,key,PLAN[bounds],k)
    if candidate!="e5":
        for key in PLAN["duelListeners"]:
            for a,b in [(candidate,"e5"),("e5",candidate)]:
                yield from STUDY["games"](a,b,key,PLAN["duel"])


def provenance():
    # Keep test inputs and executable code fixed between selection and scoring.
    files=["src/model.js","src/italian-associations.js","src/play/bots.js",
           "src/play/concept-ranking.js","src/play/settings.js","src/play/game-state.js",
           *[str(HERE/k) for k in ["italian-check.py","italian-games.mjs","italian-results.py",
                    "italian-runtime.mjs","owner-study.py","owner-confirm.py","owner-tables.py"]],
           *[str(OUT/k) for k in ["selection.json","italian-confirmation.json","owner-protocol.json",
                                   "owner-development.json"]]]
    matrices=["matrix-"+k+".bin" for k in ["e5","bge3","itbert","use","labse","qwen"]]
    return dict(sources={name:sha(Path(name).read_bytes()) for name in files},
                matrices={k:sha((ROOT/k).read_bytes()) for k in matrices})


def same_guesser(arm):
    first=LOAD(OUT/"selection.json")
    original=(ROOT/(first["name"]+".json")).read_bytes()
    assert sha(original)==first["sha256"]
    data=LOAD(ROOT/(arm+".json"))
    config=data.pop("owner")
    assert data==json.loads(original)
    return {k:v for k,v in config.items() if k!="data"}


def freeze(arm, reason):
    assert not SELECTION.exists() and reason and arm!="e5"
    STUDY["validate"](arm)
    owner=same_guesser(arm)
    data=(ROOT/(arm+".json")).read_bytes()
    assert not any(CHECK["file"](t).exists() for t in jobs(arm))
    arm_dev=LOAD(OUT/"owner-development.json")["finalists"][arm]
    assert set(arm_dev)==set(STUDY["PARTNERS"])
    report=dict(name=arm,owner=owner,sha256=sha(data),bytes=len(data),reason=reason,
                guesser=LOAD(OUT/"selection.json")["sha256"],
                frozenAt=datetime.now(timezone.utc).isoformat(),**provenance())
    with SELECTION.open("x") as f:
        json.dump(report,f,indent=2)
        f.write("\n")
    print("Selected",arm,"bytes",len(data),"settings",owner)


def locked():
    lock=LOAD(SELECTION)
    for k,v in provenance().items():
        assert lock[k]==v,k
    arm=lock["name"]
    assert sha((ROOT/(arm+".json")).read_bytes())==lock["sha256"]
    assert lock["owner"]==same_guesser(arm)
    return arm


def manifest(arm):
    return ROOT/("owner-confirmation-"+arm+".json")


def run(arm,workers):
    metadata=STUDY["ordered"](jobs(arm),CHECK["run"],workers)
    SAVED(manifest(arm),metadata)


def verified(arm):
    groups={}
    for task,record in zip(jobs(arm),LOAD(manifest(arm)),strict=True):
        assert task==tuple(record["job"])
        f=CHECK["file"](task)
        assert f.is_file() and sha(f.read_bytes())==record["sha256"]
        rows=LOAD(f)
        a,b,listener,first,count,depth=task
        assert [x["board"] for x in rows]==list(range(first,first+count))
        assert all(x["vet"]==int(x["reason"]=="assassin") for x in rows)
        key=f"{listener}-{depth}" if a==b else f"duel-{listener}-"+("blue" if a==arm else "red")
        groups.setdefault(key,[]).extend(rows)
    return groups


def across(pairs):
    # The estimand is the mean of listener-specific rates. Resample the same
    # board numbers for every listener and both arms, including the denominators.
    order=[r["board"] for r in pairs[0][0]]
    assert all([r["board"] for r in side]==order for pair in pairs for side in pair)
    weights=RESULT["draws"](len(order))
    def values(rows,metric):
        n=np.array([r[metric] for r in rows])
        d=np.array([r["turns"] if metric in {"correct","multi","wrong","neutral"} else 1 for r in rows])
        return n.sum()/d.sum(),(weights@n)/(weights@d)
    metrics={}
    for k in RESULT["COUNTS"]:
        d0,d1=[],[]
        for a,b in pairs:
            d0.append(values(a,k))
            d1.append(values(b,k))
        old,new=[float(np.mean([x[0] for x in results])) for results in (d0,d1)]
        distribution=np.mean([y[1]-x[1] for x,y in zip(d0,d1)],axis=0)
        metrics[k]=dict(baseline=round(old,6),candidate=round(new,6),
                        delta=round(new-old,6),interval95=RESULT["bounds"](distribution))
    return dict(boards=len(order),partners=len(pairs),metrics=metrics)


def summarize():
    arm=locked()
    original,new=verified("e5"),verified(arm)
    duels={k:RESULT["duel"](new.pop("duel-"+k+"-blue"),new.pop("duel-"+k+"-red"))
           for k in PLAN["duelListeners"]}
    assert original.keys()==new.keys()
    games={k:RESULT["paired_games"](original[k],new[k]) for k in original}
    average={str(k):across([(original[f"{m}-{k}"],new[f"{m}-{k}"]) for m in NEW]) for k in (3000,10000)}
    main=average["10000"]["metrics"]
    repeat=games["bge3-10000"]["metrics"]
    gates=dict(primary=main["correct"]["interval95"][0]>0,vet=main["vet"]["delta"]<0,
               bge3=repeat["correct"]["interval95"][0]>0,bge3Vet=repeat["vet"]["delta"]<0,
               self=games["same-10000"]["metrics"]["correct"]["delta"]>=-.02,guesser=bool(same_guesser(arm)))
    result=dict(candidate=arm,selection=sha(SELECTION.read_bytes()),bootstrap=PLAN["bootstrap"],
                manifestHashes={k:sha(manifest(k).read_bytes()) for k in ["e5",arm]},paired=games,
                primaryListeners=NEW,mean=average,duel=duels,gates=gates,accepted=all(gates.values()))
    SAVED(OUT/"owner-confirmation.json",result)
    for k,v in {"mean":average["10000"],**games}.items():
        print(k,v["metrics"]["correct"],v["metrics"]["vet"]["delta"])
    print("Duels",{k:d["winRate"] for k,d in duels.items()})
    print("Acceptance",gates)


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("step",choices=["baseline","freeze","confirm","score"])
    p.add_argument("--arm")
    p.add_argument("--reason")
    p.add_argument("--workers",type=int,default=5)
    opts=p.parse_args()
    if opts.step=="freeze":
        freeze(opts.arm,opts.reason)
    elif opts.step=="score":
        summarize()
    else:
        run("e5" if opts.step=="baseline" else locked(),opts.workers)
