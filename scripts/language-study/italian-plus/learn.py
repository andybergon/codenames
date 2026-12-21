"""Exploratory extension. No game labels, test readers or puzzle answers enter a fit."""
from collections import defaultdict
import json
import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.model_selection import GroupKFold
import sklearn

from geometry import CACHE, IDS, TERMS, N, W, matrix, write, sha
from human import norms
from batch import load

EX = CACHE/"extension"
INPUTS = ["e5","gemma","mpnet","mini"]
STATS = load(CACHE/"geometry.json")
FILTERS = load(CACHE/"filters.json")
SETS = [set(zip(w,w[1:])) for w in TERMS]
NAMES = ["e5","gemma","mpnet","mini","guess","mean","low","high","agreement",
         "cluePeak","cardHub","cardSpecific","rank","gap","bigrams","prefix","suffix","lengthRatio"]
# Never use the published support, a clue ID or a raw word as a predictor.
BANKS = {name:matrix(name) for name in INPUTS+["guess"]}
HUB = BANKS["guess"][800:10000].mean(axis=0)
SPECIFIC = np.partition(BANKS["guess"][800:10000],-50,axis=0)[-50:].mean(axis=0)


def features(ind, short):
    raw = [(BANKS[m][ind] - STATS[m]["mean"]) / STATS[m]["sd"] for m in INPUTS]
    guess = BANKS["guess"][ind]
    avg = np.mean(raw,axis=0)
    # A predictable shortlist at both depths, before access to the targets.
    cols = (np.argpartition(-(avg + 5*guess),47,axis=1)[:,:48] if short else
            np.tile(np.arange(W),(len(ind),1)))
    r = np.arange(len(ind))[:,None]
    i,j = np.broadcast_arrays(ind[:,None],cols)
    k = (r,cols)
    order = np.argsort(-avg,axis=1).argsort(axis=1)
    peak = avg.max(axis=1)
    x = [v[k] for v in raw]+[guess[k], avg[k], np.min(raw,axis=0)[k], np.max(raw,axis=0)[k],
         np.std(raw,axis=0)[k], peak[r]+np.zeros_like(cols), HUB[j], SPECIFIC[j],
         np.log1p(order[k]), peak[r]-avg[k]]
    def spelling(a,b):
        u,v = TERMS[a],TERMS[b]
        return (2*len(SETS[a]&SETS[b]) / max(1,len(SETS[a])+len(SETS[b])),
                u[:2]==v[:2],u[-2:]==v[-2:],min(len(u),len(v))/max(len(u),len(v)))
    orth = np.array([spelling(a,b) for a,b in zip(i.ravel(),j.ravel())],dtype=np.float32)
    result = np.column_stack([v.ravel() for v in x]+[orth]).astype("f")
    assert result.shape==(i.size,len(NAMES)) and np.isfinite(result).all()
    return i.ravel(),j.ravel(),result


def regressor(human):
    return HistGradientBoostingRegressor(loss="poisson" if human else "squared_error", max_iter=75,
        learning_rate=.075, max_leaf_nodes=9, min_samples_leaf=65, l2_regularization=3,
        early_stopping=False, random_state=102)


def participant_fit():
    # Keep every surveyed cue in the vocabulary. Unmentioned cards are real
    # zeros here because participants were asked for open responses.
    target = np.zeros((N, W),dtype="f")
    seen = set()
    for c,r,n,first in norms():
        if c in IDS:
            a = IDS[c]
            seen.add(a)
            if r in IDS and IDS[r]<W and c!=r:
                target[a,IDS[r]] += .625*n+.375*first
    cues = np.array(sorted(seen))
    assert len(cues)==203
    i,j,x = features(cues,False)
    y = target[i,j]
    eligible = i!=j
    # Hold out the entire cue and prune training responses equal to the
    # held cue. This check is for learning a mapping from known words only.
    estimated = np.zeros_like(y)
    for train,test in GroupKFold(n_splits=5).split(x,y,groups=i):
        fit_rows = train[eligible[train] & ~np.isin(j[train],i[test])]
        assert not np.intersect1d(i[fit_rows],i[test]).size
        model = regressor(True).fit(x[fit_rows],y[fit_rows])
        estimated[test] = model.predict(x[test])
    model = regressor(True).fit(x[eligible],y[eligible])
    baseline = BANKS["guess"][i,j]
    legal = np.ones((len(cues),W),bool)
    rev = {v:k for k,v in enumerate(cues)}
    for c,blocked in enumerate(FILTERS["blocked"]):
        for row in blocked:
            if row in rev:
                legal[rev[row],c]=False
    score = {}
    counts = target[cues]*legal
    keep = counts.sum(axis=1)>0
    values = {}
    for key,s in [("deployedTable",baseline),("fitted",estimated)]:
        order = np.argsort(-np.where(legal,s.reshape(-1,W),-np.inf),axis=1)
        hits = np.take_along_axis(counts,order[:,:10],axis=1).sum(axis=1)
        values[key]=hits[keep]/counts.sum(axis=1)[keep]
        score[key]=float(values[key].mean())
    from metrics import ci,draws
    diff = values["fitted"]-values["deployedTable"]
    score["paired95"]=ci(diff.mean(),draws(len(diff))@diff/len(diff))
    print("Norms",len(cues),len(diff),score,flush=True)
    return model,dict(cues=len(cues), eligible=int(keep.sum()), top10=score)


def projected_fit():
    # Approximate the original 10k table on terms without a translation,
    # generated associates or pair ratings. Audit the final 1000 prefix rows.
    support = matrix("support")
    def blocks():
        for offset in range(0,10000,500):
            i,j,x = features(np.arange(offset,offset+500),True)
            mask = i!=j
            yield x[mask], support[i[mask], j[mask]], i[mask]
    x,y,group = (np.concatenate(part) for part in zip(*blocks()))
    keep = group<9000
    check = regressor(False).fit(x[keep],y[keep])
    pred = check.predict(x[~keep])
    error = float(np.abs(pred-y[~keep]).mean())
    print("Projected support MAE",error,flush=True)
    return regressor(False).fit(x,y),dict(heldTerms=1000,heldPairs=int(sum(~keep)),mae=error)


def main():
    EX.mkdir(exist_ok=True,parents=True)
    human, audit = participant_fit()
    proxy, fidelity = projected_fit()
    packs = defaultdict(list)
    for start in range(0,N,500):
        i,j,x = features(np.arange(start,start+500),True)
        a = human.predict(x)
        b = proxy.predict(x)
        assert np.isfinite(a).all() and np.isfinite(b).all()
        packs["columns"].append(j.astype("<u2"))
        packs["human"].append(a.astype("<f4"))
        packs["proxy"].append(b.astype("<f4"))
    meta = dict(sklearn=sklearn.__version__, association=audit, approximation=fidelity, tables={})
    for key,parts in packs.items():
        raw = np.concatenate(parts).reshape(N,48)
        meta["tables"][key]=sha(raw)
        write(EX/(key+".bin"),raw)
    write(EX/"fit.json",json.dumps(meta,indent=2).encode())


if __name__=="__main__":
    main()
