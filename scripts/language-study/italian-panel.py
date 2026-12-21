"""Independent public-only Italian clue interpretation, with no board repeated in a request."""
import argparse
import json
import random

import numpy as np
from play_cli import ROOT, MODELS, projection, digest, encode, write_json
from english import run_cases
from english_scores import paired, average
from owner_scores import tally

DIR = ROOT / "it"
SEED = 22401
COUNT = 72


def source(arm):
    return json.loads((DIR/f"{arm}-10000-{SEED}-{COUNT}.json").read_bytes())


def prepare(arms):
    assert arms[0]=="e5" and len(set(arms))==len(arms)==3
    rows={a:source(a) for a in arms}
    seen, keys, cases = {}, [], []
    for position in range(len(arms)):
        for i in range(COUNT):
            board=SEED+i
            names=list(arms)
            random.Random(board*7181).shuffle(names)
            owner=names[position]
            row=rows[owner][i]
            assert row["board"]==board and row["cards"]==rows["e5"][i]["cards"]
            key=board,row["clue"],row["number"]
            if key not in seen:
                words=sorted(c["word"].lower() for c in row["cards"])
                random.Random(board*6151).shuffle(words)
                case=projection(dict(remaining=words,clue=row["clue"].lower(),number=row["number"]), "guess")
                assert set(case)=={"remaining","clue","number"}
                seen[key]=len(cases)
                cases.append(case)
            keys.append([i,owner,seen[key]])
    for start in range(0,len(cases),8):
        batch=cases[start:start+8]
        assert len({tuple(t["remaining"]) for t in batch})==len(batch)
    print("Unique Italian questions",len(cases),"from",len(keys),"openings")
    write_json(DIR/"panel.json",cases)
    write_json(DIR/"panel-map.json",dict(arms=arms,keys=keys))


def score(cases):
    config=json.loads((DIR/"panel-map.json").read_bytes())
    arms=config["arms"]
    ids={(i,a):k for i,a,k in config["keys"]}
    digest_id=digest(encode(cases).encode())
    raw={}
    out=dict(questions=len(cases),boards=COUNT,seed=SEED,inputs=digest_id,arms=arms,results={})
    for name in MODELS:
        rec=json.loads((DIR/("panel-"+name+".json")).read_bytes())
        assert rec["inputs"]==digest_id
        answers=rec["results"]
        raw[name]={}
        for a in arms:
            values=[]
            for i,row in enumerate(source(a)):
                k=ids[i,a]
                assert row["clue"].lower()==cases[k]["clue"] and row["number"]==cases[k]["number"]
                words=[c["word"].lower() for c in row["cards"] if c["layoutId"] in row["intended"]]
                offer=dict(number=row["number"],words=words,error=None)
                values.append(tally(row["cards"],offer,answers[k]))
            raw[name][a]={k:np.asarray([v[k] for v in values],dtype=float) for k in values[0]}
    raw["mean"]={a:{k:np.mean([raw[m][a][k] for m in MODELS],axis=0)
                    for k in raw["sol"][a]} for a in arms}
    for ref, methods in raw.items():
        out["results"][ref]={}
        for a, fields in methods.items():
            obj=dict(scores={k:average(v) for k,v in fields.items()},
                     differences={b:{k:paired(v,methods[b][k]) for k,v in fields.items()}
                                  for b in methods if b!=a})
            out["results"][ref][a]=obj
            print(ref,a,*[obj["scores"][k] for k in ["correct","first","wrong","neutral","vet","badRank"]],
                  obj["differences"].get("e5",{}).get("correct"))
    write_json(DIR/"panel-scores.json",out)


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("stage",choices=["prepare","run","score"])
    p.add_argument("--arms",nargs="+")
    p.add_argument("--model",choices=MODELS)
    p.add_argument("--live",action="store_true")
    args=p.parse_args()
    if args.stage=="prepare":
        prepare(args.arms)
    else:
        cases=json.loads((DIR/"panel.json").read_bytes())
        if args.stage=="run":
            record=run_cases(args.model,"guess",cases,args.live,language="Italian")
            write_json(DIR/("panel-"+args.model+".json"),record)
        else:
            score(cases)
