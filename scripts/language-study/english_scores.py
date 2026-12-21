"""Score decisions only after all public-board responses have been frozen."""
import argparse
import collections
import itertools
import json
import os
import sys
import time
from pathlib import Path

import numpy as np

from english import DIR, MODELS, INDEX, TERMS, SEED, Study, projection, digest, encode, vectors, write_json
from public_board import observed, score, rank

def read(name):
    return json.loads((DIR / (name + ".json")).read_text())


def filehash(name):
    return digest((DIR / (name + ".json")).read_bytes())


def paired(scores, reference):
    # Unique opening/board per case. Paired, stratified by the reported source slice on input.
    delta = np.asarray(scores, dtype=float) - np.asarray(reference, dtype=float)
    delta = delta[np.isfinite(delta)]
    if not len(delta):
        return None
    rng = np.random.default_rng(SEED)
    values = np.concatenate([delta[rng.integers(len(delta), size=(1000, len(delta)))].mean(1)
                             for _ in range(10)])
    return np.round([delta.mean(), *np.quantile(values,[.025,.975])], 6).tolist()


def average(values):
    seq = np.asarray(values, dtype="f8")
    return round(float(np.nanmean(seq)),6) if np.isfinite(seq).any() else None


def saved(stage, name, cases):
    result = read(stage+"-"+name)
    assert result["inputs"] == digest(encode(cases).encode()) and len(result["results"]) == len(cases)
    return result["results"]


def vector_answers(cases):
    p = observed([(t["clue"],t["remaining"]) for t in cases])
    answers = {}
    for model in ["bge-small", "gemma2", "gemini2"]:
        ordered = rank(score(p, vectors(model)), p.mask)
        answers[model] = [[TERMS[p.cards[i,j]] for j in row[:t["number"]]]
                          for i,(row,t) in enumerate(zip(ordered,cases))]
    return answers


def embedding_controls(cases):
    answers = vector_answers(cases)
    packed = read("english-lookup")
    assert packed["inputs"] == filehash("english")
    guarded = read("english-bge")
    assert guarded["inputs"] == filehash("english")
    answers["bge-guarded"] = guarded["results"]
    for key in ["qwen", "qwenLM"]:
        extra = read("english-"+key)
        assert extra["inputs"] == filehash("english")
        answers[key] = extra["results"]
    assert all((a is None) == (t["slice"] == "outside") for a,t in zip(packed["results"], cases))
    # Do not silently substitute the fallback in the primary, matched comparison.
    answers["combined"] = packed["results"]
    return answers


def human():
    cases = read("english")
    controls = embedding_controls(cases)
    predictions = {**controls, **{m:saved("human", m, cases) for m in MODELS}}
    s = Study()
    assert len({c["family"] for c in cases}) == len({c["group"] for c in cases}) == len(cases)
    labels = [s.turns[t["index"]] for t in cases]
    assert all(a["clue"] == b["clue"] and set(a["remaining"]) == set(b["remaining"])
               and a["number"] == len(b["targets"]) for a,b in zip(cases, labels))

    def measures(t, row, guess):
        if guess is None:
            return {}
        targets = set(row["targets"])
        n = len(targets)
        assert not guess or (len(set(guess)) == len(guess) == n and set(guess) <= set(t["remaining"]))
        match = len(set(guess) & targets) / n
        actual = row.get("guessSets", [row.get("guesses", [])])
        recorded = [[w for w in words if w in t["remaining"]] for words in actual]
        first_agree = [bool(guess and guess[0] == words[0]) for words in recorded if words]
        return dict(recall=match, exact=match == 1, firstHit=bool(guess and guess[0] in targets),
                    firstAgreement=average(first_agree), invalid=not guess,
                    earlyHazard=bool(guess and guess[0] in row["avoid"]) if t["slice"] != "strategy" else None)

    slices = dict(cc=["cc1","cc2","cc3"], strategy=["strategy"], outside=["outside"],
                  cc1=["cc1"], cc2=["cc2"], cc3=["cc3"])
    out = dict(cases=len(cases), inputs=filehash("english"), pack=read("english-lookup")["hash"], slices={})
    for key, selected in slices.items():
        ix = [i for i,t in enumerate(cases) if t["slice"] in selected]
        metrics = {}
        for m,answers in predictions.items():
            items = [measures(cases[i],labels[i],answers[i]) for i in ix]
            if not any(items):
                continue
            assert all(items)
            metrics[m] = {k:[item[k] for item in items] for k in items[0]}
        info = dict(turns=len(ix), targets=sum(cases[i]["number"] for i in ix),
                    recordedRecall=average([s.actual[cases[i]["index"]] for i in ix]),
                    recordedFirst=average([s.actual_first[cases[i]["index"]] for i in ix]),
                    models={})
        for m,results in metrics.items():
            info["models"][m] = dict(scores={k:average(v) for k,v in results.items()},
                bad=sum(results["invalid"]), vs={ref:paired(results["recall"],metrics[ref]["recall"])
                                                 for ref in metrics if ref != m})
        print(key, len(ix), "recorded", info["recordedRecall"],
              " ".join(f"{m}={x['scores']['recall']:.4f}" for m,x in info["models"].items()))
        out["slices"][key] = info
    write_json(DIR / "human-scores.json", out)


def stability():
    cases = read("english")
    study = Study()
    report = {}
    for model in MODELS:
        originals = saved("human", model, cases)
        report[model] = {}
        for stage in ("repeat", "alternate", "single"):
            size = len(read(stage+"-"+model)["results"])
            inputs = cases[:size]
            if stage == "alternate":
                inputs = [{**t, "remaining": list(reversed(t["remaining"]))} for t in inputs]
            answers = saved(stage, model, inputs)
            prev = originals[:size]
            labels = [set(study.turns[t["index"]]["targets"]) for t in inputs]
            recall = lambda x:[len(set(picks)&targets)/len(targets) for picks, targets in zip(x, labels)]
            report[model][stage] = dict(turns=size, agreement=average([set(a)==set(b) for a,b in zip(prev,answers)]),
                ordered=average([a==b for a,b in zip(prev,answers)]),
                initial=average(recall(prev)), recall=average(recall(answers)), invalid=sum(not a for a in answers))
        print(model,[(k,r["agreement"]) for k,r in report[model].items()])
    write_json(DIR / "stability.json", report)


if __name__ == "__main__":
    for method in sys.argv[1:]:
        {"human": human, "stability": stability}[method]()
