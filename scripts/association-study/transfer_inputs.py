"""Private preparation for a second, untuned pair-ranking test.

Only word lists and aggregate counts are saved. The public reproduction archive
contains survey fields not needed for this test. Never log rows or cache that
archive. Keep the local word lists and association resources out of git.
"""
from collections import Counter, defaultdict
import csv
import hashlib
from io import StringIO
import json
import re
import subprocess

from public_board import ROOT, OUT, TERMS, digest

REVISION="8d824794d623adf4dd19cbff13d987d539b19c5e"
URL=f"https://raw.githubusercontent.com/hawkrobe/lexical-search-and-pragmatics/{REVISION}/"
DIR=ROOT/"external"
FILES={
    "analysis/experiment2.Rmd":"e18b4608ddac7a85b2f196b8213da35e06bdea31",
    "exp2/boards.json":"1519740303e8b848427e393d57cd0247b621b2fe",
    "exp2/cleaned.csv":"bd3f05ab9b07e3e5a1c7d129f6dae0e93ac4f0cf",
    "exp2/listener.csv":"3c1ffb887acfd7ca4f44572d0137b60d55e36f66",
    "exp4/boards.json":"ce5b154c184a55ee0ae77a5bd44b34d566274015",
    "exp4/cleaned_clueFinalOnly.csv":"531bd5c83b97bd812e42b7923938469b560a9bad",
    "exp1/model_input/swow_strengths.csv":"3520efc800734dd1f24213c554b8b783ebe94f4b",
}


def fetch(key):
    path=key if key.startswith("analysis/") else "data/"+key
    raw=subprocess.check_output(["curl","--fail","--silent","--show-error","--location",
        "--proto","=https","--max-time","120","--retry","2",URL+path])
    expected=hashlib.sha1(f"blob {len(raw)}\0".encode()+raw).hexdigest()
    if expected!=FILES[key]:
        raise ValueError(f"Different source content for {key}")
    return raw


def table(key):
    return csv.DictReader(StringIO(fetch(key).decode("utf-8-sig"),newline=""))


def clean(text):
    return " ".join(text.lower().split())


def prepare():
    output=[]
    for exp in [2,4]:
        boards=json.loads(fetch(f"exp{exp}/boards.json"))
        filename="cleaned.csv" if exp==2 else "cleaned_clueFinalOnly.csv"
        for row in table(f"exp{exp}/"+filename):
            words=sorted(map(clean,boards[row["boardnames"]]))
            clue=clean(row["correctedClue"])
            targets=sorted(clean(row[t]) for t in (["word1","word2"] if exp==2 else ["Word1","Word2"]))
            assert len(words)==len(set(words))==20 and len(set(targets))==2 and clue
            assert set(targets)<=set(words)
            output.append(dict(source=exp,words=words,clue=clue,targets=targets))
    assert Counter(row["source"] for row in output)=={2:240,4:1444}
    return output


def listeners(rows):
    # Reproduce the first-attempt, completeness and accuracy exclusions from
    # analysis/experiment2.Rmd. No participant or network fields in the result.
    analysis=fetch("analysis/experiment2.Rmd").decode()
    exclusions=set(re.findall(r"filter\(subject != (\d+)\)",analysis))
    assert len(exclusions)==1
    sessions=defaultdict(lambda:defaultdict(dict))
    for row in table("exp2/listener.csv"):
        k=row["typeoftrial"]
        if k not in ("guess1","guess2") or row["accessibility"] not in ("high","low"):
            continue
        if row["subject"] in exclusions:
            continue
        key=(tuple(sorted(clean(t) for t in row["wordpair"].split("-"))),clean(row["clue"]),
             row["Board"],row["Experiment"],row["accessibility"],row["distinctiveness"])
        trials=sessions[row["sona_id"]][key]
        assert k not in trials
        trials[k]=clean(row["guess"])
    use=[]
    for answers in sessions.values():
        if len(answers)!=240 or any(len(v)!=2 for v in answers.values()):
            continue
        pairs=sum(set(a.values())==set(key[0]) for key,a in answers.items())
        if pairs/240>=.1:
            use.append(answers)
    # The paper's script excludes strictly below 10%, despite an inline
    # comment reporting N=31. One of the 32 retained people hit exactly 10%.
    # Report the stricter interpretation too, without choosing by performance.
    strict=[answers for answers in use
            if sum(set(a.values())==set(k[0]) for k,a in answers.items())>24]
    assert (len(use),len(strict))==(32,31)
    assert all(answers.keys()==use[0].keys() for answers in use)
    matches=0
    by_answer=defaultdict(list)
    for k in use[0]:
        by_answer[k[:2]].append(k)
    for row in rows:
        if row["source"]!=2:
            continue
        candidates=by_answer[(tuple(row["targets"]),row["clue"])]
        if len(candidates)!=1:
            continue
        key=candidates[0]
        words=row["words"]
        guesses=[(a[key]["guess1"],a[key]["guess2"]) for a in use]
        valid=[g for g in guesses if len(set(g))==2 and set(g)<=set(words)]
        if not valid:
            continue
        first=Counter(g[0] for g in valid)
        both=Counter(w for g in valid for w in g)
        excluding_ties=Counter(a[key]["guess1"] for a in strict if
            (a[key]["guess1"],a[key]["guess2"]) in valid)
        row["first"]=[first[w] for w in words]
        row["strictFirst"]=[excluding_ties[w] for w in words]
        row["both"]=[both[w] for w in words]
        row["correctPairs"]=sum(set(g)==set(row["targets"]) for g in valid)
        matches+=len(valid)
    return dict(includedListeners=len(use),strictListeners=len(strict),
                expected=len(use)*240,completeGuesses=matches,
                matchedClues=sum("first" in row for row in rows))


def main():
    DIR.mkdir(exist_ok=True,parents=True)
    rows=prepare()
    panel=list(sorted({w for row in rows for w in row["words"]}))
    terms=sorted({row["clue"] for row in rows}.union(panel)-set(TERMS))
    assert set(panel)<=set(TERMS)
    public=DIR/"words.json"
    public.write_text(json.dumps(dict(extra=terms,cards=panel))+"\n")
    print("New words",len(terms),"possible cards",len(panel),flush=True)
    info=listeners(rows)
    print("Listener coverage",info,flush=True)
    data=DIR/"pairs.json"
    data.write_text(json.dumps(rows,separators=(",",":"))+"\n")
    strengths=DIR/"r123.csv"
    strengths.write_bytes(fetch("exp1/model_input/swow_strengths.csv"))
    meta=dict(protocol=digest(OUT/"transfer-clues-protocol.json"),script=digest(__file__),
              source=REVISION,inputs=FILES,coverage=info,files={f.name:digest(f) for f in (public,data,strengths)})
    (DIR/"inputs.json").write_text(json.dumps(meta,indent=2)+"\n")
    print("Pinned files checked.")


if __name__=="__main__":
    main()
