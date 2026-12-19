"""Use a second model to rerank legal openings without changing clue size."""
import json
from pathlib import Path
import numpy as np
from vectors import CACHE, TERMS, EXPERIMENTS, center, load

ids = {w:i for i,w in enumerate(TERMS)}
models = {name:center(load(name)) for name in
          ["bge-small","gemma2","minilm-l6","mpnet-base"]}
cached = "voyage-4-large-1024-expanded"
if (EXPERIMENTS/cached/"vector-metadata.json").exists():
    models[cached] = center(load(cached))
listeners = list(models)[2:]
out = Path("docs/evaluations/association-study")
out.mkdir(parents=True,exist_ok=True)


def choose(case, reviewer):
    cards, roles = zip(*case["words"])
    v = models[reviewer]
    features = []
    for option in case["shortlist"]:
        scores = v[[ids[w] for w in cards]] @ v[ids[option["clue"]]]
        target = np.isin(cards, option["targets"])
        assert target.sum() == len(option["targets"]) and set(np.array(roles)[target]) == {"friendly"}
        margin = scores[target].min() - scores[~target].max()
        features.append([option["playScore"], margin])
    base, margin = np.array(features).T
    return [0, int(np.argmax(base+100*margin)), int(np.argmax(margin))]


def simulate(v, cards, clue, count):
    # No hidden roles or intentions enter the listener.
    sims = v[[ids[w] for w in cards]] @ v[ids[clue]]
    return np.argsort(-sims,kind="stable")[:count]


def score(case, option, listener):
    cards, roles = zip(*case["words"])
    order = simulate(models[listener],cards,option["clue"],len(option["targets"]))
    good = 0
    miss = None
    for i in order:
        if roles[i] != "friendly":
            miss = roles[i]
            break
        good += 1
    return [good, miss == "enemy", miss == "neutral", miss == "assassin",
            set(np.array(cards)[order]) == set(option["targets"])]


def evaluate(owner, reviewer):
    data = json.loads((CACHE/f"open-{owner}.json").read_text())
    assert [(d["board"],d["side"]) for d in data] == [(i,s) for i in range(120,248) for s in ("blue","red")]
    picks = np.array([choose(case,reviewer) for case in data])
    result = {}
    for j,key in enumerate(["original","weighted","margin"]):
        row = dict(changed=int(np.count_nonzero(picks[:,j])), listeners={})
        for listener in listeners:
            scores = np.array([score(case,case["shortlist"][k],listener) for case,k in zip(data,picks[:,j])])
            if not j:
                case_scores[listener] = scores
            delta = (scores-case_scores[listener]).reshape(128,2,5).mean(1)
            rng = np.random.default_rng(20261219)
            ci = np.quantile(delta[rng.integers(128,size=(4000,128))].mean(1),[.025,.975],axis=0)
            row["listeners"][listener] = dict(totals=scores.sum(0).tolist(),means=scores.mean(0).round(6).tolist(),
                pairedDelta=delta.mean(0).round(6).tolist(), interval=ci.T.round(6).tolist())
            print(owner,key,listener,row["listeners"][listener]["totals"],ci[:,0].round(3))
        result[key] = row
    return result


report = {"metrics":["correct","enemy","neutral","assassin","exact"],"boards":128,"sides":256}
for owner,reviewer in [("bge-small","gemma2"),("gemma2","bge-small")]:
    case_scores = {}
    report[owner] = evaluate(owner,reviewer)
(out/"openings.json").write_text(json.dumps(report,indent=2)+"\n")
