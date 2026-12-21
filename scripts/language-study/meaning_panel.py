"""Blind, subscription-only Italian opening evaluation. Defaults to offline replay."""
import argparse
import collections
import random
import subprocess
import json

import numpy as np
import play_cli as cli
from decision_metrics import tally, valid_guess
from meaning_study import ROOT, HERE, OUT, LOAD, SAVE, LOCK, PLAN, PRIOR, RESULT, STUDY, locked, sha

FIRST, LAST = PLAN["openings"]
SIZE = LAST-FIRST+1
LIMIT = PLAN["inference"]
MODELS = [k for k,v in cli.MODELS.items() if v in LIMIT["selectors"]]
BANK = ROOT / "meaning-requests"
assert [cli.MODELS[k] for k in MODELS] == LIMIT["selectors"] and cli.EFFORT == LIMIT["effort"]
assert LIMIT["maxMeteredUsd"] == 0 and LIMIT["batch"] == 8


def ready():
    arm = locked()
    games = LOAD(OUT/"meaning-games.json")
    assert games["candidate"]==arm and games["selection"]==sha(LOCK.read_bytes())
    assert all(games["gates"].values()), "Stop before live calls if the local gates fail"
    return arm


def openings(arm, build):
    path = ROOT / f"{arm}-10000-{FIRST}-{SIZE}.json"
    if build and not path.exists():
        subprocess.run(["node",str(HERE/"italian-openings.mjs"),arm,str(FIRST),str(SIZE),"10000"],check=True)
    return STUDY["SCORE"]["inputs"](arm,FIRST,SIZE,10000)


def project(rows):
    # Rotate assignment by board. The order of visible cards stays the same
    # across authors. Each distinct (board, clue, number) gets one answer.
    cases, keys, seen = [], {}, {}
    for position in range(len(rows)):
        for i in range(SIZE):
            board = FIRST+i
            arms = list(rows)
            random.Random(board*7181).shuffle(arms)
            owner = arms[position]
            row = rows[owner][i]
            assert row["board"]==board and row["cards"]==rows["e5"][i]["cards"]
            key = board, row["clue"].lower(), row["number"]
            if key not in seen:
                words = sorted(c["word"].lower() for c in row["cards"])
                assert len(words)==25 and len(set(words))==25
                random.Random(board*6151).shuffle(words)
                case = cli.projection(dict(remaining=words,clue=key[1],number=key[2]),"guess")
                assert set(case)=={"remaining","clue","number"}
                seen[key] = len(cases)
                cases.append(case)
            keys[owner,i] = seen[key]
    assert len(keys)==SIZE*len(rows)
    return cases, keys


def batches(cases):
    groups = [cases[i:i+LIMIT["batch"]] for i in range(0,len(cases),LIMIT["batch"])]
    assert len(groups) <= LIMIT["maxCallsPerSelector"]
    for batch in groups:
        assert len({tuple(sorted(x["remaining"])) for x in batch})==len(batch)
    return groups


def capacity():
    # Keep only the plan and the utilization percentages. Never record the
    # account name, keys, credits balance or billing information.
    with subprocess.Popen([cli.BINARY,"app-server"],env=cli.ENV,stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True) as p:
        def send(i,method,params):
            print(json.dumps({"jsonrpc":"2.0","id":i,"method":method,"params":params}),file=p.stdin,flush=True)
            for line in p.stdout:
                m = json.loads(line)
                if m.get("id")==i:
                    return m["result"]
            raise RuntimeError("No subscription status")
        try:
            send(1,"initialize",{"clientInfo":{"name":"treats_bench","version":"1"}})
            r = send(2,"account/rateLimits/read",{})["rateLimits"]
            assert r["planType"]=="pro"
            used = [r[k]["usedPercent"] for k in ("primary","secondary") if r.get(k)]
            assert used and all(0 <= v < 100-LIMIT["minimumReservePercent"] for v in used)
            return max(used)
        finally:
            p.terminate()


def collect(cases, live):
    groups = batches(cases)
    cli.BANK = BANK
    requests = {(m,i):cli.path_for(cli.identity(m,b,"guess","Italian")) for m in MODELS
                for i,b in enumerate(groups)}
    assert len(set(requests.values()))==len(requests)
    assert set(BANK.glob("*.json")) <= set(requests.values()), "Unrecognized request or CLI version change"
    assert not list(BANK.glob("*.stop")), "Investigate the interrupted request manually"
    if live:
        assert cli.VERSION == "codex-cli 0.179.0"
        BANK.mkdir(mode=0o700,parents=True,exist_ok=True)
    answers = collections.defaultdict(list)
    records = collections.defaultdict(list)
    for i, batch in enumerate(groups):
        for m in MODELS:
            path = requests[m,i]
            flag = path.with_suffix(".inflight")
            if live and not path.is_file():
                assert capacity() < 100-LIMIT["minimumReservePercent"]
                # If interrupted between billing and writing a result, never
                # issue that request again automatically.
                flag.touch(mode=0o600,exist_ok=False)
                rec = cli.invoke(m,batch,"guess","Italian",live=True)
                assert path.is_file()
                flag.unlink()
            else:
                rec = cli.invoke(m,batch,"guess","Italian")
            picks = cli.verify_output(rec["result"],len(batch))
            answers[m].extend(valid_guess(t,a) for t,a in zip(batch,picks,strict=True))
            records[m].append(rec)
        print(i+1,"of",len(groups),"matched batches verified",flush=True)
    assert all(len(answers[m])==len(cases) for m in MODELS)
    assert set(BANK.glob("*.json")) == set(requests.values())
    execution = {}
    for m in MODELS:
        data = records[m]
        execution[m] = dict(selector=cli.MODELS[m],calls=len(data),invalid=answers[m].count([]),
            medianSeconds=round(float(np.median([d["seconds"] for d in data])),4),
            tokens={k:sum(d["usage"][k] for d in data) for k in ("input_tokens","cached_input_tokens","output_tokens")},
            digest=sha(cli.encode([sha(requests[m,i].read_bytes()) for i in range(len(groups))]).encode()))
    return answers, execution


def evaluate(rows, keys, answers):
    raw = {}
    for m in MODELS:
        raw[m] = {}
        for a,data in rows.items():
            decisions = []
            for i,r in enumerate(data):
                words = [c["word"].lower() for c in r["cards"] if c["layoutId"] in r["intended"]]
                assert len(words)==r["number"]
                picks = answers[m][keys[a,i]]
                offer = dict(number=r["number"],words=words,error=None)
                result = tally(r["cards"],offer,picks)
                result["exactTargets"] = bool(picks and set(picks)==set(words))
                decisions.append(result)
            raw[m][a] = {k:np.array([d[k] for d in decisions],dtype=float) for k in decisions[0]}
    raw["mean"] = {a:{k:np.mean([raw[m][a][k] for m in MODELS],axis=0)
                       for k in raw[MODELS[0]][a]} for a in rows}
    draws = RESULT["draws"](SIZE)
    return {m:{a:dict(scores={k:RESULT["summarize"](v.mean()) for k,v in fields.items()},
                      vs={ref:{k:RESULT["contrast"](by_arm[ref][k],v,draws) for k,v in fields.items()}
                          for ref in ("e5",PRIOR) if a!=ref})
               for a, fields in by_arm.items()} for m,by_arm in raw.items()}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--prepare",action="store_true",help="Only generate and verify local opening boards")
    p.add_argument("--live",action="store_true",help="Allow missing subscription-only responses")
    args = p.parse_args()
    arm = ready()
    rows = {k:openings(k,args.prepare) for k in ("e5",PRIOR,arm)}
    cases, keys = project(rows)
    inputs = sha(cli.encode(cases).encode())
    print(SIZE,"boards,",len(cases),"unique questions,",len(batches(cases)),"requests per selector",inputs)
    if args.prepare:
        assert not args.live
        return
    answers, execution = collect(cases,args.live)
    results = evaluate(rows,keys,answers)
    games = OUT/"meaning-games.json"
    gates = {**LOAD(games)["gates"], **{"blindVs"+ref:results["mean"][arm]["vs"][ref]["correct"]["interval95"][0]>0
                                    for ref in ("e5",PRIOR)}}
    out = dict(candidate=arm,selection=sha(LOCK.read_bytes()),games=sha(games.read_bytes()),
               boards=SIZE,inputs=inputs,questions=len(cases),execution=execution,
               transport=cli.VERSION,effort=cli.EFFORT,paidApiUsd=0,retries=0,
               results=results,gates=gates,accepted=all(gates.values()))
    SAVE(OUT/"meaning-confirmation.json",out)
    for m, data in results.items():
        print(m,{a:r["scores"]["correct"] for a,r in data.items()},data[arm]["vs"][PRIOR]["correct"])
    print("Gates",gates)


if __name__=="__main__":
    main()
