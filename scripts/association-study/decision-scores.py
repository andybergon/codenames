"""Private predictions for a nested test of calibrated stop decisions.

The ordinary outer predictions hold out the clue family and the starting board.
For threshold calibration the evaluated row must be absent a second time. Reuse
each of the 10 x 10 doubly excluded fits for its four symmetric inner samples.
"""
from itertools import combinations
import json
from pathlib import Path
import subprocess

import numpy as np
from generalization import opening_groups, partition
from mobile_associations import DEST, estimate, features_for
from public_board import OUT, TERMS, Study, digest, vectors


def original(s, ids):
    p = s.public
    queries = [dict(clue=TERMS[p.clues[i]], number=int(s.n[i]),
                    words=[TERMS[j] for j in p.cards[i, p.mask[i]]]) for i in ids]
    path = Path(__file__).with_name("compact-replay.mjs")
    output = subprocess.check_output(["node", str(path)], input=json.dumps(queries).encode())
    rows = json.loads(output)["report"]
    order = np.zeros_like(p.cards)
    lengths = np.zeros(len(s.n), dtype=int)
    assert len(rows)==len(ids)
    for i, row in zip(ids,rows,strict=True):
        sequence, planned = row["orders"]["v1"], row["picks"]["v1"]
        assert planned == sequence[:len(planned)] and len(sequence)==s.n[i]
        order[i,:s.n[i]] = sequence
        lengths[i] = len(planned)
    return order, lengths


def main():
    s=Study()
    p=s.public
    sample=s.splits["allCC"]
    ids=np.flatnonzero(sample)
    order,lengths=original(s,ids)
    f = features_for(p)
    banks = {k:vectors(k+"2") for k in ("gemma","gemini")}
    by_board,starts,_=opening_groups(s)
    groups=partition(starts,5,"opening")
    bfold=np.array([groups[w] for w in starts])[by_board]
    fold=s.folds*5+bfold
    fold[~sample]=-1
    outer=np.zeros_like(p.cards,dtype=float)
    inner=np.full((25,*p.mask.shape),np.nan,dtype="f")
    seen=np.zeros_like(fold)
    def predict(train,test):
        for g in (s.families,by_board,s.boards):
            assert not set(g[train]) & set(g[test])
        return estimate(p,f,banks,train,s.targets & train[:,None],"mobile")[0]
    for k in range(25):
        fam,board=divmod(k,5)
        train=sample & (s.folds!=fam) & (bfold!=board)
        test=fold==k
        assert test.any()
        outer[test]=predict(train,test)[test]
        seen[test]+=1
    assert np.array_equal(seen,sample.astype(int))
    reference=json.loads((OUT/"mobile-signals.json").read_text())
    actual=s.measures(outer)["recall"][sample].mean()
    assert abs(actual-reference["results"]["openings"]["models"]["mobile"]["recall"])<1e-6
    print("Outer predictions match prior replay",flush=True)
    for families in combinations(range(5),2):
        exclude_family=np.isin(s.folds,families)
        for boards in combinations(range(5),2):
            exclude_board=np.isin(bfold,boards)
            train=sample & ~exclude_family & ~exclude_board
            test=sample & exclude_family & exclude_board
            z=predict(train,test)
            for fi in (0,1):
                for bi in (0,1):
                    exclude=5*families[fi]+boards[bi]
                    validation=5*families[1-fi]+boards[1-bi]
                    assert not (train & (fold==exclude)).any()
                    keep=fold==validation
                    assert np.isnan(inner[exclude,keep]).all()
                    inner[exclude,keep]=z[keep]
        print("Inner pair",families,flush=True)
    for k in range(25):
        fam,board=divmod(k,5)
        train=sample & (s.folds!=fam) & (bfold!=board)
        assert np.isfinite(inner[k,train]).all() and np.isnan(inner[k,~train]).all()
    path=DEST/"decisions.npz"
    np.savez_compressed(path,base=order,lengths=lengths,outer=outer,inner=inner,fold=fold)
    files=["decision-scores.py","mobile_associations.py","compact-replay.mjs","generalization.py"]
    meta=dict(inputs=digest(OUT/"mobile-signals.json"),spec=digest(OUT/"decision-protocol.json"),
              predictionHash=digest(path),scripts={x:digest(Path(__file__).with_name(x)) for x in files})
    path.with_suffix(".json").write_text(json.dumps(meta,indent=2)+"\n")


if __name__=="__main__":
    main()
