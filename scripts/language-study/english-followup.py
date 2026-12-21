"""Replay the second triple sample against individual vector baselines. No live calls."""
import collections
import json
from pathlib import Path
import runpy

import numpy as np
from english import Study, MODELS
from english_scores import read, filehash, saved, vector_answers, average, paired

OUT = Path("docs/evaluations/language-study")
EXTRA = runpy.run_path(str(Path(__file__).with_name("english-triples.py")))


def vote(board, number, lists):
    """Three public lists, ordered by vote count, rank sum, anchor rank, then board order."""
    support, points = collections.Counter(), collections.Counter()
    for words in lists:
        assert not words or (len(set(words))==len(words)==number and set(words)<=set(board))
        support.update(words)
        points.update({word:number-i for i,word in enumerate(words)})
    anchor = {word:i for i,word in enumerate(lists[0])}
    assert len(anchor)==number
    return sorted(board,key=lambda w:(-support[w],-points[w],anchor.get(w,number)))[:number]


def sample(cases, file, stage, vectors, study, group):
    pack = read(file+"-lookup")
    bge = read(file+"-bge")
    assert bge["inputs"]==pack["inputs"]==filehash(file)
    assert pack["hash"]==read("human-scores")["pack"]
    preds = {**vectors,"bge-guarded":bge["results"][:len(cases)],"combined":pack["results"][:len(cases)],
             **{k:saved(stage,k,cases) for k in MODELS}}
    selected = [i for i,t in enumerate(cases) if group=="fresh" or
                (group=="cc" and t["slice"].startswith("cc")) or t["slice"]==group]
    anchor = "gemini2" if group=="outside" else "combined"
    if group=="outside":
        assert all(preds["combined"][i] is None for i in selected)
        del preds["combined"]
    orders = {m:[v[i] for i in selected] for m,v in preds.items()}
    for key,refs in {"vote":[anchor,"astra","sol"],"vectors":[anchor,"gemma2",
                              "bge-guarded" if anchor=="gemini2" else "gemini2"]}.items():
        orders[key] = [vote(cases[i]["remaining"],cases[i]["number"],[preds[r][i] for r in refs])
                       for i in selected]
    # Reveal targets only after the lists for this sample are complete.
    labels = [study.turns[cases[i]["index"]] for i in selected]
    for i,t in zip(selected,labels,strict=True):
        assert cases[i]["clue"]==t["clue"] and set(cases[i]["remaining"])==set(t["remaining"])
        assert cases[i]["number"]==len(t["targets"])
    results = {}
    recalls = {m:[len(set(picks)&set(t["targets"]))/len(t["targets"])
                  for t,picks in zip(labels,answers,strict=True)] for m,answers in orders.items()}
    for m,values in recalls.items():
        results[m] = dict(recall=average(values), full=average(np.array(values)==1),
            invalid=orders[m].count([]), vs={k:paired(values,recalls[k])
            for k in dict.fromkeys((anchor,"gemma2","gemini2","bge-guarded","astra","sol")) if k!=m})
    return dict(n=len(selected),anchor=anchor,models=results)


def main():
    report = dict(purpose="Descriptive comparison only. Voting is post hoc on all samples. Original dry "
                    "and live predictions fixed. Outputs use per-clue means and paired 95% intervals.",
                  controls="Scores use public inputs only. The first list breaks ties after votes and ranks. "
                    "Outside the pack, Gemini Embedding 2 replaces Combined for the anchor.",
                  inputs={s:filehash(s) for s in ["english","triples","triples-lookup","triples-bge"]},
                  groups={})
    study = Study()
    prior = json.loads((OUT/"english-human-scores.json").read_bytes())["slices"]
    follow = json.loads((OUT/"english-triples.json").read_bytes())
    for file,stage,groups in [("english","human",["cc","cc3","strategy","outside"]),
                              ("triples","triples",["fresh"])]:
        cases = read(file) if file=="english" else EXTRA["subset"]()
        vectors = vector_answers(cases)
        for group in groups:
            row = sample(cases,file,stage,vectors,study,group)
            for m,values in row["models"].items():
                if group=="fresh":
                    if m in MODELS:
                        assert values["recall"]==follow["models"][m]["recall"]
                    if m=="combined":
                        assert values["recall"]==follow["packed"]
                elif m in prior[group]["models"]:
                    assert values["recall"]==prior[group]["models"][m]["scores"]["recall"]
            report["groups"][group] = row
            print(group,row["n"],{k:round(v["recall"],3) for k,v in row["models"].items()})
    out = OUT/"english-followup.json"
    if out.exists():
        assert json.loads(out.read_bytes())==report
    else:
        with out.open("x") as f:
            json.dump(report,f,indent=2,allow_nan=False)
            f.write("\n")


if __name__=="__main__":
    main()
