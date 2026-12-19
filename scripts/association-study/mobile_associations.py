"""Directional associations, overlap and controls using only public words."""
import json
from types import SimpleNamespace
import numpy as np
from scipy import sparse
from generalization import opening_groups, partition
from interpretation import FLORIDA, LINKS, LM, combine, fit, load_lm
from public_board import ROOT, OUT, TERMS, INDEX, DATA, Study, average, bootstrap, digest, vectors
from public_features import read_features, expand_features, public_pairs
from residual import projection

DEST = ROOT / "mobile"
N = 30_000
PRESETS = ("free", "link")
DIRECT = [k+field for k in PRESETS for field in ("Forward","Prior","Reverse")]
OVERLAP = [k+"Overlap" for k in PRESETS]
GOOGLE = ["gemini_cos", "gemma_cos"]
LEXICAL = [*LINKS, *FLORIDA]
# One comparison of two prompts plus shared concepts, with fixed controls.
RECIPES = {
    "links16": (["gemini_cos",*LINKS],"gemini"),
    "fullWords": (["gemini_cos",*LEXICAL,*LM],"gemini"),
    "localLinks16": (["gemma_cos",*LINKS],"gemma"),
    "twoModels": ([*GOOGLE,*LEXICAL],"gemini"),
    "tokenOnly": ([*LEXICAL,*DIRECT,*OVERLAP],None),
    "nextToken": ([*GOOGLE,*LEXICAL,*DIRECT],"gemini"),
    "mobile": ([*GOOGLE,*LEXICAL,*DIRECT,*OVERLAP],"gemini"),
    "local": (["gemma_cos",*LEXICAL,*DIRECT,*OVERLAP],"gemma"),
}
CONTRASTS = {"mobile":["gemini","links16","twoModels","nextToken","fullWords"],
             "nextToken":["gemini","links16","twoModels","fullWords"],
             "local":["gemma","localLinks16","gemini"],"tokenOnly":["gemini"]}
METRICS = ("recall","multi","firstAgreement","avoid")


def core_ids():
    words = json.loads((ROOT / "owner/manifest.json").read_text())["words"]
    # This explicit order makes a tie independent of the order of the board.
    return np.array([INDEX[w] for w in sorted(t.lower() for t in words)])


class Associations:
    def __init__(self,key):
        self.key = key
        path = DEST / (key+".npz")
        self.info = json.loads(path.with_suffix(".json").read_text())
        assert self.info["hash"] == digest(path) and self.info["inputs"] == DATA["inputHash"]
        assert self.info["code"] == digest(__file__.replace("mobile_associations.py","association-tokens.py"))
        with np.load(path) as a:
            cues, cards = a["cues"], a["cards"]
            self.fwd, self.rev = a["forward"], a["reverse"]
            logits, neighbors = a["weights"][:-1], a["neighbors"][:-1]
        assert np.array_equal(cues[:N],np.arange(N)) and (neighbors<N).all()
        self.cuepos = np.full(len(TERMS),-1,int)
        self.cardpos = self.cuepos.copy()
        self.cuepos[cues] = np.arange(len(cues))
        self.cardpos[cards] = np.arange(len(cards))
        # Compare high-probability completions. A cue cannot be its own bridge.
        x = np.exp(.3*(logits - logits.max(axis=1,keepdims=True)))
        x[neighbors==cues[:,None]] = 0
        x /= np.linalg.norm(x,axis=1,keepdims=True)
        self.profiles = sparse.csr_matrix((x.ravel(),neighbors.ravel(),
                  np.arange(len(cues)+1)*x.shape[1]),shape=(len(cues),N))
        self.profiles.eliminate_zeros()
        self.profiles.sort_indices()

    def values(self,clues,words,*,grid=False):
        a,b = self.cuepos[clues],self.cardpos[words]
        c = self.cuepos[words]
        assert min(a.min(),b.min(),c.min())>=0
        if grid:
            overlap = (self.profiles[a] @ self.profiles[c].T).toarray()
            a,b = a[:,None],b[None,:]
        else:
            assert len(a)==len(b)
            overlap = np.empty(len(a),"f")
            for part in np.array_split(np.arange(len(a)),1+len(a)//4096):
                overlap[part] = self.profiles[a[part]].multiply(self.profiles[c[part]]).sum(1).A1
        return {self.key+"Forward":self.fwd[a,b], self.key+"Prior":self.fwd[-1,b],
                self.key+"Reverse":self.rev[b,a]-self.rev[-1,a],
                self.key+"Overlap":np.sqrt(np.maximum(overlap,0))}


def features_for(public):
    f = read_features(public)
    f.update(load_lm(public))
    clues,words,_ = public_pairs(public)
    for k in PRESETS:
        f.update(expand_features(public,Associations(k).values(clues,words)))
    return f


def estimate(p, feats, banks, train, labels, recipe):
    context = SimpleNamespace(public=p,splits={"train":train})
    fields, model = RECIPES[recipe]
    coefficients = fit(fields,feats,p.mask,train,labels)
    logits = combine(feats,coefficients)
    matrices = None
    if model:
        x = banks[model]
        left,right = projection(context,x,logits,labels,keep=16)
        u,v = x@left,x@right
        logits += .05*np.einsum("nd,nkd->nk",u[p.clues],v[p.cards])
        matrices = u,v
    return logits,coefficients,matrices


def params(s,feats,banks,train):
    labels = s.targets & train[:,None]
    return {key:estimate(s.public,feats,banks,train,labels,key)[0] for key in RECIPES}


def table(measures,rows,families,boards,cc=False):
    selected = list(METRICS) if cc else ["recall","multi"]
    data = {"turns":int(rows.sum()),"models":{},"contrasts":{}}
    for model,d in measures.items():
        data["models"][model] = average({k:d[k] for k in selected},rows)
    for m,controls in CONTRASTS.items():
        for base in controls:
            effects = data["contrasts"][m+" vs "+base] = {}
            for k in (selected if base in ("gemini","gemma") else ["recall"]):
                a = (measures[m][k]-measures[base][k])[rows]
                effects[k] = {"byFamily":bootstrap(a,families[rows]),"byBoard":bootstrap(a,boards[rows])}
    return data


def main():
    s = Study()
    p = s.public
    cc = s.splits["allCC"]
    f = features_for(p)
    banks = {k:vectors(k+"2") for k in ("gemma","gemini")}
    by_board,starts,_ = opening_groups(s)
    groups = partition(starts,5,"opening")
    opening_fold = np.array([groups[w] for w in starts])[by_board]
    raw = {"gemini":f["gemini_cos"], "gemma":f["gemma_cos"]}
    original = {**raw,**params(s,f,banks,s.splits["train"])}
    train=s.splits["train"]
    masked=s.targets.copy()
    masked[~train] = ~masked[~train]
    for key in ("mobile","local","nextToken"):
        changed = estimate(p,f,banks,train,masked,key)[0]
        assert np.array_equal(original[key],changed), key
    measures = {k:s.measures(v) for k,v in original.items()}
    report = dict(scripts={name:digest(__file__.replace("mobile_associations.py",name)) for name in
        ("association-tokens.py","mobile_associations.py","interpretation.py","residual.py","public_features.py")},
        inputs=DATA["inputHash"],recipes=RECIPES,
        promptRuns={k:json.loads((DEST/(k+".json")).read_text()) for k in PRESETS},
        firstToken="The first subword can conflate words. Its probability is different from the probability of the whole word.",
        overlap="Square root of cosine between weighted top 256 one-token completions within a fixed bank. Exclude self.",
        primary="Mobile minus links16 on crossed family and opening partitions. Reused data. Intervals per contrast are nominal.",
        labelCheck="Inverting all labels outside the training partition left the mobile, local and next-token scores unchanged.",
        results={})
    for key in ("confirmation","connector","strategy"):
        report["results"][key] = table(measures,s.splits[key],s.families,s.boards,key=="confirmation")
    for key in ("mobile","local"):
        np.save(DEST/(key+"-original.npy"),original[key])
    output = {k:np.zeros(p.mask.shape,dtype=float) for k in RECIPES}
    coverage = np.zeros(len(cc),int)
    for family in range(5):
        for start in range(5):
            test = cc & (opening_fold==start) & (s.folds==family)
            train = cc & (opening_fold!=start) & (s.folds!=family)
            for groups in (s.families,s.boards,by_board):
                assert not set(groups[test]).intersection(groups[train])
            for k,v in params(s,f,banks,train).items():
                output[k][test] = v[test]
            coverage[test] += 1
        print("Completed fold",family,flush=True)
    assert np.array_equal(coverage,cc.astype(int))
    measures = {k:s.measures(v) for k,v in {**raw,**output}.items()}
    report["results"]["openings"] = table(measures,cc,s.families,by_board,True)
    # All public CC boards fit the Core deck. Cues missing from the bank need
    # a separate embedding. Simulate both fallback choices on all 25 fits.
    assert np.isin(p.cards[cc][p.mask[cc]], core_ids()).all()
    cached = p.clues<N
    report["serving"] = {}
    for key,base_model in [("mobile","gemini"),("local","gemma")]:
        for fallback in ("bge",base_model):
            scores = f[fallback+"_cos"]
            used = np.where(cached[:,None],output[key],scores)
            rate = s.measures(used)
            reference = s.measures(scores)
            report["serving"][key+" with "+fallback] = dict(
                turns=int(cc.sum()),hits=int((cc&cached).sum()),fallback=int((cc&~cached).sum()),
                reference=average(reference,cc),table=average(rate,cc),
                byFamily=bootstrap((rate["recall"]-reference["recall"])[cc],s.families[cc]),
                onHits=average(rate,cc&cached),onMisses=average(rate,cc&~cached))
    base = json.loads((OUT/"combination.json").read_text())["results"]
    for key in ("openings","connector","strategy"):
        results = report["results"][key]["models"]
        for model,ref in [("links16","Rank 16"),("localLinks16","Local links + rank16"),
                          ("fullWords","LM + links + rank16")]:
            assert results[model]["recall"] == base[key]["models"][ref]["recall"]
        print(key,{k:r["recall"] for k,r in results.items()})
    (OUT/"mobile-signals.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")


if __name__=="__main__":
    main()
