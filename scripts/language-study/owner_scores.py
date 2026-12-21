"""Clue giving. No author grades its own clue in a decision comparison."""
import sys
import collections
import itertools
from pathlib import Path
import numpy as np
from english import MODELS, INDEX, DIR, write_json
from english_scores import read, filehash, saved, average, paired
from vectors import load, norm

ARMS = ["bge", "four", *MODELS]


def controls():
    cases = read("panel")
    # Use exactly the stored vectors when available. Embed only unseen free-form clues.
    x = load("gemma2")
    center = x[:30000].mean(axis=0,dtype=np.float64).astype("f")
    words = sorted(set(t["clue"] for t in cases) - set(INDEX))
    ids = {**INDEX, **{w:i+len(x) for i,w in enumerate(words)}}
    if words:
        from gemma import embed
        x = np.concatenate([x,embed(words)])
    x = norm(x-center)
    packed = read("panel-lookup")
    assert packed["inputs"] == filehash("panel")
    results = []
    for case in cases:
        choices = sorted(case["remaining"])
        values = x[[ids[w] for w in choices]] @ x[ids[case["clue"]]]
        order = np.argsort(-values,kind="stable")
        results.append([choices[i] for i in order[:case["number"]]])
    combo = [p if p is not None else r for p,r in zip(packed["results"],results,strict=True)]
    write_json(DIR / "panel-embedding.json",dict(inputs=filehash("panel"),gemma2=results,combinedProxy=combo))
    print(len(results),"questions,",len(words),"novel terms,",packed["results"].count(None),"outside the table")


def tally(cards, offer, picks):
    n = offer["number"]
    valid = not offer["error"]
    if picks:
        assert valid and len(set(picks)) == len(picks) == n
    # Invalid clues and invalid lists score zero for the board. No invisible fallback.
    roles = {c["word"].lower(): c["team"] for c in cards}
    goals = 0
    stop = None
    for word in picks:
        if roles[word] != "friendly":
            stop = roles[word]
            break
        goals += 1
    return dict(correct=goals, complete=bool(picks and goals == n), first=goals>0,
                number=n if valid else 0, multi=valid and n>1, invalid=not valid, badRank=valid and not picks,
                wrong=stop == "enemy", neutral=stop == "neutral", vet=stop == "assassin",
                targetRecall=len(set(picks)&set(offer["words"]))/n if valid else 0)


def panel(preview=False):
    rows, cases = read("offers"), read("panel")
    assert len(rows)==64 and [r["board"] for r in rows] == list(range(21001,21065))
    keys = {(b,a):i for b,a,i in read("panel-keys")}
    base, gemma = read("panel-bge"), read("panel-embedding")
    assert base["inputs"] == gemma["inputs"] == filehash("panel")
    refs = dict(local=base["results"],gemma2=gemma["gemma2"],combinedProxy=gemma["combinedProxy"])
    if not preview:
        for key in ("qwen","qwenLM"):
            extra = read("panel-"+key)
            assert extra["inputs"]==filehash("panel")
            refs[key]=extra["results"]
        refs.update({m:saved("panel",m,cases) for m in MODELS})
    result = dict(boards=len(rows), unique=len(cases), nValid=len(keys), inputs=filehash("panel"),
                  offers=filehash("offers"), invalid={}, summary={}, matched={})
    values = {}
    for author in ARMS:
        result["invalid"][author] = dict(collections.Counter(
            r["options"][author]["error"] for r in rows if r["options"][author]["error"]))
        for listener,answers in refs.items():
            group = []
            for row in rows:
                choice = row["options"][author]
                i = keys.get((row["board"],author))
                if i is not None:
                    assert choice["clue"]==cases[i]["clue"] and choice["number"]==cases[i]["number"]
                    assert set(cases[i]["remaining"])=={c["word"].lower() for c in row["cards"]}
                else:
                    assert choice["error"]
                group.append(tally(row["cards"],choice,answers[i] if i is not None else []))
            values[author,listener] = {k:np.array([g[k] for g in group],float) for k in group[0]}
        result["summary"][author] = {listener:{k:average(v) for k,v in values[author,listener].items()}
                                     for listener in refs if listener!=author}
        print(author," ".join(f"{m}={x['correct']:.3f}" for m,x in result["summary"][author].items()))
    def paired_panel(author, voters, baseline):
        # Average votes within each board first. Then resample the 64 boards.
        def combine(name):
            return {k:np.mean([values[name,l][k] for l in voters],axis=0) for k in values[name,voters[0]]}
        a, b = combine(author), combine(baseline)
        return dict(panel=voters, scores={k:average(v) for k,v in a.items()},
                    control={k:average(v) for k,v in b.items()},
                    difference={k:paired(a[k],b[k]) for k in a})
    for author in MODELS:
        groups = {name:[name] for name in ("local","gemma2","combinedProxy")}
        if not preview:
            groups.update(qwen=["qwen"],qwenLM=["qwenLM"])
            groups["peers"] = [name for name in MODELS if name!=author]
        result["matched"][author] = {
            label:{base:paired_panel(author,group,base) for base in ("bge","four")}
            for label,group in groups.items()}
        for name in ["gemma2","peers"]:
            if name in groups:
                a = result["matched"][author][name]["four"]
                print(author, name, a["scores"]["correct"],"vs Four", a["control"]["correct"],a["difference"]["correct"])
    if not preview:
        result["crossAuthor"] = {a+"-"+b:paired_panel(a,[m for m in MODELS if m not in (a,b)],b)
                                 for a,b in itertools.combinations(MODELS,2)}
    write_json(DIR / ("owners-early.json" if preview else "owners-scores.json"),result)


if __name__=="__main__":
    for method in sys.argv[1:]:
        {"controls":controls,"preview":lambda:panel(True),"panel":panel}[method]()
