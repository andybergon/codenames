"""Compulsory-guess opening test. Transport checks with an unused embedding family."""
import argparse
import json
import hashlib

import numpy as np
from scipy.special import softmax
from public_board import (Study, ROOT, OUT, TERMS, DATA, EXPERIMENTS, center, norm,
                          vectors, digest, bootstrap)
from interpretation import fit

PROTOCOL = json.loads((OUT/"strategy-protocol.json").read_text())
N = 30000
SIZES = [3000, 10000, 20000, N]


def cohere():
    directory = EXPERIMENTS/"cohere-embed-v4-1536"
    info = json.loads((directory/"terms.json").read_text())
    meta = json.loads((directory/"vector-metadata.json").read_text())
    assert meta["model"] == "cohere/embed-v4.0" and meta["dimensions"] == 1536
    terms = info["terms"]
    assert meta["inputHash"] == hashlib.sha256(json.dumps(terms,ensure_ascii=False,separators=(",",":")).encode()).hexdigest()
    assert terms[:N] == TERMS[:N]
    by_name = {w:i for i,w in enumerate(terms)}
    v = np.empty((len(terms),meta["dimensions"]), dtype="<f4")
    end = 0
    for path in sorted((directory/"vectors").glob("*.f32"), key=lambda f:int(f.stem.split("-")[0])):
        start, stop = map(int,path.stem.split("-"))
        assert start == end and stop > start
        v[start:stop] = np.fromfile(path,"<f4").reshape(stop-start,-1)
        end = stop
    assert end == len(terms)
    # This bank predates additional fixtures. Only the exact common entries are scored.
    ids = np.array([by_name.get(w,-1) for w in TERMS])
    clean = center(norm(v))[ids]
    clean[ids == -1] = np.nan
    return clean


def openings(name):
    turns = []
    first, last = PROTOCOL["ranges"]["confirmation"]
    for start in range(first-1,last,32):
        file = ROOT / f"{name}__mpnet-base__{start}-32.json"
        report = json.loads(file.read_text())
        for game in report["policies"]["hybrid"]["gameResults"]:
            assert game["board"] == len(turns)+first
            turns.append(game["calibrationTurns"][0])
    assert len(turns)==last-first+1
    return turns


def associations(x, cues, cards):
    out = np.empty(cards.shape,dtype="f")
    for start in range(0,len(cues),64):
        r=slice(start,start+64)
        out[r] = np.einsum("nd,nkd->nk", x[cues[r]], x[cards[r]])
    return out


def evaluate(terms, n, teams, targets, temperature):
    # Ordering gets no key. Stop only in the retrospective scorer, on the first miss.
    assert np.isfinite(terms).all()
    order = np.argsort(-terms,axis=1,kind="stable")
    selected = np.arange(order.shape[1])[None,:] < n[:,None]
    ranked = np.take_along_axis(teams,order,axis=1)
    right = np.cumprod(ranked=="friendly",axis=1,dtype=bool)
    good = np.sum(right & selected,axis=1)
    end = ranked[np.arange(len(n)),good]
    done = good == n
    intended = np.take_along_axis(targets,order,axis=1) & selected
    first = softmax(temperature*terms,axis=1)
    return dict(correct=good, full=done, enemy=(end=="enemy")&~done, neutral=(end=="neutral")&~done,
                vet=(end=="assassin")&~done, intended=(intended & right).sum(1)/n,
                rankedTargetFraction=intended.sum(1)/n,
                firstVet=(first*(teams=="assassin")).sum(axis=1),
                firstFriendly=(first*(teams=="friendly")).sum(axis=1))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--current-only",action="store_true")
    args = parser.parse_args()
    s = Study()
    vocabulary = json.loads((ROOT/"budget-openings.json").read_text())
    inputs = vocabulary["results"]
    controls = PROTOCOL["reference"][:1] if args.current_only else PROTOCOL["reference"]
    terms = {w:i for i,w in enumerate(TERMS)}
    # The simulation indexes display cards in upper case and clues in lower case.
    # All three archived models cover the same 400 uppercase Core forms.
    board = np.array([[terms[c["word"]] for c in t["words"]] for t in inputs])
    roles = np.array([[c["team"] for c in t["words"]] for t in inputs])
    cases = {str(n):[t["options"][str(n)] for t in inputs] for n in SIZES}
    for owner in controls + [PROTOCOL["main"]]:
        turns = openings(owner)
        assert all(t["words"]==a["words"] for t,a in zip(inputs,turns,strict=True))
        if owner == PROTOCOL["main"]:
            assert all((t["clue"],t["number"]) == (a["clue"],a["number"])
                       for t,a in zip(cases[str(N)],turns,strict=True))
        else:
            cases[owner] = [dict(clue=t["clue"],number=t["number"],targets=t["intendedLayoutIds"]) for t in turns]
    panel = {}
    report = {"boards":len(inputs),"cards":"uppercase Core, lowercase clues, float32 centered",
              "scoring":"Compulsory picks to N. Correct and intended stop at the first miss. RankedTargetFraction ignores stopping.",
              "protocol":digest(OUT/"strategy-protocol.json"),
              "inputs":DATA["inputHash"],"sources":{k:digest(__file__.replace("pressure.py",k))
                       for k in ["pressure.py","budget-openings.mjs"]},
              "timing":vocabulary["timing"],"panel":panel}
    train = s.splits['train']
    for model in ["mpnet-base","voyage-4-large-1024-expanded","cohere/embed-v4.0"]:
        v = cohere() if model.startswith("cohere") else vectors(model)
        p = s.public
        scored = np.zeros(p.mask.shape,"f")
        lookup = np.array([terms.get(w.upper(),-1) for w in TERMS])
        card_ids = lookup[p.cards[train]]
        assert np.all(card_ids[p.mask[train]] >= 0)
        scored[train] = associations(v,p.clues[train],np.where(p.mask[train],card_ids,0))
        assert np.isfinite(scored[train]).all()
        temp = fit(["raw"],dict(raw=scored),p.mask,train,s.first)["raw"]
        row = panel[model] = dict(hash=hashlib.sha256(v).hexdigest(),results={})
        outcomes = {}
        for label,turns in cases.items():
            cues = np.array([terms[t["clue"]] for t in turns])
            n = np.array([t["number"] for t in turns])
            hit = np.array([[w["layoutId"] in t["targets"] for w in b["words"]]
                            for t,b in zip(turns,inputs,strict=True)])
            assert (hit.sum(1)==n).all() and (roles[hit]=="friendly").all()
            r = evaluate(associations(v,cues,board),n,roles,hit,temp)
            outcomes[label] = r
            row["results"][label] = dict({k:round(float(q.mean()),6) for k,q in r.items()},
                  number=round(float(n.mean()),6),rescue=sum(t.get("rescue",False) for t in turns))
        row["paired"] = {k:bootstrap(outcomes[str(N)]["correct"]-outcomes[k]["correct"],
                         np.arange(len(inputs)),draws=10000) for k in [*controls,"3000","10000","20000"]}
        row["matched"] = {}
        for control in controls:
            mask = np.array([a["number"]==b["number"] for a,b in zip(cases[str(N)],cases[control],strict=True)])
            candidate, base = outcomes[str(N)],outcomes[control]
            row["matched"][control] = dict(boards=int(mask.sum()),
                 base=round(float(base["correct"][mask].mean()),6),
                 candidate=round(float(candidate["correct"][mask].mean()),6),
                 delta=bootstrap((candidate["correct"]-base["correct"])[mask],np.flatnonzero(mask),draws=10000))
        print(model,{k:r["correct"] for k,r in row["results"].items()},row["paired"][controls[0]])
    dest = ROOT/"pressure-preview.json" if args.current_only else OUT/"pressure.json"
    dest.write_text(json.dumps(report,indent=2)+"\n")


if __name__ == "__main__":
    main()
