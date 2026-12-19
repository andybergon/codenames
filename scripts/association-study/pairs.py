"""On two-word clues, learn a soft preference over pairs without requiring a shared sense."""
import json
import numpy as np
from scipy.special import softmax

from public_board import Study, OUT, bootstrap, digest, vectors, TERMS
from public_features import read_features
from association_graph import pair_features
from interpretation import combine, fit, load_lm, FLORIDA, LINKS, LM


def geometry(cards, mask, left, right, v):
    width = len(TERMS)
    keys = cards[:,left] * width + cards[:,right]
    pair, ids = np.unique(keys[mask],return_inverse=True)
    a, b = pair//width, pair%width
    lexical = pair_features(a,b)
    assoc = lexical["edinburgh"]+lexical["reverse"]+lexical["florida"]+lexical["floridaReverse"]
    concept = lexical["conceptnet"]+lexical["conceptnetShared"]+lexical["compound"]
    features = {}
    for key, x in [("cosine",np.einsum("nd,nd->n",v[a],v[b])),("human",assoc),("knowledge",concept)]:
        features[key] = np.zeros_like(keys,dtype="f")
        features[key][mask] = x[ids]
    return features


def main():
    s = Study()
    p = s.public
    features = read_features(p)
    features.update(load_lm(p))
    train = s.splits["train"]
    rows = np.flatnonzero(s.n==2)
    cards, visible = p.cards[rows], p.mask[rows]
    labels = s.targets[rows]
    i,j = np.triu_indices(visible.shape[1],1)
    valid = visible[:,i] & visible[:,j]
    target = labels[:,i] & labels[:,j]
    assert (target.sum(1)==1).all()
    g = geometry(cards,valid,i,j,vectors("gemini2"))
    sources = {"development":s.splits["development"][rows],"confirmation":s.splits["confirmation"][rows],
               "connector":s.splits["connector"][rows]}
    out = dict(training=int(train[rows].sum()),code=digest(__file__),
               inference="Enumerate all visible pairs. Select top two marginal inclusion probabilities, soft preferences only.",
               results={})
    for key,names in [("links",["gemini_cos",*LINKS]),("language",["gemini_cos",*LINKS,*FLORIDA,*LM])]:
        z = combine(features,fit(names,features,p.mask,train,s.targets))[rows]
        # With independent pair log-scores a+b, marginal ranking cannot change.
        x = z[:,i]+z[:,j]
        delta = np.abs(z[:,i]-z[:,j])
        g.update(additive=x, disparity=delta, mismatch=delta*g["cosine"],
                 strength=x*g["cosine"], residual=g["cosine"]-
                 features["gemini_cos"][rows][:,i]*features["gemini_cos"][rows][:,j])
        scores = {"independent":x}
        for rule, fields in [("similar",["additive","cosine"]), ("context",list(g))]:
            params = fit(fields,g,valid,train[rows],target,ridge=50)
            scores[rule] = combine(g,params)
        summaries = out["results"][key] = {}
        for rule, logit in scores.items():
            w = softmax(np.where(valid,logit,-np.inf),axis=1)
            marginal = np.zeros_like(z)
            for k in range(visible.shape[1]):
                marginal[:,k] = w[:,(i==k)|(j==k)].sum(1)
            np.testing.assert_allclose(marginal.sum(1),2)
            predicted = np.argsort(-marginal,axis=1,kind="stable")[:,:2]
            hits = np.take_along_axis(labels,predicted,1).mean(1)
            if rule=="independent":
                direct = np.argsort(-np.where(visible,z,-np.inf),axis=1,kind="stable")[:,:2]
                np.testing.assert_array_equal(predicted,direct)
                reference = hits
            summary = summaries[rule] = {}
            for group,mask in sources.items():
                sample = hits[mask]
                record = summary[group] = dict(n=len(sample),recall=round(float(sample.mean()),6),
                                              exact=round(float((sample==1).mean()),6))
                if rule!="independent":
                    diff = (hits-reference)[mask]
                    record["byFamily"] = bootstrap(diff,s.families[rows][mask])
                    record["byBoard"] = bootstrap(diff,s.boards[rows][mask])
            print(key,rule,{k:v["recall"] for k,v in summary.items()})
    (OUT/"pair-study.json").write_text(json.dumps(out,indent=2)+"\n")


if __name__ == "__main__":
    main()
