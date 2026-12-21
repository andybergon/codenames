"""Fresh Strategy triples, sized solely by the quota remaining after the Italian panel."""
import argparse
import json
import random
import re
from pathlib import Path

import numpy as np
from english import Study, DIR, MODELS, INDEX, RULE, digest, family, run_cases, write_json
from english_scores import read, filehash, saved, paired, average

REPORT = Path("docs/evaluations/language-study")
SEED = 224733
MAX_CASES = 64


def prepare():
    study = Study()
    prior = read("english")
    families = {t["family"] for t in prior}
    used = {tuple(sorted(t["remaining"])) for t in prior}
    eligible = np.flatnonzero(study.splits["strategy"])
    selected = []
    for i in sorted(eligible,key=lambda j:digest(f"{SEED}-{j}".encode())):
        row = study.turns[i]
        cue = row["clue"]
        if len(row["targets"]) != 3 or study.n[i]!=3 or not re.fullmatch(r"[a-z]+",cue) or INDEX[cue]>=30000:
            continue
        remaining = sorted(row["remaining"])
        fam = family(cue)
        if fam in families or tuple(remaining) in used:
            continue
        used.add(tuple(remaining))
        families.add(fam)
        random.Random(SEED+int(i)).shuffle(remaining)
        selected.append(dict(clue=cue, number=3, index=int(i), remaining=remaining, family=fam))
        if len(selected)==MAX_CASES:
            break
    assert len(selected)==MAX_CASES
    write_json(DIR/"triples.json",selected)
    plan=dict(date="2026-12-21", cases=filehash("triples"), seed=SEED, maxCases=MAX_CASES,
              prior=filehash("english"), site="Strategy and Structure", level="secondary",
              rule="Take the first min(64, 8 × (30 − ceil(Italian questions / 8))) rows. One call per eight rows.",
              outcome="Astra minus Combined + SWOW target recall. Sol and Terra are descriptive. No repeats or retries.",
              restrictions="Three targets per clue, packed vocabulary, distinct clue families and public boards from the 272 earlier human clues. No pooled estimate with Cultural Codes.")
    with (REPORT/"english-triples-plan.json").open("x") as f:
        json.dump(plan,f,indent=2,ensure_ascii=False)
        f.write("\n")
    print("Fixed order",len(selected),plan["cases"])


def subset():
    panel = json.loads((DIR.parent/"it"/"panel.json").read_bytes())
    count = (len(panel)+7)//8
    n = min(MAX_CASES, 8*(RULE["maxRequestsPerModel"]-150-count))
    assert n>=24 and n%8==0
    assert filehash("triples") == json.loads((REPORT/"english-triples-plan.json").read_bytes())["cases"]
    return read("triples")[:n]


def score():
    data = subset()
    study = Study()
    lookup = read("triples-lookup")
    assert lookup["inputs"] == filehash("triples")
    assert lookup["hash"] == read("human-scores")["pack"]
    def hits(predictions):
        out = []
        for t,answer in zip(data,predictions,strict=True):
            labels = study.turns[t["index"]]
            assert t["clue"] == labels["clue"] and set(t["remaining"]) == set(labels["remaining"])
            assert answer is not None
            out.append(len(set(answer) & set(labels["targets"]))/3)
        return out
    baseline = hits(lookup["results"][:len(data)])
    output = dict(n=len(data), packed=average(baseline), models={})
    for model in MODELS:
        answers = saved("triples",model,data)
        correct = hits(answers)
        output["models"][model] = dict(recall=average(correct), difference=paired(correct,baseline),
                                       invalid=answers.count([]))
    print(output)
    (REPORT/"english-triples.json").write_text(json.dumps(output,indent=2)+"\n")


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("stage",choices=["prepare","run","score"])
    p.add_argument("--model",choices=MODELS)
    p.add_argument("--live",action="store_true")
    args=p.parse_args()
    if args.stage=="prepare":
        prepare()
    elif args.stage=="score":
        score()
    else:
        response=run_cases(args.model,"guess",subset(),args.live)
        write_json(DIR/("triples-"+args.model+".json"),response)
