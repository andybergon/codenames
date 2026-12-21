"""Independent, precomputed support variations. Isolate all files from the locked comparison."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import numpy as np
from batch import CACHE, DOC, HERE, READERS, load
from geometry import matrix, N, W, sha, write
from metrics import ratios, columns, measure_open, pool

EX = CACHE/"extension"
PLAN = load(DOC/"extension-plan.json")
PRIMARY = load(DOC/"selection.json")
BASE = PRIMARY["policies"]
# Downweight a noisy estimate and shrink it toward the original support.
# Off-top-48 scores and the original warning floor never change.
RECIPE = {
    "published": (0,0,1),
    "projection": (1,0,1),
    "tight": (1,0,.90),
    "learned": (1,.32,1),
    "strong": (1,.55,1),
    "mixed": (.6,.35,1),
    "response": (0,.32,1),
}


def candidate_banks():
    meta = load(EX/"fit.json")
    def table(tag):
        data = (EX/(tag+".bin")).read_bytes()
        assert sha(data)==meta["tables"][tag]
        return np.frombuffer(data,"<u2" if tag=="columns" else "<f4").reshape(N,48)
    i,j = np.arange(N)[:,None],table("columns")
    proxy = table("proxy")
    response = np.minimum(.8064,.33*np.log1p(table("human")*4))
    support = matrix("support")
    original = support[i,j]
    guard = matrix("warning")
    max_score = np.minimum(.8064,1.26*matrix("guess")[i,j] + .045)
    keep = np.ones_like(j,dtype=bool)
    exclusions = load(CACHE/"filters.json")["shape"]
    for column,ix in enumerate(exclusions):
        if ix:
            idx = np.array(ix)
            keep[idx] &= j[idx]!=column
    for name,(replace,coefficient,tail) in RECIPE.items():
        if name=="published":
            continue
        adjusted = original.copy()
        adjusted[10000:] += replace*(proxy[10000:]-original[10000:])
        adjusted += coefficient*(response-adjusted)
        adjusted[10000:] *= tail
        revised = np.minimum(adjusted,max_score)
        # Keep the same number of strong targets as the sparse 16-link index.
        top = np.argpartition(-revised,15,axis=1)[:,:16]
        allowed = np.zeros_like(keep)
        allowed[i,top] = True
        chosen = np.where(allowed, revised, np.minimum(original, revised))
        chosen = np.where(keep,chosen,original)
        if not coefficient:
            chosen[:10000]=original[:10000]
        if not replace:
            chosen[10000:]=original[10000:]
        s = support.copy()
        s[i,j]=chosen
        if not coefficient:
            assert np.array_equal(s[:10000],support[:10000])
        h = np.maximum(guard,s)
        assert np.isfinite(s).all() and np.all(h>=guard)
        write(EX/(name+"-support.bin"),s)
        write(EX/(name+"-warning.bin"),h)
        print(name,sha(s)[:12],int(np.count_nonzero(s!=support)),flush=True)


def contestants():
    result = {k:dict(bank="published",policy=BASE[k]) for k in PLAN["controls"]}
    for name in ("projection","tight","learned","strong","mixed"):
        result[name]=dict(bank=name,policy={"depth":30000})
    result["learned10"]=dict(bank="response",policy=BASE["control"])
    for name in ("projection","learned","strong"):
        result["guide-"+name]=dict(bank=name,policy={**BASE["fourWide"],"meaning":.4,"check":.5})
    return result


def scratch(tag):
    # The original runner resolves these paths from the working directory.
    # Give each variant a new private data root and read-only input links.
    cwd = (EX/("bank-"+tag)).resolve()
    root = cwd/CACHE
    root.mkdir(exist_ok=True,parents=True)
    links = {cwd/"public": Path("public"),
             cwd/".cache/benchmark-board-vectors": Path(".cache/benchmark-board-vectors")}
    for rel in ["filters.json","index","geometry.json","tail.u16","native.json",
                *[m+".f32mat" for m in ["guess","e5","gemma","mpnet","mini","operative",*READERS]]]:
        links[root/rel]=CACHE/rel
    for k in ("support","warning"):
        links[root/(k+".f32mat")]=(CACHE/(k+".f32mat") if tag=="published" else EX/(tag+"-"+k+".bin"))
    for dest,source in links.items():
        assert source.exists()
        if not dest.is_symlink():
            dest.symlink_to(source.resolve())
        assert dest.resolve()==source.resolve()
    return cwd


def execute(stage,part,workers):
    assert 1<=workers<=3
    configs = contestants() if stage=="development" else load(DOC/"extension-selection.json")["variants"]
    policies = EX/(stage+"-policies.json")
    write(policies,json.dumps({k:v["policy"] for k,v in configs.items()}, indent=2).encode())
    a,b = PLAN[stage+part]
    dirs = {v["bank"]:scratch(v["bank"]) for v in configs.values()}
    def simulate(job):
        key,p = job
        cwd = dirs[configs[key]["bank"]]
        dest = CACHE/(stage+"-"+key+"-"+p+".json")
        if not (cwd/dest).exists():
            args = ["node", str((HERE/"run.mjs").resolve()), str(policies.resolve()), key,key,p,
                    str(a), str(b-a+1), str(dest)]
            subprocess.run(args,cwd=cwd,check=True,stdout=subprocess.DEVNULL)
        obj = load(cwd/dest)
        assert obj["meta"]["spec"]==2*[configs[key]["policy"]]
        assert [x["board"] for x in obj["rows"]]==list(range(a,b+1))
        assert obj["meta"]["scripts"]==[PRIMARY["inputs"][f] for f in ("frozen.mjs","engines.mjs","run.mjs")]
        print("verified",stage,key,p,flush=True)
    players = ["open"] if part=="Openings" else (READERS[:2] if stage=="development" else READERS)+["same"]
    with ThreadPoolExecutor(max_workers=workers) as pool:
        list(pool.map(simulate,[(k,p) for p in players for k in configs]))


def data(stage,key,players,kind=None):
    tag = contestants()[key]["bank"]
    def rows(p):
        return load(EX/("bank-"+tag)/CACHE/(stage+"-"+key+"-"+p+".json"))["rows"]
    if kind:
        return measure_open(rows("open"),players,kind)
    return pool([columns([{k:v for k,v in row.items() if k not in ("board","winner","reason")} for row in rows(p)])
                 for p in players])


def development():
    scores = {}
    for k in contestants():
        out = {}
        line = []
        for name,kind,players in [("open","natural",READERS[:2]),("transfer",None,READERS[:2]),
                                  ("known",None,["same"])]:
            try:
                view = ratios(data("development",k,players,kind))
            except FileNotFoundError:
                break
            out[name]=view
            line.extend([view[m] for m in ["correct","second","wrong","neutral","vet"]])
        print(f"{k:<18}"," ".join(f"{n:.3f}" for n in line))
        scores[k]=out
    return scores


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("part",choices=["prepare","open","games","scores"])
    p.add_argument("--confirm",action="store_true")
    p.add_argument("--workers",type=int,default=2)
    a=p.parse_args()
    if a.part=="prepare":
        candidate_banks()
    elif a.part=="scores":
        development()
    else:
        execute("confirmation" if a.confirm else "development",
                "Openings" if a.part=="open" else "Games",a.workers)
