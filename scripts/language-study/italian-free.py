"""Supplementary external Italian association check. No private survey records are written."""
import csv
import hashlib
import io
import json
from math import comb
from pathlib import Path
import runpy
import subprocess
import unicodedata

import numpy as np

OUT = Path("docs/evaluations/language-study")
methods = runpy.run_path(str(Path(__file__).with_name("italian-results.py")))
plan = json.loads((OUT/"italian-human-plan.json").read_bytes())


def normalize(word):
    return unicodedata.normalize("NFC",word.strip().lower())


def compare(rows,cues,predictions,only_first):
    hits = {key:[] for key in ("top10","reciprocalRank","expectedFirstAmong25")}
    trials, eligible, group_count, covered, n = 0,0,0,0,0
    for cue in cues:
        item = predictions[cue]
        rank = {key:{word:i for i,word in enumerate(item[key],1)} for key in ("baseline","candidate")}
        assert rank["baseline"].keys()==rank["candidate"].keys()
        size = len(rank["baseline"])
        answers = [r[cue] for r in rows if r[cue] and (not only_first or r["first"])]
        trials += len(answers)
        keep = [w for w in answers if w in rank["baseline"]]
        eligible += len(keep)
        if not keep:
            continue
        n+=int(item["covered"])
        covered+=len(keep)*int(item["covered"])
        group_count+=1
        place = np.array([[order[w] for w in keep] for order in rank.values()],dtype=int)
        hits["top10"].append((place<=10).mean(1))
        hits["reciprocalRank"].append((1/place).mean(1))
        # Given the response is included, all 24 distractors must rank below it.
        hits["expectedFirstAmong25"].append([np.mean([comb(size-int(i),24)/comb(size-1,24)
                                                       for i in arm]) for arm in place])
    weights = methods["draws"](group_count)
    metrics={key:methods["contrast"](*np.array(scores).T,weights) for key,scores in hits.items()}
    return dict(observed=trials, eligible=eligible, cues=group_count, coveredCues=n,
                coveredResponses=covered, metrics=metrics)


def survey():
    raw=subprocess.check_output(["curl","-fsSL","--max-time","45",plan["download"]])
    assert hashlib.sha256(raw).hexdigest()==plan["sha256"]
    source=csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))
    columns=source.fieldnames
    assert columns[15]=="Association_number"
    stimuli=[c for c in columns[16:] if not c.startswith("(blank")]
    cues=[normalize(s) for s in stimuli]
    assert len(set(cues))==len(cues)==62
    rows=[]
    people=set()
    for item in source:
        people.add(item["PS_ID"])
        rows.append({"first":item["Association_number"]=="1", **{normalize(c):normalize(item[c])
                    if item[c]!="NA" else "" for c in stimuli}})
    assert len(people)==56 and len(rows)==175
    return rows,cues,len(people)


def main():
    selection=json.loads((OUT/"selection.json").read_bytes())
    rows,cues,people=survey()
    # Send the 62 stimulus words only. The ranker cannot access response counts or participants.
    output=subprocess.check_output(["node","scripts/language-study/italian-free.mjs"],
                                   input=json.dumps(cues).encode())
    predictions=json.loads(output)
    result=dict(sha256=plan["sha256"], candidate=selection["sha256"], participants=people,
                stimuli=len(cues), all=compare(rows,cues,predictions,False),
                first=compare(rows,cues,predictions,True))
    print(result)
    with (OUT/"italian-human.json").open("x") as f:
        json.dump(result,f,indent=2,allow_nan=False)
        f.write("\n")


if __name__=="__main__":
    main()
