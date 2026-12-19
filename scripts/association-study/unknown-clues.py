"""What can a cheap BGE-only guesser do with unknown clues?

Build card vectors using the fixed 30k English bank only. The label-free fit
never sees a clue outside that bank. The query vector still has to be embedded
by BGE. The comparison with a held-out teacher measures remaining headroom.
"""
import json
import numpy as np
from public_board import Study, TERMS, ROOT, OUT, DATA, average, bootstrap, digest, vectors
from public_features import read_features
from mobile_associations import core_ids
from generalization import opening_groups


def student(x, cards, teachers):
    bank = x[:30000].astype(float)
    native = x[cards].T.astype(float)
    y = bank@native
    scaled = []
    for t in teachers:
        target = t[:30000]@t[cards].T
        scaled.append((target-target.mean())*(y.std()/target.std()))
    z = np.mean(scaled,axis=0)
    # Pull each column toward the corresponding BGE card. The penalty is
    # one half the average eigenvalue of the fixed bank's Gram matrix.
    gram = bank.T@bank
    ridge = np.trace(gram)/len(gram)*.5
    linear = np.linalg.solve(gram+.01*ridge*np.eye(len(gram)),bank.T@z)
    shrunk = native+np.linalg.solve(gram+ridge*np.eye(len(gram)),bank.T@(z-y))
    scale = np.max(np.abs(shrunk),axis=0).astype("f")/127
    quantized = np.rint(shrunk/scale).clip(-127,127).astype(np.int8)
    return dict(linear=linear,regularized=shrunk,q8=quantized*scale),scale,quantized


def compare(s, scores, use, groups):
    effects = {}
    metrics = {k:s.measures(v) for k,v in scores.items()}
    for k,m in metrics.items():
        delta = (m["recall"]-metrics["bge"]["recall"])[use]
        effects[k] = dict(metrics=average({f:m[f] for f in ("recall","multi","firstAgreement","avoid")},use),
            family=bootstrap(delta,s.families[use]), board=bootstrap(delta,groups[use]))
    return effects


def main():
    s = Study()
    p = s.public
    cc = s.splits["allCC"]
    absent = p.clues>=30000
    ids = core_ids()
    lookup = np.full(len(TERMS), -1, int)
    lookup[ids] = np.arange(len(ids))
    columns = lookup[p.cards]
    assert (columns[cc[:,None]&p.mask]>=0).all()
    z = read_features(p)
    x = vectors("bge-small")
    cloud = vectors("gemini2")
    local = vectors("gemma2")
    assert x.shape[1]==384 and len(ids)==400
    common = dict(bge=z["bge_cos"],gemma=z["gemma_cos"],gemini=z["gemini_cos"])
    test,_,_ = opening_groups(s)
    scores = dict(common)
    for label,teachers in [("local",[local]),("mixed",[local,cloud])]:
        estimates,scales,q = student(x,ids,teachers)
        for key,matrix in estimates.items():
            raw = x[p.clues]@matrix
            scores[label+"-"+key] = np.take_along_axis(raw,columns,axis=1)
        if label=="mixed":
            path = ROOT/"mobile"/"fallback.bin"
            path.write_bytes(scales.astype("<f4").tobytes()+q.T.copy().tobytes())
            table = np.fromfile(path,dtype="i1",offset=len(ids)*4).reshape(len(ids),384)
            original = np.fromfile(path,dtype="<f4",count=len(ids))
            assert np.array_equal(table.T*original,estimates["q8"])
    # The nearest-clue control uses the same fixed teacher scores. No list
    # of evaluation clue spellings or target identities enters the fallback.
    keep = np.unique(p.clues[cc&absent])
    ny = np.zeros((len(TERMS),400),"f")
    teacher = (cloud[:30000]@cloud[ids].T + local[:30000]@local[ids].T)*.5
    for part in np.array_split(keep,8):
        sim = x[part]@x[:30000].T
        index = np.argpartition(-sim,8,axis=1)[:,:8]
        top = np.take_along_axis(sim,index,axis=1)
        weights = np.exp(20*(top-top.max(axis=1,keepdims=True)))
        ny[part] = np.einsum("nk,nkd->nd",weights/weights.sum(1,keepdims=True),teacher[index])
    scores["nearestEight"] = np.take_along_axis(ny[p.clues],columns,axis=1)
    report = dict(code=digest(__file__), input=DATA["inputHash"], hash=digest(path),
         sizes=dict(q8=path.stat().st_size, words=len(ids),dimensions=384),
         design="Compare raw BGE on clues outside the bank with a linear projection of 30k teacher scores into the BGE basis. Primary is mixed-q8. Local uses only Gemma. Neither projection uses game labels. NearestEight uses BGE to retrieve eight bank cues and average their mixed teacher scores.",
         limits="Core only. Float32 BGE input replay. The guesser still has to embed the clue. No conclusions about human games or clues found in the table.",
         results={})
    for key in ["allCC","development","confirmation"]:
        use = s.splits[key]&absent
        report["results"][key] = dict(turns=int(use.sum()),distinct=len(np.unique(p.clues[use])),
            comparisons=compare(s,scores,use,test))
        print(key, {k:v["metrics"]["recall"] for k,v in report["results"][key]["comparisons"].items()})
    # Audit without tuning the mixed variant on any of these results.
    assert report["results"]["allCC"]["turns"]==606
    (OUT/"unknown-clues.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")


if __name__=="__main__":
    main()
