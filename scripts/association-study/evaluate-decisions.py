"""Compare planned guesses, then reveal outcomes. English research only."""
from pathlib import Path
import json
import numpy as np
from decision_policy import calibrate, decide, encode, prepare, verify
from generalization import opening_groups
from mobile_associations import DEST, core_ids
from public_board import OUT, TERMS, Study, average, bootstrap, digest, rank

BUDGETS={"matched":1.,"cautious":.9,"ambitious":1.15}


def play(s,rows,order,planned):
    # This is the first point in this comparison where the replay uses the key.
    # An untargeted goal counts as friendly and play continues.
    assert (planned[rows]<=s.n[rows]).all()
    active=np.arange(order.shape[1])[None,:]<planned[:,None]
    neutral=np.zeros_like(s.targets)
    for i in np.flatnonzero(rows):
        visible=sorted(s.turns[i]["remaining"])
        neutral[i,:len(visible)]=np.isin(visible,s.turns[i]["neutral"])
    neutral=np.take_along_axis(neutral,order,axis=1)
    black=np.take_along_axis(s.avoid,order,axis=1)
    intended=np.take_along_axis(s.targets,order,axis=1)
    hazard=black|neutral
    alive=np.cumsum(hazard,axis=1)-hazard==0
    picks=alive&active
    return dict(goals=(picks&~hazard).sum(1),intended=(picks&intended).sum(1),
                black=(picks&black).sum(1),neutral=(picks&neutral).sum(1),
                noPick=(planned==0).astype(int),planned=planned,attempts=picks.sum(1),
                multiHit=((picks&~hazard).sum(1)>1).astype(int))


def report(s,where,groups,outcomes):
    reference=outcomes["v1"]
    entries={}
    for k,data in outcomes.items():
        stats=average(data,where)
        mult=where&(s.n>1)
        result=dict(means=stats,multiple=average(data,mult),paired={})
        if k!="v1":
            for metric in ("goals","intended","neutral","black","noPick"):
                delta=(data[metric]-reference[metric])[where]
                result["paired"][metric]={"family":bootstrap(delta,s.families[where]),
                                          "board":bootstrap(delta,groups[where])}
        entries[k]=result
    pairs=entries["matched"]["paired"]
    gates=dict(positiveGoals=all(v["interval"][0]>0 for v in pairs["goals"].values()),
               noMoreBlack=bool(pairs["black"]["family"]["delta"]<=0),
               noMoreNeutral=bool(pairs["neutral"]["family"]["delta"]<=0),
               immediatePass=bool(pairs["noPick"]["family"]["delta"]<=.01))
    return dict(turns=int(where.sum()),multi=int((where&(s.n>1)).sum()),
                methods=entries,gates=gates,passed=all(gates.values()))


def run(s,base,lengths,codes,raw,cached,partitions,board,where):
    p=s.public
    order,confidence=prepare(codes,p.mask,s.n)
    decisions={k:np.zeros(len(s.n),int) for k in BUDGETS}
    thresholds=[]
    count=np.zeros_like(s.n)
    for train,test,inner in partitions:
        assert not (train & test).any()
        assert not set(s.families[test]).intersection(s.families[train])
        assert not set(s.boards[test]).intersection(s.boards[train])
        chosen={}
        for name,factor in BUDGETS.items():
            cut=calibrate(inner,s.n[train],lengths[train],factor)
            decisions[name][test]=decide(confidence[test],s.n[test],cut)
            chosen[name]=cut
        thresholds.append(chosen)
        count[test]+=1
    assert np.array_equal(count,(cached & where).astype(int))
    rank_only=rank(raw,p.mask)
    use=cached & where
    raw_order=np.where(use[:,None],rank_only,base)
    served_order=np.where(use[:,None],order,base)
    decisions.update(sameAttempts=lengths,allDeclared=s.n)
    planned={k:np.where(use,v,lengths) for k,v in decisions.items()}
    for key,v in planned.items():
        assert np.array_equal(v[where&~use],lengths[where&~use])
    # Predictions are frozen. Only the evaluator below sees non-target roles.
    outcomes={"v1":play(s,where,base,lengths),"floatSameAttempts":play(s,where,raw_order,lengths)}
    outcomes.update({k:play(s,where,served_order,v) for k,v in planned.items()})
    result=report(s,where,board,outcomes)
    result["covered"]=int(use.sum())
    oracle=lambda scores: s.measures(scores)["recall"]
    new=oracle(codes.astype(float))
    full=oracle(raw)
    result["onHits"]=dict(turns=int(use.sum()),byteRecall=round(float(new[use].mean()),6),
        floatRecall=round(float(full[use].mean()),6),
        byteMinusFloat=bootstrap((new-full)[use],s.families[use]))
    result["thresholds"]=thresholds
    result["matchedVsSameAttempts"]=dict()
    for metric in ("goals","neutral","black","noPick"):
        v=outcomes["matched"][metric]-outcomes["sameAttempts"][metric]
        result["matchedVsSameAttempts"][metric]=bootstrap(v[where],s.families[where])
    return result,order,planned["matched"]


def main():
    verify()
    s=Study()
    p=s.public
    cc=s.splits["allCC"]
    board,_,_=opening_groups(s)
    meta=json.loads((DEST/"decisions.json").read_text())
    path=DEST/"decisions.npz"
    assert digest(path)==meta["predictionHash"] and digest(OUT/"decision-protocol.json")==meta["spec"]
    assert meta["inputs"]==digest(OUT/"mobile-signals.json")
    assert all(v==digest(Path(__file__).with_name(k)) for k,v in meta["scripts"].items())
    with np.load(path) as a:
        base,lengths,outer,inner,fold=(a[k] for k in ["base","lengths","outer","inner","fold"])
    cached=(p.clues<30000)&cc
    def nested():
        for k in range(25):
            test=(fold==k)&cached
            train=cached & (fold//5!=k//5)&(fold%5!=k%5)
            assert not set(board[test]) & set(board[train])
            prob=prepare(encode(inner[k,train]),p.mask[train],s.n[train])[1]
            yield train,test,prob
    crossed,_,_=run(s,base,lengths,encode(outer),outer,cached,nested(),board,cc)
    # Separately audit the original, smaller one-fit binary. The development
    # partition supplies only the score thresholds for this single fit.
    bank_path=DEST/"decision.bin"
    bank=np.fromfile(bank_path,dtype=np.uint8).reshape(30000,400)
    idx=json.loads((DEST/"lookup.json").read_text())
    core=core_ids()
    assert idx["cards"]==[TERMS[i] for i in core] and idx["clues"]==TERMS[:30000]
    columns=np.full(len(TERMS),-1,dtype=int)
    columns[core]=np.arange(len(core))
    assert np.isin(p.cards[cc][p.mask[cc]],core).all()
    observed=np.zeros(p.mask.shape,dtype=np.uint8)
    observed[cached]=bank[p.clues[cached,None],columns[p.cards[cached]]]
    original=np.load(DEST/"mobile-original.npy")
    grid=encode(original)
    diff=(observed!=grid)&p.mask&cached[:,None]
    assert np.max(np.abs(observed.astype(int)-grid)[diff],initial=0)<=1
    train=s.splits["development"]&cached
    held=s.splits["confirmation"]
    prob=prepare(observed[train],p.mask[train],s.n[train])[1]
    fixed,order,picks=run(s,base,lengths,observed,original,cached,
                            [(train,held&cached,prob)],board,held)
    prior=json.loads((OUT/"compact-node.json").read_text())["results"]["confirmation"]["v1"]
    assert all(fixed["methods"]["v1"]["means"][k]==v for k,v in prior.items())
    # Public replay cases are private files. Targets are output predictions only.
    cut=fixed["thresholds"][0]["matched"]
    thresholds=DEST/"decision.json"
    thresholds.write_text(json.dumps(dict(version=1,hash=digest(bank_path),lookup=digest(DEST/"lookup.json"),
                                         model="mobile",thresholds=cut))+"\n")
    all_order,prob=prepare(observed,p.mask,s.n)
    assert np.array_equal(order,all_order)
    all_lengths=decide(prob,s.n,cut)
    assert np.array_equal(picks[cached&held],all_lengths[cached&held])
    audits=[dict(clue=TERMS[p.clues[i]],words=[TERMS[j] for j in p.cards[i,p.mask[i]]],
                 number=int(s.n[i]),attempts=int(all_lengths[i]),
                 ranking=all_order[i,:s.n[i]].tolist(),
                 confidence=prob[i,:s.n[i]].tolist()) for i in np.flatnonzero(cached)]
    (DEST/"decision-replay.json").write_text(json.dumps(audits,separators=(",",":")))
    report_data=dict(protocol=digest(OUT/"decision-protocol.json"),baseline=digest(OUT/"compact-node.json"),
        scripts={k:digest(Path(__file__).with_name(k)) for k in [
        *meta["scripts"],"decision_policy.py","evaluate-decisions.py","mobile-pack.py"]},
        files=dict(bytes=bank_path.stat().st_size,bank=digest(bank_path),thresholds=digest(thresholds),
                   publicReplay=digest(DEST/"decision-replay.json")),cellRoundingChanges=int(diff.sum()),
        inputs=meta["inputs"],outerFits=25,innerFits=100,crossed=crossed,binary=fixed,
        scope="7,703 turns on the crossed fits, 1,414 turns with the separate physical table. The table uses an older split, which allows the same opening boards when the remaining sets differ. No new games. Immediate passes and correct guesses use the old dynamic thresholds for uncached turns. No score pressure or bonus guesses.")
    (OUT/"decisions.json").write_text(json.dumps(report_data,indent=2,allow_nan=False)+"\n")
    for title,result in [("crossed",crossed),("binary",fixed)]:
        print(title,result["gates"])
        for name,method in result["methods"].items():
            print(name,method["means"])


if __name__=="__main__":
    main()
