"""Aggregate public guesses only after the outcome key is applied. Unit = whole board."""
from functools import lru_cache
import numpy as np
from batch import CACHE, PLAN, READERS, load


def result(stage, interval, a, partner="open", b=None):
    b = b or a
    obj = load(CACHE / stage / f"{interval}-{a}-{b}-{partner}.json")
    first, end = PLAN["boards"][interval]
    assert [r["board"] for r in obj["rows"]] == list(range(first,end+1))
    assert obj["meta"]["task"] == partner and (obj["meta"]["blue"], obj["meta"]["red"]) == (a,b)
    return obj


def pool(rows):
    assert rows and all(set(r)==set(rows[0]) for r in rows)
    return {k:np.mean([r[k] for r in rows],axis=0) for k in rows[0]}


def columns(records):
    return {k:np.array([r[k] for r in records],dtype=np.float64) for k in records[0]}


def outcome(c, p):
    n = c["number"] if c else 0
    d = c["observers"][p] if c else dict(hits=0, targets=0, error=None, weak=False)
    hits = d["hits"]
    return dict(correct=hits, turns=1, number=n, multi=n>1, offered=n>0, tail=c and c["extra"] or 0,
                first=hits>0, twos=n==2, firstTwo=n==2 and hits>=1, both=n==2 and hits==2,
                exact=n==2 and d["targets"]==2, weak=n==2 and d["weak"],
                solved=n>0 and d["targets"]==n, recall=d["targets"]/n if n else 0,
                wrong=d["error"]=="enemy", neutral=d["error"]=="neutral", vet=d["error"]=="assassin",
                bad=d.get("invalid",False))


def measure_open(rows, partners, kind="natural"):
    return pool([columns([outcome(r[kind],p) for r in rows]) for p in partners])


def measure_games(stage, interval, arm, partners):
    return pool([columns([{k:v for k,v in row.items() if k not in ("board","winner","reason")}
                          for row in result(stage,interval,arm,p)["rows"]]) for p in partners])


def fractions(x):
    pairs = dict(correct=("correct","turns"), multi=("multi","turns"), second=("both","firstTwo"),
                 tail=("tail","turns"), firstTwoRate=("firstTwo","twos"),
                 both=("both","turns"), completeTwo=("both","twos"),
                 wrong=("wrong","turns"), neutral=("neutral","turns"), vet=("vet",None),
                 vetPerTurn=("vet","turns"), twos=("twos","turns"))
    if "exact" in x:
        pairs.update(exact=("exact","twos"), weak=("weak","twos"), first=("first","turns"),
                     number=("number","turns"), coverage=("offered","turns"),
                     allTargets=("solved","turns"), recall=("recall","turns"), invalid=("bad","turns"))
    else:
        pairs.update(turns=("turns",None), early=("early","turns"), rescue=("rescue","turns"),
                     forced=("forced",None), passes=("pass","turns"), number=("declared","turns"))
    return pairs


def ratios(x, subset=None):
    data = x if subset is None else {k:v[subset] for k,v in x.items()}
    avg = {k:v.mean() for k,v in data.items()}
    return {k:float(avg[a] / (avg[b] if b else 1)) if not b or avg[b] else None
            for k,(a,b) in fractions(x).items()}


@lru_cache(maxsize=3)
def draws(n):
    spec = PLAN["bootstrap"]
    rng = np.random.default_rng(spec["seed"])
    out = rng.multinomial(n, np.full(n,1/n), size=spec["draws"]).astype(np.float32)
    return out


def bootstrap(x):
    keys = list(x)
    n = len(x[keys[0]])
    counts = draws(n).astype(np.float64,copy=False)
    table = counts @ np.stack(list(x.values()),axis=1)
    pool = dict(zip(keys,table.T))
    def ratio(a,b):
        if not b:
            return pool[a]/n
        return np.divide(pool[a],pool[b],out=np.full(len(table),np.nan),where=pool[b]>0)
    return {k:ratio(a,b) for k,(a,b) in fractions(x).items()}


def ci(value, samples, alpha=.05):
    if value is None or not np.isfinite(samples).any():
        return None
    lo, hi = np.nanquantile(samples, [alpha/2,1-alpha/2])
    return [float(value),float(lo),float(hi)]


def contrast(x,y,keys,alpha=.05):
    # Positive values mean more of the named outcome for y.
    a,b = ratios(x),ratios(y)
    sa,sb = bootstrap(x),bootstrap(y)
    return {k:ci(b[k]-a[k],sb[k]-sa[k],alpha) if b[k] is not None and a[k] is not None else None
            for k in keys}


def dev_summary():
    summary = {}
    for key in load(CACHE/"dev/policies.json"):
        try:
            rows = result("dev","developmentOpenings",key)["rows"]
        except FileNotFoundError:
            continue
        r = summary[key] = {}
        for label,readers in [("transfer",READERS[:2]),("same",["same"])]:
            r[label] = ratios(measure_open(rows,readers))
            r[label+"Pair"] = ratios(measure_open(rows,readers,"pair"))
            try:
                r[label+"Games"] = ratios(measure_games("dev","developmentGames",key,readers))
            except FileNotFoundError:
                pass
    return summary


if __name__=="__main__":
    print("Private development. Transfer, wrong, neutral, Vet, multi, 2nd, forced pair, known partner, games")
    for name,r in dev_summary().items():
        t = r["transfer"]
        line = [t[k] for k in ("correct","wrong","neutral","vet","multi","second")]
        line += [r["transferPair"]["exact"], r["same"]["correct"]]
        for k in ["transferGames","sameGames"]:
            if k in r:
                line += [r[k][m] for m in ("correct","turns","vet")]
        print(f"{name:<18}", " ".join(f"{n:.3f}" if n is not None else "n/a" for n in line))
