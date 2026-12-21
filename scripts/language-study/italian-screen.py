"""Score compulsory opening guesses, stopping on the first non-friendly pick."""
import json
import argparse
import numpy as np
from italian_evidence import ROOT, terms, term_id, read, sha

REFS = ["qwen", "labse"]
TEAMS = ["friendly", "enemy", "neutral", "assassin"]
ARMS = "e5 gem24 mp24 mix8 mix24 mix48 mix96 shrink strong flat wide agree density".split()


def inputs(name, first, n, k):
    source = ROOT / f"{name}-{k}-{first}-{n}.json"
    data = json.loads(source.read_text())
    assert len(data) == n and [r["board"] for r in data] == list(range(first, first+n))
    return data


def metrics(data, weights=None, guesses=None):
    """No roles enter ranking. Apply the key only to the finished order."""
    cards = np.array([[term_id[c["word"].lower()] for c in r["cards"]] for r in data])
    assert cards.shape == (len(data), 25) and cards.max()<800
    count = np.array([r["number"] for r in data])
    cues = np.array([term_id[r["clue"]] for r in data])
    order = np.argsort(-weights[cues[:,None],cards],axis=1,kind="stable") if guesses is None else guesses
    roles = np.array([[TEAMS.index(c["team"]) for c in r["cards"]] for r in data])
    intent = np.array([[c["layoutId"] in r["intended"] for c in r["cards"]] for r in data])
    assert np.array_equal(count,intent.sum(1)) and not roles[intent].any()
    key = np.take_along_axis(roles, order, 1)
    target = np.take_along_axis(intent, order, 1)
    scheduled = np.arange(order.shape[1])[None,:] < count[:,None]
    allowed = scheduled & np.column_stack([np.ones(len(data),bool),
        np.cumprod(key[:, :-1]==0,axis=1).astype(bool)])
    return dict(correct=((key==0)&allowed).sum(1), exact=((key==0)|~scheduled).all(1),
                wrong=((key==1)&allowed).any(1), neutral=((key==2)&allowed).any(1),
                vet=((key==3)&allowed).any(1), recall=(target & scheduled).sum(1)/count,
                first=key[:,0]==0, multi=count>=2, number=count)


def mean(values):
    return {k:round(float(np.mean(v)),5) for k,v in values.items()}


def bootstrap(values):
    v=np.asarray(values,float)
    rng=np.random.default_rng(20261221)
    low,high=np.quantile(v[rng.integers(len(v),size=(10000,len(v)))].mean(axis=1),[.025,.975])
    return [round(float(x),6) for x in [v.mean(),low,high]]


def report(first,n,k,arms,label="summary"):
    cases={key:inputs(key,first,n,k) for key in arms}
    assert all([r["cards"] for r in data]==[r["cards"] for r in cases["e5"]] for data in cases.values())
    results={}
    for m in [*REFS,"e5"]:
        results[m]={a:metrics(cases[a],read(m)) for a in arms}
    results["independent"]={a:{key:np.mean([results[m][a][key] for m in REFS],axis=0)
        for key in results["qwen"][a]} for a in arms}
    detail={}
    for m,rows in results.items():
        detail[m]={a:dict(scores=mean(r),vsE5={k:bootstrap(v.astype(float)-rows["e5"][k]) for k,v in r.items()})
            for a,r in rows.items()}
    for a in arms:
        r=detail["independent"][a]
        print(a,*(r["scores"][k] for k in ["correct","first","multi","wrong","neutral","vet","recall"]),
              "vs E5",r["vsE5"]["correct"],"E5 partner",detail["e5"][a]["scores"]["correct"])
    out=dict(boards=n, first=first, depth=k, refs=REFS, arms=arms, results=detail)
    (ROOT/f"open-{label}-{k}-{first}-{n}.json").write_text(json.dumps(out,indent=2)+"\n")
    return out


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("first", type=int)
    p.add_argument("count", type=int)
    p.add_argument("depth", type=int)
    p.add_argument("arms", nargs="*")
    p.add_argument("--label", choices=["summary", "final", "extended", "fusion"], default="summary")
    args = p.parse_args()
    report(args.first, args.count, args.depth, args.arms or ARMS, args.label)
