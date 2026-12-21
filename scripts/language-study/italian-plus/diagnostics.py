"""Localize the blind-panel result with paired subsets, without tuning on responses."""
import numpy as np
from batch import ARMS, DOC, READERS, load
from compare import checked, save
from metrics import ci, draws, measure_open
import panel


def paired(a,b,mask,field):
    v,w = a[field][mask],b[field][mask]
    if not len(v):
        return None
    diff = w-v
    return dict(control=v.mean(),candidate=w.mean(),change95=ci(diff.mean(),draws(len(v))@diff/len(v)))


def parts(rows,readers,before,after,kind):
    a=measure_open(rows[before],readers,kind)
    b=measure_open(rows[after],readers,kind)
    assert np.all(a["offered"]==1) and np.all(b["offered"]==1)
    if kind=="pair":
        assert np.all(a["twos"]==1) and np.all(b["twos"]==1)
    tail = b["tail"].astype(bool)
    n = len(tail)
    same = np.asarray([x[kind]["clue"]==y[kind]["clue"] and x[kind]["number"]==y[kind]["number"]
                       for x,y in zip(rows[before],rows[after],strict=True)])
    assert np.all(a["tail"]==0) and not (same & tail).any()
    cuts = {"additional":tail,"prefix":~tail}
    out = dict(unchanged=same.sum(),boards=n)
    for label,mask in cuts.items():
        fields = ["correct","first","number","wrong","neutral","vet"]
        if kind=="pair":
            fields+=["both","exact","weak"]
        out[label]=dict(boards=mask.sum(), changed=(mask & ~same).sum(),
                        **{k:paired(a,b,mask,k) for k in fields})
    assert np.isclose(sum(out[k]["boards"]*out[k]["correct"]["change95"][0] for k in cuts if out[k]["boards"]),
                      sum(b["correct"]-a["correct"]))
    return out


def evaluate():
    raw,log=panel.replay()
    published=load(DOC/"blind.json")
    for m in panel.MODELS:
        assert published["requests"]["execution"][m]["digest"]==log["execution"][m]["digest"]
    scored = {k:checked("openings",k)["rows"] for k in ARMS}
    panels = [("blind",raw,panel.MODELS),("outside",scored,READERS)]
    depth = [("control","wide"),("four","fourWide"),("human","wideHuman"),("fourHuman","all")]
    output = {"note":"Exploratory paired subsets defined by the clue selected at 30k. "
              "Both strategies are scored on the same board. Only the fixed pair holds the number at two. "
              "The subset is selected by the strategy, so this is not a causal estimate for any particular word."}
    for group,rows,readers in panels:
        output[group] = {kind:{a+" to "+b:parts(rows,readers,a,b,kind) for a,b in depth}
                         for kind in ("natural","pair")}
    return output


if __name__=="__main__":
    save("depth-diagnostics",evaluate())
