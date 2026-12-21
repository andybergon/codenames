"""Create aggregate results from verified, paired rows. Never publish raw words or requests."""
import argparse
from collections import Counter
import json
from pathlib import Path
import numpy as np
from batch import ARMS, CACHE, DOC, HERE, PLAN, READERS, fingerprint, load
from geometry import sha, write, IDS
from metrics import result, measure_open, measure_games, ratios, bootstrap, ci, draws

LOCK = load(DOC/"selection.json")
HYBRID = list(LOCK["switch"])
PRIMARY = ["four", "wide", "human", "all"]
ISOLATE = [("four","fourWide"), ("wide","fourWide"), ("fourWide","all"),
           ("human","wideHuman"), ("four","fourHuman"), ("wide","wideHuman"),
           ("human","fourHuman"), ("wideHuman","all"), ("fourHuman","all")]


def rounded(obj):
    if isinstance(obj,dict):
        return {k:rounded(v) for k,v in obj.items()}
    if isinstance(obj,list):
        return [rounded(v) for v in obj]
    if isinstance(obj,(float,np.floating)):
        assert np.isfinite(obj)
        return round(float(obj),6)
    if isinstance(obj,np.integer):
        return int(obj)
    return obj


def save(name, value):
    out = DOC/(name+".json")
    body = rounded(dict(selection=sha((DOC/"selection.json").read_bytes()), **value))
    write(out,(json.dumps(body,ensure_ascii=False,indent=2,allow_nan=False)+"\n").encode())
    print(out,len(out.read_bytes()),sha(out.read_bytes())[:12])


def checked(interval, arm, partner="open", other=None):
    data = result("final",interval,arm,partner,other)
    policies = {**LOCK["policies"],**LOCK["switch"]}
    assert data["meta"]["spec"] == [policies[arm],policies[other or arm]]
    assert data["meta"]["scripts"] == [LOCK["inputs"][f] for f in ("frozen.mjs","engines.mjs","run.mjs")]
    return data


def estimates(data, comparisons, fields, primary=False):
    packed = {k:ratios(x) for k,x in data.items()}
    resampled = {k:bootstrap(x) for k,x in data.items()}
    output = {}
    for before,after in comparisons:
        row = {}
        for key in fields:
            a,b = packed[before][key],packed[after][key]
            if a is None or b is None:
                row[key] = None
                continue
            delta = resampled[after][key]-resampled[before][key]
            row[key] = ci(b-a,delta)
            if primary and key=="correct" and before=="control" and after in PRIMARY:
                row["primary9875"] = ci(b-a,delta,.0125)
        output[before+" to "+after] = row
    return output


def changes(rows, comparisons):
    data = {}
    for a,b in comparisons:
        same = sum((x["natural"]["clue"],x["natural"]["number"]) ==
                   (y["natural"]["clue"],y["natural"]["number"])
                   for x,y in zip(rows[a],rows[b],strict=True))
        data[a+" to "+b] = len(rows[a])-same
    return data


def openings(rows, readers, primary):
    n = len(rows["control"])
    comparisons = [("control",k) for k in ARMS[1:]] + ISOLATE
    output = dict(boards=n, readers=readers, changedOffers=changes(rows,comparisons))
    common = [i for i in range(n) if all(rows[k][i]["pair"] for k in ARMS)]
    output["commonPairs"] = len(common)
    for kind in ("natural","pair"):
        pooled = {k:measure_open(rows[k],readers,kind) for k in ARMS}
        scores = {k:ratios(v) for k,v in pooled.items()}
        for k,r in rows.items():
            label = Counter(x[kind]["number"] if x[kind] else 0 for x in r)
            scores[k]["declared"] = dict(sorted(label.items()))
            scores[k]["counts"] = {m:int(round(sum(v)*len(readers))) for m,v in pooled[k].items()
                                   if m not in ["recall","number","turns"]}
        by = {p:{k:ratios(measure_open(rows[k],[p],kind)) for k in ARMS} for p in readers}
        fields = ["correct","first","wrong","neutral","vet","second","completeTwo","weak","exact",
                  "multi","both","allTargets","recall"]
        diff = estimates(pooled,comparisons,fields,primary=primary and kind=="natural")
        section = dict(scores=scores, byReader=by, paired95=diff)
        if kind=="pair":
            section["sameBoards"] = {k:ratios(x,common) for k,x in pooled.items()}
            if len(common)<n:
                match = {k:{name:v[common] for name,v in x.items()} for k,x in pooled.items()}
                section["matched95"] = estimates(match, comparisons, ["correct","first","second","exact","weak"])
        output[kind] = section
    return output


def opening_report():
    jobs = {k:checked("openings",k) for k in ARMS}
    rows = {k:j["rows"] for k,j in jobs.items()}
    out = openings(rows,READERS,True)
    out["timings"] = {k:d["duration"] for k,d in jobs.items()}
    out["knownRankOnly"] = {k:ratios(measure_open(r,["same"])) for k,r in rows.items()}
    for arm in ARMS:
        s = out["natural"]["scores"][arm]
        print(arm, *[round(s[k],4) for k in ("correct","first","second","vet")])
    save("openings",out)


def blind_report():
    import panel
    for k in ARMS:
        checked("blind",k)
    rows,log = panel.replay()
    out = openings(rows,panel.MODELS,False)
    save("blind",dict(**out, requests=log))


def totals(readers, arm):
    rows = [r for p in readers for r in checked("games",arm,p)["rows"]]
    tally = {k:sum(r[k] for r in rows) for k in rows[0] if k not in ("board","winner","reason")}
    assert tally["vet"]==sum(r["reason"]=="assassin" for r in rows)
    normal = [r for r in rows if r["reason"]=="agents"]
    assert len(normal)+tally["vet"]==len(rows)
    return dict(games=len(rows), agents=len(normal), turnsCompletedOnly=np.mean([r["turns"] for r in normal]),
                **tally)


def game_report():
    keys = ARMS+HYBRID
    comparisons = [("control",k) for k in keys[1:]] + ISOLATE
    out = {}
    fields = ["correct","turns","multi","wrong","neutral","vet","vetPerTurn","second","both","early"]
    for name,readers in [("transfer",READERS),("same",["same"])]:
        raw = {k:measure_games("final","games",k,readers) for k in keys}
        by = {p:{k:ratios(measure_games("final","games",k,[p])) for k in keys} for p in readers}
        scores = {k:dict(**ratios(v),counts=totals(readers,k)) for k,v in raw.items()}
        out[name] = dict(scores=scores, byReader=by, paired95=estimates(raw,comparisons,fields))
    # This additional comparison changes the operative alone for a fixed Owner.
    extra = {}
    for k in ARMS:
        if "operative" not in LOCK["policies"][k]:
            continue
        x = {p:measure_games("final","games",k,[p]) for p in ["same","plus"]}
        extra[k] = dict(scores=ratios(x["plus"]),counts=totals(["plus"],k),
                        paired95=estimates(x,[("same","plus")],fields)["same to plus"])
    out["operativeOnly"] = extra
    save("games",out)


def duel_entry(challenger, readers, opponent="control", fetch=checked):
    seq = []
    for p in readers:
        for a,b,side in [(challenger,opponent,"blue"),(opponent,challenger,"red")]:
            runs = fetch("duels",a,p,b)["rows"]
            assert all(r["winner"] in ("blue","red") for r in runs)
            assert all(r["vet"]==int(r["reason"]=="assassin") for r in runs)
            other = "red" if side=="blue" else "blue"
            seq.append(np.column_stack([[r["winner"]==side for r in runs],
                [r[side]["vet"] for r in runs],[r[other]["vet"] for r in runs],
                [r["turns"] for r in runs], [r[side]["correct"] for r in runs],
                [r[side]["turns"] for r in runs], [r[other]["correct"] for r in runs],
                [r[other]["turns"] for r in runs]]))
    records = np.stack(seq)
    n = int(records.shape[0]*records.shape[1])
    per_board = records.mean(axis=0)
    weights = draws(len(per_board))
    win = per_board[:,0]
    wins,lost,won,turns,own,ot,foe,ft = records.sum(axis=(0,1))
    assert 0<=wins-won<=n-lost-won
    return dict(games=n, boards=len(per_board),win95=ci(win.mean(),weights@win/len(win)),
                wins=wins,losses=n-wins,winsByVet=won,lossesByVet=lost, winsByCards=wins-won,
                lossesByCards=n-wins-lost,turns=turns/n,correct=own/ot,controlCorrect=foe/ft,
                winsStarting=records[0::2,:,0].mean(),winsSecond=records[1::2,:,0].mean())


def duel_report():
    save("duels",{"challengers":{k:{name:duel_entry(k,readers) for name,readers in
        [("transfer",READERS)]+[(r,[r]) for r in READERS+["same"]]} for k in [LOCK["duel"]]+HYBRID}})


if __name__=="__main__":
    args = argparse.ArgumentParser()
    args.add_argument("part",choices=["openings","games","duels","blind","all"])
    requested = args.parse_args().part
    assert fingerprint()==LOCK["inputs"]
    for name,fn in [("openings",opening_report),("games",game_report),("duels",duel_report),("blind",blind_report)]:
        if requested in (name,"all"):
            fn()
