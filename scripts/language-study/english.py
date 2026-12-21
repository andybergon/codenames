"""Fixed public-board comparison. Observation generation and scoring stay separate."""
import argparse
import collections
import itertools
import json
import random
import re
import sys
import time
from pathlib import Path

import numpy as np
from play_cli import ROOT, MODELS, invoke, identity, path_for, digest, write_json, encode, projection
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "association-study"))
from public_board import Study, INDEX, TERMS, family, vectors
from generalization import opening_groups

DIR = ROOT / "en"
CASES = DIR / "english.json"
SEED = 21122026
BATCH = 8
RULE = {
    "name": "english-v1", "seed": SEED, "clueSets": [
        ["cc3", 3, 32], ["cc2", 2, 64], ["cc1", 1, 64],
        ["strategy", 3, 80], ["outside", 0, 32]],
    "models": MODELS, "batch": BATCH,
    "ownerBoards": [21001, 21064], "ownerPerRequest": 1,
    "effort": "low", "reroll": "none", "firstScreen": 32, "screenOwner": 8,
    "maxRequestsPerModel": 180, "minSubscriptionReservePct": 35,
}


def sample():
    s = Study()
    groups, _, _ = opening_groups(s)
    seen_f, seen_b, selected = set(), set(), []
    for key, n, size in RULE["clueSets"]:
        pool = np.flatnonzero(s.splits["strategy" if key == "strategy" else "confirmation"])
        order = sorted(pool, key=lambda i: digest(f"{SEED}-{i}".encode()))
        count = 0
        for i in order:
            row = s.turns[i]
            if n and len(row["targets"]) != n:
                continue
            if (INDEX[row["clue"]] < 30000) == (key == "outside"):
                continue
            if not re.fullmatch(r"[a-z]+", row["clue"]) or not 1 <= s.n[i] <= 4:
                continue
            f = family(row["clue"])
            b = f"cc{groups[i]}" if groups[i] >= 0 else f"s{i}"
            if f in seen_f or b in seen_b:
                continue
            cards = sorted(row["remaining"])
            random.Random(SEED + int(i)).shuffle(cards)
            record = dict(index=int(i), group=b, family=f, slice=key, clue=row["clue"], number=int(s.n[i]),
                          remaining=cards)
            selected.append(record)
            seen_f.add(f)
            seen_b.add(b)
            count += 1
            if count == size:
                break
        if count != size:
            raise ValueError(f"{key} has only {count} of {size} eligible groups")
    # Interleave the strata for comparable case difficulty at every checkpoint.
    packs = []
    for k, lens in enumerate([[4, 8, 8, 8, 4], [20, 48, 48, 64, 24], [8, 8, 8, 8, 4]]):
        group = []
        for (key, _, _), take in zip(RULE["clueSets"], lens):
            items = [x for x in selected if x["slice"] == key][:take]
            for t in items:
                selected.remove(t)
            group.extend(items)
        random.Random(SEED + k).shuffle(group)
        packs.extend(group)
    assert not selected and len(packs) == len(seen_f) == len(seen_b)
    assert len(set(tuple(sorted(t["remaining"])) for t in packs)) == len(packs)
    assert all(projection(t, "guess") == projection({**t, "targets": [], "avoid": []}, "guess") for t in packs)
    write_json(CASES, packs)
    print("Selected", len(packs), collections.Counter(t["slice"] for t in packs), "disjoint families, openings")
    print("Public input digest", digest(encode([projection(t, "guess") for t in packs]).encode()))


def valid_guess(t, answer):
    words = [w.lower().strip() for w in answer["words"]]
    return words if len(set(words)) == len(words) == t["number"] and set(words) <= set(t["remaining"]) else []


def run_cases(model, role, rows, live, repeat=0, language="English", batch=None):
    batch = batch or (BATCH if role == "guess" else 1)
    assert 0 < len(rows) <= 1024
    results, logs = [], []
    for i in range(0, len(rows), batch):
        chunk = rows[i:i + batch]
        idn = identity(model, chunk, role, language, repeat)
        file = path_for(idn)
        if live and not file.exists():
            support = [p for p in file.parent.glob("*.json")
                       if json.loads(p.read_text())["identity"]["selector"] == MODELS[model]]
            if len(support) >= RULE["maxRequestsPerModel"]:
                raise RuntimeError("Request cap reached")
        rec = invoke(model, chunk, role, language, live=live, repeat=repeat)
        logs.append(dict(key=file.stem, elapsed=rec["seconds"], usage=rec["usage"], cases=len(chunk)))
        for t, a in zip(chunk, rec["result"]["answers"], strict=True):
            if role == "guess":
                a = valid_guess(t, a)
            results.append(a)
        if not i or len(logs) % 4 == 0:
            print(model, role, min(i + len(chunk), len(rows)), len(rows), "completed", flush=True)
    return dict(model=model, results=results, logs=logs, inputs=digest(encode(rows).encode()))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("stage", choices=["prepare", "human", "owner", "panel", "alternate", "repeat", "single"])
    parser.add_argument("--model", choices=MODELS)
    parser.add_argument("--count", type=int)
    parser.add_argument("--live", action="store_true")
    args = parser.parse_args()
    if args.stage == "prepare":
        sample()
        return
    assert args.model
    source = {"human": CASES, "owner": DIR / "owner.json", "panel": DIR / "panel.json",
              "repeat": CASES, "alternate": CASES, "single": CASES}[args.stage]
    rows = json.loads(source.read_text())[:args.count]
    role = "owner" if args.stage == "owner" else "guess"
    if args.stage == "alternate":
        rows = [{**t, "remaining": list(reversed(t["remaining"]))} for t in rows]
    result = run_cases(args.model, role, rows, args.live, int(args.stage == "repeat"),
                       batch=1 if args.stage == "single" else None)
    if role == "guess":
        print("Invalid guesses", sum(not x for x in result["results"]))
    write_json(DIR / f"{args.stage}-{args.model}.json", result)
    print(args.model, len(result["logs"]), "requests", len(rows), "turns")


if __name__ == "__main__":
    main()
