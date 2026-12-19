"""Evaluate the extra human graph with the previously frozen pass budget."""
from importlib import import_module
import json
from pathlib import Path
import numpy as np
from decision_policy import decide, encode, prepare, verify
from generalization import opening_groups
from mobile_associations import DEST, core_ids
from portable_score import OUTPUT
from public_board import OUT, TERMS, Study, average, bootstrap, digest

evaluation=import_module("evaluate-decisions")


def physical(s,folder,eligible):
    bank=np.fromfile(folder/"decision.bin",dtype=np.uint8).reshape(30000,400)
    idx=json.loads((folder/"lookup.json").read_text())
    core=core_ids()
    assert idx["cards"]==[TERMS[i] for i in core] and idx["clues"]==TERMS[:30000]
    columns=np.full(len(TERMS),-1,dtype=int)
    columns[core]=np.arange(len(core))
    p=s.public
    assert (columns[p.cards[eligible][p.mask[eligible]]]>=0).all()
    codes=np.zeros(p.mask.shape,dtype=np.uint8)
    codes[eligible]=bank[p.clues[eligible,None],columns[p.cards[eligible]]]
    return codes


def audit(s,eligible,codes,cut):
    p=s.public
    metadata=OUTPUT/"decision.json"
    metadata.write_text(json.dumps(dict(version=1,hash=digest(OUTPUT/"decision.bin"),
        lookup=digest(OUTPUT/"lookup.json"),model="mobileNorms",thresholds=cut))+"\n")
    order,confidence=prepare(codes,p.mask,s.n)
    attempts=decide(confidence,s.n,cut)
    predictions=[dict(clue=TERMS[p.clues[i]],words=[TERMS[j] for j in p.cards[i,p.mask[i]]],
                 number=int(s.n[i]),attempts=int(attempts[i]),ranking=order[i,:s.n[i]].tolist(),
                 confidence=confidence[i,:s.n[i]].tolist()) for i in np.flatnonzero(eligible)]
    file=OUTPUT/"decision-replay.json"
    file.write_text(json.dumps(predictions,separators=(",",":")))
    return dict(bytes=(OUTPUT/"decision.bin").stat().st_size,bank=digest(OUTPUT/"decision.bin"),
                thresholds=digest(metadata),publicReplay=digest(file))


def main():
    verify()
    s=Study()
    p=s.public
    cc=s.splits["allCC"]
    board,_,_=opening_groups(s)
    cached=cc & (p.clues<30000)
    held=s.splits["confirmation"]
    scores=json.loads((OUTPUT/"scores.json").read_text())
    source=json.loads((DEST/"decisions.json").read_text())
    previous=json.loads((OUT/"decisions.json").read_text())
    assert digest(OUTPUT/"scores.npz")==scores["predictionHash"]
    assert digest(DEST/"decisions.npz")==source["predictionHash"]
    assert digest(OUT/"portable-protocol.json")==scores["protocol"]
    assert digest(OUT/"extra-associations.json")==scores["inputs"]
    for folder,spec in ((DEST,previous["files"]),(OUTPUT,scores)):
        assert digest(folder/"decision.bin")==spec["bank"]
    assert all(v==digest(Path(__file__).with_name(k)) for k,v in scores["scripts"].items())
    with np.load(DEST/"decisions.npz") as old, np.load(OUTPUT/"scores.npz") as new:
        base,lengths,fold=old["base"],old["lengths"],old["fold"]
        assert np.array_equal(fold,new["fold"])
        data={"old":(old["outer"],old["inner"],np.load(DEST/"mobile-original.npy")),
              "new":(new["outer"],new["inner"],new["one"])}
    result=dict(protocol=scores["protocol"],preparation=scores,reference=digest(OUT/"decisions.json"),
                scripts={**scores["scripts"],**{k:digest(Path(__file__).with_name(k)) for k in
                    ["evaluate-decisions.py","evaluate-portable.py","generalization.py"]}},
                scope="Sensitivity to extra R123 terms. Public decisions, matched intended activity. Same 606 Gemini fallback turns. Family and board intervals exclude participant variation.")
    for sample,where in [("crossed",cc),("binary",held)]:
        played={}
        for name,folder in (("old",DEST),("new",OUTPUT)):
            outer,inner,one=data[name]
            crossed=sample=="crossed"
            z=outer if crossed else one
            codes=encode(z) if crossed else physical(s,folder,cached)
            def partitions():
                if crossed:
                    for k in range(25):
                        test=(fold==k)&cached
                        train=cached & (fold//5!=k//5)&(fold%5!=k%5)
                        assert not set(board[test])&set(board[train])
                        yield train,test,prepare(encode(inner[k,train]),p.mask[train],s.n[train])[1]
                else:
                    train=cached & s.splits["development"]
                    yield train,cached&held,prepare(codes[train],p.mask[train],s.n[train])[1]
            summary,order,picks=evaluation.run(s,base,lengths,codes,z,cached,partitions(),board,where)
            # run() returns the table order for the reader audit. Reapply the
            # server order for uncached rows when reconstructing paired effects.
            served=np.where(cached[:,None],order,base)
            played[name]=evaluation.play(s,where,served,picks)
            assert average(played[name],where)==summary["methods"]["matched"]["means"]
            if name=="old":
                assert summary==previous[sample]
            else:
                result[sample]=summary
                # Rank to the target count before applying the stop rule.
                # Both methods use the actual v1 order for every missing row.
                def target_recall(ranked):
                    mask=np.arange(ranked.shape[1])[None,:]<s.n[:,None]
                    return (np.take_along_axis(s.targets,ranked,axis=1)&mask).sum(1)/s.n
                current=target_recall(base)
                combined=target_recall(served)
                assert np.array_equal(current[where&~cached],combined[where&~cached])
                summary["servingRecall"]=dict(
                    current=round(float(current[where].mean()),6),
                    combined=round(float(combined[where].mean()),6),
                    misses=int((where&~cached).sum()),
                    onMiss=round(float(current[where&~cached].mean()),6),
                    byFamily=bootstrap((combined-current)[where],s.families[where]),
                    byOpening=bootstrap((combined-current)[where],board[where]))
                if sample=="binary":
                    result["files"]=audit(s,cached,codes,summary["thresholds"][0]["matched"])
        additional={}
        for field in ("goals","intended","neutral","black","noPick"):
            diff=(played["new"][field]-played["old"][field])[where]
            additional[field]=dict(family=bootstrap(diff,s.families[where]),board=bootstrap(diff,board[where]))
        result[sample]["newVsOld"]=additional
        print(sample,result[sample]["gates"],result[sample]["methods"]["matched"]["means"],flush=True)
    file=OUT/"portable-decisions.json"
    file.write_text(json.dumps(result,indent=2,allow_nan=False)+"\n")


if __name__=="__main__":
    main()
