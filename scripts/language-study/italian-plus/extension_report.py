"""Pin and report the supplementary trials, preserving the original confirmation."""
import argparse
import json
from pathlib import Path
from extension import EX, DOC, PLAN, READERS, contestants, data, development
from batch import HERE, load, fingerprint
from geometry import write, sha
from compare import estimates, rounded, ratios

KEEP = PLAN["controls"] + ["projection","guide-projection","guide-learned"]
PAIR = [("control",k) for k in KEEP[1:]] + [("wide","projection"),("fourWide","guide-projection"),
         ("guide-projection","guide-learned"),("all","guide-learned")]


def pins():
    paths = [HERE/"extension.py",HERE/"learn.py",DOC/"selection.json",DOC/"extension-plan.json",EX/"fit.json"]
    paths += [EX/(tag+"-"+kind+".bin") for tag in ("projection","learned") for kind in ("support","warning")]
    assert load(DOC/"selection.json")["inputs"]==fingerprint()
    return {f.name:sha(f.read_bytes()) for f in paths}


def select():
    assert not list(EX.glob("bank-*/.cache/treats-language/italian-plus/confirmation-*.json"))
    rows = development()
    assert all(len(r)==3 for r in rows.values())
    lock = dict(inputs=pins(), learner=load(EX/"fit.json"), variants={k:contestants()[k] for k in KEEP},
        development=rows,
        decision=[
        "Retain the unmodified projection as the control for weaker semantic coverage in the last 20k.",
        "With Four, compare identical support guidance with and without a 32% contribution from fitted human associations. The policy has a separate penalty for likely passing.",
        "This modest weight tied the higher weight on opening hits and had lower observed Vet frequency over games with Italian SBERT. Its gain over the live baseline in openings is uncertain and it lost ground on one reader. This warrants a diagnostic, not promotion.",
        "The 55% weighting and the variants without Four did not improve consistently. No external decision-model answers were used."])
    write(DOC/"extension-selection.json",(json.dumps(rounded(lock),ensure_ascii=False,indent=2)+"\n").encode())


def report():
    lock = load(DOC/"extension-selection.json")
    assert pins()==lock["inputs"]
    out = dict(selection=sha((DOC/"extension-selection.json").read_bytes()))
    for label,kind,players in [("opening","natural",READERS),("pair","pair",READERS),
                               ("transfer",None,READERS),("known",None,["same"])]:
        fields = ["correct","second","multi","wrong","neutral","vet","tail"]
        if kind:
            fields += ["exact","weak"]
        else:
            fields += ["turns","early","rescue"]
        raw = {k:data("confirmation",k,players,kind) for k in KEEP}
        by = {p:{k:ratios(data("confirmation",k,[p],kind)) for k in KEEP} for p in players}
        scores = {k:ratios(v) for k,v in raw.items()}
        out[label] = dict(scores=scores,byReader=by,paired95=estimates(raw,PAIR,fields))
        print(label," ".join(k+"="+str(round(t["correct"],3)) for k,t in scores.items()))
    write(DOC/"extension.json",(json.dumps(rounded(out),indent=2)+"\n").encode())


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--select",action="store_true")
    args=p.parse_args()
    select() if args.select else report()
