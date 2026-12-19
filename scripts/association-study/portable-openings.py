"""Compulsory unfamiliar-partner screen. All resampling units are whole boards."""
import hashlib
import json
from pathlib import Path
import numpy as np
from public_board import OUT, ROOT, INDEX, average, bootstrap, digest, vectors
from pressure import associations, cohere

PROTOCOL=OUT/"portable-protocol.json"
PLAN=json.loads(PROTOCOL.read_text())
MODES=["four","groups","opinion","both"]


def observed(cosines,declared,roles):
    # The ranker only takes a matrix of public scores. The columns have
    # already been sorted by card name, so exact ties use a public attribute.
    assert np.isfinite(cosines).all()
    order=np.argsort(-cosines,axis=1,kind="stable")
    revealed=np.take_along_axis(roles,order,axis=1)
    within=np.arange(order.shape[1])[None,:]<declared[:,None]
    right=np.logical_and.accumulate(revealed=="friendly",axis=1)
    correct=(right&within).sum(1)
    wrong=revealed[np.arange(len(order)),correct]
    failed=correct<declared
    return dict(correct=correct,enemy=(wrong=="enemy")&failed,
                neutral=(wrong=="neutral")&failed,vet=(wrong=="assassin")&failed,
                success=~failed,number=declared,multi=declared>=2)


def main():
    source=ROOT/"mobile/norms/openings.json"
    cases=json.loads(source.read_text())
    assert cases["bank"]==digest(source.with_name("decision.bin"))
    assert cases["source"]==digest(Path(__file__).with_name("portable-owner.mjs"))
    assert cases["protocol"]==digest(PROTOCOL)
    rows=cases["rows"]
    ids=np.array([r["id"] for r in rows])
    assert np.array_equal(ids,np.arange(PLAN["range"][0],PLAN["range"][1]+1))
    boards=[sorted(r["words"],key=lambda w:w["word"]) for r in rows]
    assert all(len(set(c["word"] for c in board))==25 for board in boards)
    words=np.array([[INDEX[w["word"]] for w in board] for board in boards])
    roles=np.array([[w["team"] for w in board] for board in boards])
    assert np.all((roles=="friendly").sum(1)==9)
    prior=json.loads((OUT/"pressure.json").read_text())
    panel={}
    totals={}
    decisions={}
    all_rows=np.ones(len(ids),bool)
    for name in PLAN["evaluators"]:
        v=cohere() if name.startswith("cohere") else vectors(name)
        assert hashlib.sha256(v).hexdigest()==prior["panel"][name]["hash"]
        rates={}
        for policy in MODES:
            cues=np.array([INDEX[r["options"][policy]["clue"]] for r in rows])
            n=np.array([r["options"][policy]["number"] for r in rows])
            assert (cues<30000).all() and (n>=1).all() and (n<=4).all()
            scores=associations(v,cues,words)
            rates[policy]=observed(scores,n,roles)
            decisions[policy]=sum(r["options"]["four"]!=r["options"][policy] for r in rows)
            for k,values in rates[policy].items():
                totals.setdefault(policy,{}).setdefault(k,[]).append(values.astype(float))
        panel[name]={p:average(rates[p],all_rows) for p in MODES}
    pooled={p:{k:np.mean(values,axis=0) for k,values in totals[p].items()} for p in MODES}
    report={}
    for policy in MODES:
        estimates=average(pooled[policy],all_rows)
        row=report[policy]=dict(means=estimates,changed=decisions[policy],
            counts={k:int(np.sum(totals[policy][k])) for k in ("vet","neutral","enemy","correct")})
        if policy=="four":
            continue
        row["paired"]={k:bootstrap(pooled[policy][k]-pooled["four"][k],ids,draws=10000)
                       for k in ("correct","vet","neutral","enemy","success")}
        primary=row["paired"]["correct"]
        row["gates"]=dict(minimumEffect=primary["delta"]>=.04,positiveBound=primary["interval"][0]>0,
            allPositive=all(r[policy]["correct"]>r["four"]["correct"] for r in panel.values()),
            **{k:row["counts"][k]<=report["four"]["counts"][k] for k in ("vet","enemy","neutral")})
        row["advance"]=all(row["gates"].values())
    output={k:cases[k] for k in ("selector","bank","protocol")}
    output.update(boards=len(boards),inputs=digest(source),panel=panel,results=report,
        order="Uppercase card embeddings, lexical ties. Guess the declared count or stop on a miss.",
        scope="Opening screen only. The three evaluators are absent from scoring but informed past studies. Equal weight per evaluator within board, then resample whole boards 10,000 times.",
        scripts={k:digest(Path(__file__).with_name(k)) for k in [
            "portable-openings.py","portable-owner.mjs","pressure.py","opening-owners.mjs","listener-search.mjs"]})
    (OUT/"portable-openings.json").write_text(json.dumps(output,indent=2,allow_nan=False)+"\n")
    for policy,row in report.items():
        print(policy,row["changed"],row["means"]["correct"],row["counts"],row.get("advance"))


if __name__=="__main__":
    main()
