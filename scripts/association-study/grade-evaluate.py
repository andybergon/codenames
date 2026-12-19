"""Evaluate the independent association grade after a public-only screen."""
import json
from pathlib import Path
import numpy as np
from scipy.special import logsumexp

from generalization import opening_groups, partition
from interpretation import combine, fit
from public_board import Study, DATA, ROOT, OUT, average, bootstrap, digest
from public_features import public_pairs, expand_features, read_features, signature

GRADES = ["grade", "yes", "obvious"]


def grade(public, phase, mask):
    path = ROOT/("grade-"+phase+".npz")
    meta = json.loads(path.with_suffix(".json").read_text())
    assert meta["hash"]==digest(path) and meta["inputs"]==DATA["inputHash"]
    assert meta["public"]==signature(public) and meta["phase"]==phase
    assert meta["code"]==digest(Path(__file__).with_name("grade-pair.py"))
    a, _, index = public_pairs(public)
    saved = np.load(path)
    ids = saved["index"]
    assert np.array_equal(ids, np.unique(index[mask[public.mask.nonzero()[0]]]))
    x = saved["logp"]
    assert np.isfinite(x).all() and x.shape==(len(ids),6)
    # Marginalize the grade distribution instead of selecting the most likely
    # digit. The two ordinal contrasts retain information near the endpoints.
    raw = {"grade":np.exp(x) @ np.arange(6),
           "yes":logsumexp(x[:,3:],axis=1)-logsumexp(x[:,:3],axis=1),
           "obvious":logsumexp(x[:,4:],axis=1)-logsumexp(x[:,:4],axis=1)}
    features = {}
    for key,v in raw.items():
        values = np.zeros(len(a),"f")
        values[ids] = v
        features[key] = values
    return expand_features(public,features),meta


def summary(s, vals, mask, board, comparisons):
    data = {k:s.measures(v) for k,v in vals.items()}
    keys = ["recall","multi"]
    if np.isfinite(data["gemini"]["firstAgreement"][mask]).any():
        keys.extend(["firstAgreement","avoid"])
    results = {k:average({j:m[j] for j in keys},mask) for k,m in data.items()}
    effects = {}
    for k,b in comparisons:
        row=effects[k+" vs "+b]={}
        for field in keys:
            delta = (data[k][field]-data[b][field])[mask]
            row[field] = dict(byFamily=bootstrap(delta,s.families[mask]),byBoard=bootstrap(delta,board[mask]))
    return dict(models=results,n=int(mask.sum()),contrasts=effects)


def screen(s,output):
    # The base weights are frozen on the original training partition. Only
    # estimate the relative scale of existing logits and grades on dev. Each
    # development row is held out by cue family and opening when combining.
    part = s.splits["development"]
    p = s.public
    signals,meta = grade(p,"development",part)
    f = read_features(p)
    fixed = np.load(ROOT/"mobile/mobile-original.npy")
    feats = dict(**signals, mobile=fixed)
    board,starts,_ = opening_groups(s)
    groups = partition(starts,5,"opening")
    outer = np.array([groups[w] for w in starts])[board]
    by_family = partition(np.unique(s.families[part]),5,"grade-screen")
    family = np.array([by_family.get(x,-1) for x in s.families])
    vals = dict(gemini=f["gemini_cos"],grade=signals["grade"],mobile=fixed,
                mixed=np.zeros_like(fixed))
    counts = np.zeros(len(part),int)
    for i in range(5):
        for j in range(5):
            train = part & (family!=i) & (outer!=j)
            test = part & (family==i) & (outer==j)
            assert not set(s.families[train]) & set(s.families[test])
            assert not set(board[train]) & set(board[test])
            params = fit(["mobile",*GRADES],feats,p.mask,train,s.targets & train[:,None])
            val = combine(feats,params)
            vals["mixed"][test] = val[test]
            counts[test]+=1
    assert np.array_equal(counts,part.astype(int))
    data = summary(s,vals,part,board,[("mixed","mobile"),("grade","gemini")])
    gain = data["contrasts"]["mixed vs mobile"]["recall"]["byFamily"]["delta"]
    passed = meta["meanDigitMass"]>.98 and gain>=.005
    output.update(run=meta,results=data,passed=passed,
        selection="Continue if mean probability of the six digits exceeds 98% and adding the grade raises recall by at least 0.5 percentage points on development. The original base is fixed and only the four-variable combination is cross-fitted here.")
    print("screen",passed,gain,data["models"])


if __name__=="__main__":
    report=dict(code=digest(__file__),inputs=digest(OUT/"mobile-signals.json"))
    screen(Study(),report)
    (OUT/"grade-screen.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")
