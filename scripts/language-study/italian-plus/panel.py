"""Blinded public-card follow-up. Replay by default. No raw cases or votes in git."""
import argparse
import collections
import itertools
import json
import random
import subprocess
from pathlib import Path

import numpy as np
from batch import ARMS, CACHE, DOC, HERE, PLAN, fingerprint, load
from metrics import result
from geometry import sha
import play_cli as cli
from decision_metrics import valid_guess, tally
from meaning_panel import capacity

LIMIT = PLAN["blind"]
MODELS = ["astra","sol"]
assert [cli.MODELS[m] for m in MODELS] == LIMIT["selectors"]
assert cli.EFFORT == LIMIT["effort"] and LIMIT["maxMeteredUsd"] == LIMIT["retries"] == 0
assert LIMIT["fallback"] is None and LIMIT["batch"] == 8
cli.BANK = CACHE / "panel"
FIRST, LAST = PLAN["boards"]["blind"]


def boards():
    # Build the private key locally. Only a permutation of the 25 words goes
    # to the isolated, tool-free decision transport.
    code = """
    import {makeBoard} from "./scripts/language-study/italian-runtime.mjs";
    const [a,b] = process.argv.slice(1).map(Number);
    console.log(JSON.stringify(Array.from({length:b-a+1},(_,i)=>makeBoard(a+i).cards)));
    """
    raw = subprocess.check_output(["node","--input-type=module","-e",code,str(FIRST),str(LAST)])
    return json.loads(raw)


def prepare():
    lock = load(DOC / "selection.json")
    assert lock["inputs"] == fingerprint()
    rows = {k:result("final","blind",k)["rows"] for k in ARMS}
    cards = boards()
    seen, keys, cases = {}, {}, []
    for kind in ("natural", "pair"):
        for pos in range(len(ARMS)):
            for idx,board in enumerate(range(FIRST,LAST+1)):
                order = ARMS.copy()
                random.Random(board*7181).shuffle(order)
                arm = order[pos]
                offer = rows[arm][idx][kind]
                if not offer:
                    assert kind == "pair"
                    continue
                key = board, offer["clue"].lower(), offer["number"]
                if key not in seen:
                    words = sorted(c["word"].lower() for c in cards[idx])
                    assert len(words) == len(set(words)) == 25
                    random.Random(board*6151).shuffle(words)
                    case = cli.projection(dict(remaining=words,clue=key[1],number=key[2]),"guess")
                    assert set(case) == {"remaining","clue","number"}
                    seen[key] = len(cases)
                    cases.append(case)
                keys[arm,idx,kind] = seen[key]
    # Greedy packing in deterministic order, with duplicate boards prohibited
    # even across different variants, counts and naturally repeated clues.
    groups, locations = [], []
    for case in cases:
        for i, batch in enumerate(groups):
            if len(batch) < LIMIT["batch"] and all(c["remaining"] != case["remaining"] for c in batch):
                break
        else:
            i = len(groups)
            groups.append([])
        locations.append((i,len(groups[i])))
        groups[i].append(case)
    assert len(groups) <= LIMIT["maxCallsPerSelector"]
    assert sum(map(len,groups)) == len(cases)
    assert len({tuple(sorted(x["remaining"])) for x in cases}) == len(cards)
    print(len(keys), "offers", len(cases), "distinct", len(groups), "batches per reader", flush=True)
    return rows,cards,keys,locations,groups


def collect(groups, live):
    paths = {(m,i): cli.path_for(cli.identity(m,b,"guess","Italian")) for m in MODELS
             for i,b in enumerate(groups)}
    assert len(set(paths.values())) == len(paths)
    assert set(cli.BANK.glob("*.json")) <= set(paths.values())
    assert not list(cli.BANK.glob("*.stop")), "Stop on a failed request"
    if live:
        assert cli.VERSION == "codex-cli 0.179.0" and not list(cli.BANK.glob("*.inflight"))
        cli.BANK.mkdir(mode=0o700,parents=True,exist_ok=True)
    answers = collections.defaultdict(list)
    records = collections.defaultdict(list)
    for i,batch in enumerate(groups):
        for m in MODELS:
            path = paths[m,i]
            if live and not path.exists():
                assert capacity() < 100-LIMIT["minimumReservePercent"]
                flag = path.with_suffix(".inflight")
                flag.touch(mode=0o600,exist_ok=False)
                rec = cli.invoke(m,batch,"guess","Italian",live=True)
                assert path.exists()
                flag.unlink()
            else:
                rec = cli.invoke(m,batch,"guess","Italian")
            values = cli.verify_output(rec["result"],len(batch))
            answers[m].append([valid_guess(case,v) for case,v in zip(batch,values,strict=True)])
            records[m].append(rec)
        print(i+1, "of",len(groups),"paired batches",flush=True)
    assert set(cli.BANK.glob("*.json")) == set(paths.values())
    info = {}
    for m in MODELS:
        log = records[m]
        info[m] = dict(selector=cli.MODELS[m], calls=len(log), effort=cli.EFFORT, transport=cli.VERSION,
                       invalid=sum(not x for x in itertools.chain.from_iterable(answers[m])),
                       seconds=sum(r["seconds"] for r in log),
                       medianSeconds=float(np.median([r["seconds"] for r in log])),
                       tokens={k:sum(r["usage"][k] for r in log)
                               for k in ("input_tokens","cached_input_tokens","output_tokens")},
                       digest=sha(cli.encode([sha(paths[m,i].read_bytes()) for i in range(len(log))]).encode()))
    return answers,info


def score(rows, cards, keys, locations, answers):
    for arm,records in rows.items():
        for idx,r in enumerate(records):
            names = {c["layoutId"]:c["word"].lower() for c in cards[idx]}
            for kind in ("natural","pair"):
                offer = r[kind]
                if not offer:
                    continue
                targets = [names[i] for i in offer["intended"]]
                i,j = locations[keys[arm,idx,kind]]
                for m,results in answers.items():
                    picks = results[i][j]
                    outcome = tally(cards[idx],dict(number=offer["number"],words=targets,error=None),picks)
                    error = next((role for role,key in [("assassin","vet"),("enemy","wrong"),("neutral","neutral")]
                                  if outcome[key]),None)
                    offer["observers"][m] = dict(hits=outcome["correct"],error=error,
                        targets=len(set(targets)&set(picks)), weak=names[offer["weak"]] in picks,
                        invalid=not picks)
    return rows


def replay(live=False):
    rows,cards,keys,locations,groups = prepare()
    answers,execution = collect(groups, live)
    return score(rows,cards,keys,locations,answers), dict(offers=len(keys), unique=len(locations),
        execution=execution, meteredUsd=0, retries=0, fallbacks=0)


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--collect",action="store_true")
    parser.add_argument("--plan",action="store_true")
    args = parser.parse_args()
    if args.plan:
        *_,groups = prepare()
        for g in groups:
            cli.request(g,"guess","Italian")
        print("Capacity used",capacity(),"%")
    else:
        _,info = replay(args.collect)
        print(json.dumps(info,indent=2))
