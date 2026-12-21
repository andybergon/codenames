"""Independent puzzle and authored-card checks. No eligibility based on a model score."""
from collections import defaultdict, Counter
import itertools
import json
from pathlib import Path
import subprocess
import unicodedata

import duckdb
import numpy as np

from geometry import CACHE, DOC, IDS, TERMS, W, sha, write
from metrics import ci, draws
from batch import HERE, load

SOURCE = "https://huggingface.co/datasets/sapienzanlp/ghigliottinai/resolve/63bc005104ce4d04753aaf6f8a38f5e2691e3ae9/data/"
EXPECTED = {"train":"08da804a3b350d39ab07e49f6a1075faa7c052e3db48a2f691d4657459ee6efa",
            "test":"236a4a888c6c166ccba26eaaa67657f0bd058ccd76025c3f11aa1c021fae68df"}


def clean(w):
    return unicodedata.normalize("NFC",w.lower().strip())


def sources():
    cases = []
    for split,pin in EXPECTED.items():
        p = CACHE / "sources" / f"ghig-{split}.parquet"
        if not p.exists():
            raw = subprocess.check_output(["curl","-fsSL","--max-time","60",
                                           SOURCE + split + "-00000-of-00001.parquet"])
            assert sha(raw) == pin
            write(p,raw)
        assert sha(p.read_bytes()) == pin
        table = duckdb.read_parquet(str(p))
        assert table.columns == ["w1","w2","w3","w4","w5","choices","label"]
        for *inputs, choices, label in table.fetchall():
            cue = clean(choices[label])
            cards = sorted({IDS[clean(w)] for w in inputs if IDS.get(clean(w),W) < W})
            if len(cards) >= 2:
                cases.append(("puzzle",cue,cards))
    doc = HERE.parent / "italian-cues.tsv"
    rows = doc.read_text().strip().splitlines()[1:]
    assert len(rows)==128
    for line in rows:
        kind,cue,targets = line.split("\t")
        cases.append(("authored",cue,[IDS[w] for w in targets.split()]))
    return cases


def predictions(cases):
    cues = sorted({q for _,q,_ in cases})
    data = json.dumps(cues).encode()
    file = CACHE/("external-raw-" + sha(data + (HERE/"typed.mjs").read_bytes())[:16] + ".json")
    if not file.exists():
        write(file,subprocess.check_output(["node", str(HERE/"typed.mjs")],input=data))
    out = dict(zip(cues,load(file),strict=True))
    assert all(len(v)==W for v in out.values())
    return out


def evaluate(cases, predictions, source, weight):
    # All legal pairs from each puzzle. Other answers from the same puzzle
    # never appear as decoys. Eight deterministic layouts per pair. For the
    # authored cases reproduce the original number and six near distractors.
    groups = {}
    txt = Path("scripts/italian/extended-words.txt").read_text().strip()
    for i,chunk in enumerate(txt.split("\n\n")):
        groups.update({IDS[w]:i for w in chunk.split() if w in IDS})
    assert len({groups[i] for i in range(W)})==10
    bonus = {(i,j):x*weight for i,j,x in load(CACHE/(source+".json"))}
    raw = defaultdict(lambda:defaultdict(list))
    counts = defaultdict(Counter)
    for category,cue,targets in cases:
        row = predictions[cue]
        legal = [t for t in targets if row[t] is not None]
        if category=="puzzle" and len(legal) < 2:
            continue
        if category=="authored":
            assert legal==targets
        idx = IDS.get(cue)
        pool = [j for j in range(W) if j not in legal and row[j] is not None]
        pairs = list(itertools.combinations(legal,2)) if category=="puzzle" else [tuple(legal)]
        counts[category]["eligibleItems"] += 1
        counts[category]["itemsInBank"] += idx is not None
        for cards in pairs:
            counts[category]["targetSets"] += 1
            counts[category]["setsWithEvidence"] += any((idx,t) in bonus for t in cards)
            for repeat in range(8):
                def ordered(items,kind):
                    return sorted(items,key=lambda j:sha(f"{cue}|{repeat}|{TERMS[j]}|{kind}".encode()))
                available = ordered(pool,"decoy")
                near = []
                if category=="authored" and repeat%2:
                    categories = {groups[t] for t in cards}
                    near = [j for j in available if groups[j] in categories][:6]
                visible = ordered(list(dict.fromkeys([*cards,*near,*available]))[:25],"order")
                assert len(set(visible))==25 and set(cards)<=set(visible)
                def choice(gain):
                    return sorted(visible,key=lambda j:-(row[j]+gain*bonus.get((idx,j),0)))[:len(cards)]
                before,after = choice(0),choice(1)
                counts[category]["boards"] += 1
                counts[category]["reordered"] += set(before)!=set(after)
                def score(order):
                    n = len(set(cards)&set(order))
                    return [n/len(cards),float(n==len(cards)),float(order[0] in cards)]
                raw[category][cue].append([score(before),score(after)])
    return raw,counts


def summarize(raw, counts):
    output = {}
    for key,byCue in raw.items():
        m = np.stack([np.mean(data,axis=0) for data in byCue.values()])
        s = dict(counts[key], cues=len(m))
        for i,k in enumerate(["recall","exact","first"]):
            a,b = m[:,:,i].T
            s[k] = dict(control=float(a.mean()),adjusted=float(b.mean()),
                        delta95=ci((b-a).mean(),draws(len(b))@(b-a)/len(b)))
        output[key] = s
    return output


def main():
    lock = load(DOC / "selection.json")
    cases = sources()
    scored = predictions(cases)
    operative = lock["policies"]["human"]["operative"]
    report = dict(operative=operative,puzzleSources=EXPECTED,authored=sha((HERE.parent/"italian-cues.tsv").read_bytes()),
                  scores=summarize(*evaluate(cases,scored,**operative)))
    print(json.dumps(report,indent=2))
    write(DOC / "external.json",(json.dumps(report,indent=2)+"\n").encode())


if __name__=="__main__":
    main()
