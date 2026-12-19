"""Frozen predictors and shared features for additional association tests."""
from pathlib import Path
import csv
import json
import numpy as np
from scipy import sparse
from types import SimpleNamespace
from generalization import opening_groups, partition
from interpretation import combine, fit
from mobile_associations import RECIPES, features_for
from public_board import OUT, TERMS, Study, average, bootstrap, digest, vectors
from public_features import public_pairs
from residual import projection
from transfer_inputs import DIR, FILES, REVISION, clean

NEW=["r123","r123Reverse","r123Shared"]
BASES=["local","mobile"]


def verify_files():
    meta=json.loads((DIR/"inputs.json").read_text())
    assert meta["protocol"]==digest(OUT/"transfer-clues-protocol.json")
    assert meta["script"]==digest(Path(__file__).with_name("transfer_inputs.py"))
    assert meta["source"]==REVISION and meta["inputs"]==FILES
    assert all(v==digest(DIR/k) for k,v in meta["files"].items())
    return meta


def norms(terms):
    # This is the study authors' R123 model input, not participant data.
    # Retain off-deck neighbor columns when measuring shared associations.
    index={t.replace(" ","_"):i for i,t in enumerate(terms)}
    assert len(index)==len(terms)
    names=index.copy()
    rows,cols,weights=[],[],[]
    with (DIR/"r123.csv").open(newline="",encoding="utf-8-sig") as file:
        for record in csv.DictReader(file):
            a=clean(record["cue"]).replace(" ","_")
            b=clean(record["response"]).replace(" ","_")
            strength=float(record["R123.Strength"])
            if a not in index or strength==0 or a==b:
                continue
            assert 0<strength<=1
            rows.append(index[a])
            cols.append(names.setdefault(b,len(names)))
            weights.append(100*strength)
    result=sparse.csr_matrix((np.array(weights,"f"),(rows,cols)),shape=(len(index),len(names)))
    result.sum_duplicates()
    return result


def signals(a,b,mat,key,reverse):
    # Same log scaling and vocabulary-based hub correction as in association_graph.
    out={key:np.log1p(mat[a,b].A1)}
    if reverse:
        out[reverse]=np.log1p(mat[b,a].A1)
    g=mat.copy()
    degree=g[:30000].getnnz(axis=0)
    g.data=np.log1p(g.data)/(1+degree[g.indices])**.25
    lengths=np.sqrt(g.power(2).sum(1).A1)
    product=np.empty(len(a),"f")
    for start in range(0,len(a),4096):
        sl=slice(start,start+4096)
        product[sl]=g[a[sl]].multiply(g[b[sl]]).sum(1).A1
    out[key+"Shared"]=np.sqrt(product/np.maximum(lengths[a]*lengths[b],1e-8))
    return out


def train_features(s,swow):
    p=s.public
    a,b,expand=public_pairs(p)
    features=features_for(p)
    for k,data in signals(a,b,swow,"r123","r123Reverse").items():
        features[k]=np.zeros(p.mask.shape,dtype="f")
        features[k][p.mask]=data[expand]
    banks={k:vectors(k+"2") for k in ("gemma","gemini")}
    return features,banks


def model(s,features,banks,train,recipe,extra):
    fields,base=RECIPES[recipe]
    p=s.public
    y=s.targets & train[:,None]
    coefficients=fit([*fields,*(NEW if extra else [])],features,p.mask,train,y)
    logits=combine(features,coefficients)
    left,right=projection(SimpleNamespace(public=p,splits={"train":train}),banks[base],logits,y)
    return dict(coefficients=coefficients,base=base,left=left,right=right)


def predict(fitted,features,banks,clues,words):
    vectors=banks[fitted["base"]]
    a,b=vectors@fitted["left"],vectors@fitted["right"]
    z=combine(features,fitted["coefficients"])
    return z+.05*np.einsum("nd,nkd->nk",a[clues],b[words])


def compare(outcomes,rows,clusters,pairs):
    stats={k:average(v,rows) for k,v in outcomes.items()}
    effects={}
    for new,base in pairs:
        compare=new+" vs "+base
        effects[compare]={}
        for key in outcomes[new]:
            x=outcomes[new][key]-outcomes[base][key]
            if not np.isfinite(x[rows]).any():
                continue
            effects[compare][key]={k:bootstrap(x[rows],labels[rows])
                for k,labels in clusters.items()}
    return dict(n=int(rows.sum()),means=stats,paired=effects)


def main():
    meta=verify_files()
    s=Study()
    p=s.public
    cc=s.splits["allCC"]
    extra=json.loads((DIR/"words.json").read_text())["extra"]
    swow=norms(TERMS+extra)
    sparse.save_npz(DIR/"r123.npz",swow)
    features,banks=train_features(s,swow)
    board,starts,_=opening_groups(s)
    groups=partition(starts,5,"opening")
    bfold=np.array([groups[w] for w in starts])[board]
    m=json.loads((OUT/"mobile-signals.json").read_text())
    outputs={k:features[k+"_cos"] for k in banks}
    outputs.update({k+suf:np.zeros_like(p.cards,dtype="d") for k in BASES for suf in ("","Norms")})
    configs={}
    count=np.zeros_like(s.folds)
    for fold in [*range(25),-1]:
        a,b=divmod(fold,5)
        train=cc & (s.folds!=a)&(bfold!=b) if fold>=0 else s.splits["train"]
        test=cc & (s.folds==a)&(bfold==b) if fold>=0 else ~cc
        if fold>=0:
            for keys in (s.families,s.boards,board):
                assert not set(keys[train])&set(keys[test])
        count[test]+=1
        for key in BASES:
            for add in (False,True):
                name=key+("Norms" if add else "")
                fit_info=model(s,features,banks,train,key,add)
                scores=predict(fit_info,features,banks,p.clues,p.cards)
                outputs[name][test]=scores[test]
                if fold<0:
                    configs[name]=fit_info
                    if not add:
                        reference=DIR.parent/"mobile"/(key+"-original.npy")
                        assert np.allclose(scores,np.load(reference),atol=1e-6)
        if fold%5==4:
            print("Completed fold",fold,flush=True)
    assert (count==1).all()
    measures={k:s.measures(v) for k,v in outputs.items()}
    results={}
    for name in ("openings","connector","strategy"):
        use=cc if name=="openings" else s.splits[name]
        for k in [*BASES,*banks]:
            assert average(measures[k],use)["recall"]==m["results"][name]["models"][k]["recall"]
        keys=("recall","multi","firstAgreement","avoid") if name=="openings" else ("recall","multi")
        results[name]=compare({k:{field:v[field] for field in keys} for k,v in measures.items()},
            use,{"family":s.families,"board":board if name=="openings" else s.boards},
            [(k+"Norms",k) for k in BASES]+[("localNorms","gemma"),("mobileNorms","gemini")])
        print(name,{k:v["recall"] for k,v in results[name]["means"].items()})
    payload={}
    for k,c in configs.items():
        for key in ("left","right"):
            payload[k+key]=c[key]
        payload[k+"coefficients"]=np.array(json.dumps(c["coefficients"]))
        payload[k+"base"]=np.array(c["base"])
    np.savez(DIR/"models.npz",**payload)
    info=dict(protocol=meta["protocol"],inputs=meta["inputs"]["exp1/model_input/swow_strengths.csv"],
              weights=digest(DIR/"models.npz"),sparse=digest(DIR/"r123.npz"),edges=swow.nnz,
              source=digest(OUT/"mobile-signals.json"),fields=NEW,
              scripts={"transfer_models.py":digest(__file__),
                       "transfer_inputs.py":digest(Path(__file__).with_name("transfer_inputs.py"))},
              scope="Three new associations from the R123 matrix. Public-board pair scores only. Prior fixtures and crossed splits are reused. The graph helped design Connector, so its gains there need separate validation.",
              results=results)
    (OUT/"extra-associations.json").write_text(json.dumps(info,indent=2,allow_nan=False)+"\n")


if __name__=="__main__":
    main()
