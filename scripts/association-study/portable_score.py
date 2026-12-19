"""Private 30k decision bank and crossed fits with R123 associations.

Keep the older files for a paired comparison. All coefficients use targets in
the training fold only. This module never sees the outcomes of a guess.
"""
from importlib import import_module
from itertools import combinations
import json
from pathlib import Path
import numpy as np
from scipy import sparse
from decision_policy import encode
from generalization import opening_groups, partition
from mobile_associations import Associations, DEST, N, PRESETS, core_ids
from public_board import OUT, Study, TERMS, digest
from transfer_models import DIR, model, predict, train_features, verify_files

OUTPUT=DEST/"norms"
GRID=import_module("mobile-pack")


def build_bank(fit,swow,banks):
    core=core_ids()
    x=banks[fit["base"]]
    beta=fit["coefficients"]
    values=.05*((x[:N]@fit["left"])@(x[core]@fit["right"]).T)
    used=set()
    for name,v in banks.items():
        key=name+"_cos"
        values+=beta[key]*(v[:N]@v[core].T)
        used.add(key)
    for k,data in GRID.grid_lexical(core):
        values+=beta[k]*data
        used.add(k)
    for name in PRESETS:
        lm=Associations(name)
        for start in range(0,N,512):
            sl=slice(start,min(N,start+512))
            for k,v in lm.values(np.arange(N)[sl],core,grid=True).items():
                values[sl]+=beta[k]*v
                used.add(k)
    values+=beta["r123"]*np.log1p(swow[:N,core].toarray())
    values+=beta["r123Reverse"]*np.log1p(swow[core,:N].T.toarray())
    g=swow.copy()
    g.data=np.log1p(g.data)/(1+g[:N].getnnz(axis=0)[g.indices])**.25
    lengths=np.sqrt(g.power(2).sum(axis=1).A1)
    shared=(g[:N] @ g[core].T).toarray()
    shared/=np.maximum(1e-8,lengths[:N,None]*lengths[None,core])
    values+=beta["r123Shared"]*np.sqrt(shared)
    assert set(beta)==used|{"r123","r123Reverse","r123Shared"}
    assert values.shape==(N,400) and np.isfinite(values).all()
    return encode(values)


def main():
    verify_files()
    OUTPUT.mkdir(exist_ok=True,parents=True)
    spec=json.loads((OUT/"extra-associations.json").read_text())
    assert spec["sparse"]==digest(DIR/"r123.npz")
    s=Study()
    p=s.public
    cc=s.splits["allCC"]
    swow=sparse.load_npz(DIR/"r123.npz")
    features,banks=train_features(s,swow)
    def score(train,test):
        for g in (s.families,board,s.boards):
            assert not set(g[train])&set(g[test])
        fit=model(s,features,banks,train,"mobile",True)
        return predict(fit,features,banks,p.clues,p.cards)
    fit=model(s,features,banks,s.splits["train"],"mobile",True)
    with np.load(DIR/"models.npz") as archive:
        assert fit["coefficients"]==json.loads(archive["mobileNormscoefficients"].item())
        for field in ("left","right"):
            assert np.allclose(fit[field],archive["mobileNorms"+field])
    scores=predict(fit,features,banks,p.clues,p.cards)
    bank=build_bank(fit,swow,banks)
    bank.tofile(OUTPUT/"decision.bin")
    index=json.loads((DEST/"lookup.json").read_text())
    assert index==dict(clues=TERMS[:N],cards=[TERMS[i] for i in core_ids()])
    (OUTPUT/"lookup.json").write_bytes((DEST/"lookup.json").read_bytes())
    columns=np.full(len(TERMS),-1,int)
    columns[core_ids()]=np.arange(400)
    cached=cc & (p.clues<N)
    assert (columns[p.cards[cached][p.mask[cached]]]>=0).all()
    actual=bank[p.clues[cached,None],columns[p.cards[cached]]].astype(int)
    delta=np.abs(actual-encode(scores[cached]))[p.mask[cached]]
    assert delta.max()<=1
    print("Physical bank ready. Cells off by one rounding step:",np.count_nonzero(delta),flush=True)
    board,starts,_=opening_groups(s)
    groups=partition(starts,5,"opening")
    bf=np.array([groups[w] for w in starts])[board]
    fold=np.where(cc,s.folds*5+bf,-1)
    outer=np.zeros_like(p.cards,dtype=float)
    inner=np.full((25,*p.mask.shape),np.nan,dtype="f")
    for k in range(25):
        train=cc & (s.folds!=k//5) & (bf!=k%5)
        test=fold==k
        assert test.any()
        outer[test]=score(train,test)[test]
    actual=s.measures(outer)["recall"][cc].mean()
    assert abs(actual-spec["results"]["openings"]["means"]["mobileNorms"]["recall"])<1e-6
    print("Crossed recall reproduced",actual,flush=True)
    for ff in combinations(range(5),2):
        for of in combinations(range(5),2):
            a=np.isin(s.folds,ff)
            b=np.isin(bf,of)
            train=cc & ~a & ~b
            z=score(train,cc&a&b)
            for i in (0,1):
                for j in (0,1):
                    exclude=5*ff[i]+of[j]
                    hold=fold==5*ff[1-i]+of[1-j]
                    assert not (train&(fold==exclude)).any()
                    assert np.isnan(inner[exclude,hold]).all()
                    inner[exclude,hold]=z[hold]
        print("Excluded clue partitions",ff,flush=True)
    for k in range(25):
        active=cc & (s.folds!=k//5) & (bf!=k%5)
        assert np.isfinite(inner[k,active]).all() and np.isnan(inner[k,~active]).all()
    scores_file=OUTPUT/"scores.npz"
    np.savez_compressed(scores_file,one=scores,outer=outer,inner=inner,fold=fold)
    files=["portable_score.py","mobile-pack.py","decision_policy.py","transfer_models.py","mobile_associations.py"]
    meta=dict(inputs=digest(OUT/"extra-associations.json"),protocol=digest(OUT/"portable-protocol.json"),
              predictionHash=digest(scores_file),bank=digest(OUTPUT/"decision.bin"),
              roundingCells=int(np.count_nonzero(delta)),matchedCells=int(delta.size),
              scripts={x:digest(Path(__file__).with_name(x)) for x in files})
    (OUTPUT/"scores.json").write_text(json.dumps(meta,indent=2)+"\n")


if __name__=="__main__":
    main()
