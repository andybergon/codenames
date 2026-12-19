"""An external association test of the BGE specialist and the transferable policy.

This is a fixed additional diagnostic on existing openings, never a selector.
The listener uses no vectors or scores from the Owners. Human guesses are only
available for *different*, recorded clues. No human impact is inferred here.
"""
import json
from pathlib import Path
import numpy as np
from association_graph import pair_features
from interpretation import combine, fit
from mobile_associations import DIRECT, OVERLAP, PRESETS, LEXICAL, Associations, features_for
from pressure import evaluate
from public_board import Study, ROOT, OUT, TERMS, family, average, bootstrap, digest, observed
from public_features import public_pairs, expand_features

MODELS = ["bge-small","plan-greedy","plan-wide","four"]
SIGNALS = [*LEXICAL,*DIRECT,*OVERLAP]


def listen(public,params):
    cues,cards,_=public_pairs(public)
    f=pair_features(cues,cards)
    for k in PRESETS:
        f.update(Associations(k).values(cues,cards))
    assert set(f)==set(params)
    return combine(expand_features(public,f),params)


def main():
    path=ROOT/"public-pressure.json"
    cases=json.loads(path.read_text())
    assert [r["board"] for r in cases]==list(range(12201,12713))
    # No key or intended targets are passed to observed() or listen().
    public=[(row["options"][m]["clue"],[w["word"].lower() for w in row["words"]])
            for m in MODELS for row in cases]
    panel=observed(public)
    rev=observed([(cue,words[::-1]) for cue,words in public])
    assert np.array_equal(panel.cards,rev.cards)
    families={family(cue) for cue,_ in public}
    s=Study()
    train=s.splits["train"] & ~np.isin(s.families,list(families))
    assert not families.intersection(s.families[train])
    eval_boards={"|".join(sorted(words)) for _,words in public}
    assert not eval_boards.intersection(s.boards[train])
    feats=features_for(s.public)
    params=fit(SIGNALS,feats,s.public.mask,train,s.first*train[:,None])
    assert params==fit(SIGNALS,feats,s.public.mask,train,np.where(train[:,None],s.first,1-s.first))
    assert not any("cos" in k for k in params)
    output=listen(panel,params).reshape(len(MODELS),len(cases),-1)
    assert np.isfinite(output).all()
    # Scoring begins here. Public words have already fixed all four rankings.
    held=s.splits["confirmation"]
    scores=combine(feats,params)
    references={"firstChoiceFit":scores,**{k:feats[k+"_cos"] for k in ("bge","gemma","gemini")}}
    test={k:average(s.measures(v),held) for k,v in references.items()}
    ranked=[sorted(r["words"],key=lambda w:w["word"].lower()) for r in cases]
    assert all([TERMS[i] for i in row]==[w["word"].lower() for w in key]
               for row,key in zip(panel.cards[:len(cases)],ranked,strict=True))
    roles=np.array([[w["team"] for w in key] for key in ranked])
    def measure(m,x):
        options=[r["options"][m] for r in cases]
        n=np.array([v["number"] for v in options])
        targets=np.array([[w["layoutId"] in v["targets"] for w in key]
                          for key,v in zip(ranked,options,strict=True)])
        assert np.all(n==targets.sum(1)) and (roles[targets]=="friendly").all()
        return dict(number=n,**evaluate(x,n,roles,targets,1.))
    outcomes={m:measure(m,output[i]) for i,m in enumerate(MODELS)}
    comparisons={}
    for m in MODELS[1:]:
        def paired(k):
            delta=outcomes[m][k].astype(float)-outcomes[MODELS[0]][k].astype(float)
            return bootstrap(delta,np.arange(len(cases)),draws=10000)
        comparisons[m]={k:paired(k) for k in ("correct","vet","intended","firstFriendly","firstVet")}
    summary={m:{k:round(float(v.mean()),6) for k,v in result.items()} for m,result in outcomes.items()}
    report=dict(method="Train one public-word ranking on first human choices, excluding generated clue families and visible boards from the underlying training split. Hold out 1414 recorded turns to gauge first-choice agreement. Its only features are Qwen and word associations. Rank every card in the same 512 openings per policy and stop at first miss or declared number. No pass or game history.",
        guard="These are model predictions on synthetic openings. They do not measure people's guesses or replace full-game evidence. The same boards appear in the 30k vocabulary comparison.",
        source=digest(path),code=digest(__file__),generator=digest(Path(__file__).with_suffix(".mjs")),
        inputs=digest(OUT/"mobile-signals.json"),fields=SIGNALS,boards=len(cases),range=[12201,12712],
        trainingTurns=int(train.sum()),trainingWithPick=int(np.sum(train & (s.first.sum(1)>0))),
        validationTurns=int(held.sum()),recorded=test,openings=summary,vsCurrent=comparisons)
    (OUT/"association-openings.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")
    print("first agreement on recorded turns",{k:d["firstAgreement"] for k,d in test.items()})
    for k,v in summary.items():print(k,v["correct"],v["firstFriendly"],v["vet"],v["number"])


if __name__=="__main__":
    main()
