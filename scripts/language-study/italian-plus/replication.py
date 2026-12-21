"""Check the two uses of 30k and the marginal benefit of Padova on fresh boards."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import subprocess

from batch import CACHE, DOC, HERE, load, fingerprint
from compare import LOCK, duel_entry, save
from geometry import write, sha


DESIGN = DOC/"replication-plan.json"
SPEC = load(DESIGN)
A, Z = SPEC["boards"]
ROOT = CACHE/"replication"
POLICIES = ROOT/"policies.json"
FILES = ["frozen.mjs","engines.mjs","run.mjs"]


def path(a,p,b):
    return ROOT/f"{a}-{b}-{p}.json"


def checked(_,a,p,b):
    obj = load(path(a,p,b))
    meta = obj["meta"]
    assert meta == dict(blue=a,red=b,first=A,n=Z-A+1,task=p,
        scripts=[LOCK["inputs"][f] for f in FILES],
        spec=[LOCK["policies"][k] for k in (a,b)])
    assert [r["board"] for r in obj["rows"]]==list(range(A,Z+1))
    for r in obj["rows"]:
        assert r["reason"] in ("agents","assassin")
        assert r["turns"]==r["blue"]["turns"]+r["red"]["turns"]
        if r["reason"]=="assassin":
            assert r["vet"]==1 and not r[r["winner"]]["vet"]
        if p!="same":
            assert r["early"]==r["forced"]==0
    return obj


def simulate(task):
    a,p,b = task
    out = path(a,p,b)
    if not out.exists():
        cmd = ["node",str(HERE/"run.mjs"),str(POLICIES),a,b,p,str(A),str(Z-A+1),str(out)]
        subprocess.run(cmd,check=True,stdout=subprocess.DEVNULL)
    checked("duels",a,p,b)
    print("verified",a,b,p,flush=True)


def report():
    assert fingerprint()==LOCK["inputs"]
    out = {}
    for key,other,partners in SPEC["matches"]:
        panels = [(p,[p]) for p in partners]
        if len(partners)>1:
            panels += [("transfer",partners)]
        out[key+" vs "+other] = {lbl:duel_entry(key,players,other,checked) for lbl,players in panels}
    return dict(design=sha(DESIGN.read_bytes()), matches=out,
                note="Each controlCorrect value refers to the second of the two named strategies.")


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--workers",type=int,default=2,choices=[1,2,3])
    p.add_argument("--check",action="store_true")
    args=p.parse_args()
    if not args.check:
        from audit import verify_inputs
        verify_inputs()
        ROOT.mkdir(exist_ok=True,parents=True)
        write(POLICIES,json.dumps(LOCK["policies"],sort_keys=True).encode())
        write(ROOT/DESIGN.name,DESIGN.read_bytes())
        tasks = [(blue,p,red) for a,b,players in SPEC["matches"] for p in players
                 for blue,red in [(a,b),(b,a)]]
        assert len(tasks)==len(set(tasks))
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            list(pool.map(simulate,tasks))
    save("replication",report())
