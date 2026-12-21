"""Paired, blind, isolated Italian readings. All data stay private. Default to replay."""

import argparse
import itertools
import json
import random
import subprocess
import threading
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import play_cli as cli
from decision_metrics import tally, valid_guess
from jobs import ARMS, DIAGNOSTICS, FULL_EXTRA, rows, verify_inputs
from meaning_panel import capacity
from quality_common import CACHE, DOC, PLAN, digest, load, save, sha

MODELS = ["astra", "sol"]
LIMIT = PLAN["blind"]
assert [cli.MODELS[m] for m in MODELS] == LIMIT["selectors"]
assert cli.EFFORT == LIMIT["effort"] and LIMIT["maxMeteredUsd"] == LIMIT["retries"] == 0
assert LIMIT["fallback"] is None and LIMIT["batch"] == 8
assert cli.VERSION == "codex-cli 0.179.0"
ROOT = CACHE / "jury"


def boards(interval):
    code = """
    import {makeBoard} from "./scripts/language-study/italian-runtime.mjs";
    const [a,b]=process.argv.slice(1).map(Number);
    console.log(JSON.stringify(Array.from({length:b-a+1},(_,i)=>makeBoard(a+i).cards)));
    """
    assert interval in ["developmentBlind", "blind"]
    raw = subprocess.check_output(["node", "--input-type=module", "-e", code, *map(str, PLAN["boards"][interval])])
    return json.loads(raw)


def public(cards, board, offer):
    words = sorted(c["word"].lower() for c in cards)
    assert len(words) == len(set(words)) == 25
    random.Random(board * 6151).shuffle(words)
    assert type(offer["number"]) is int and 1 <= offer["number"] <= len(words)
    projected = cli.projection({"remaining": words, "clue": offer["clue"].lower(), "number": offer["number"]}, "guess")
    assert set(projected) == {"clue", "number", "remaining"}
    return projected


def groups_for(cases):
    groups, locations = [], []
    for case in cases:
        for i, batch in enumerate(groups):
            if len(batch) < LIMIT["batch"] and all(c["remaining"] != case["remaining"] for c in batch):
                break
        else:
            i = len(groups)
            groups.append([])
        locations.append((i, len(groups[i])))
        groups[i].append(case)
    for batch in groups:
        cli.request(batch, "guess", "Italian")
    return locations, groups


def project(data, cards, lo):
    seen, keys, cases = {}, {}, []
    for kind in ("natural", "pair", "extra"):
        for position in range(len(data)):
            for idx, board in enumerate(range(lo, lo + len(cards))):
                order = list(data)
                random.Random(board * 7181).shuffle(order)
                arm = order[position]
                proposal = data[arm][idx]
                assert proposal["board"] == board
                offer = proposal[kind]
                if not offer:
                    assert kind != "natural"
                    continue
                case = public(cards[idx], board, offer)
                key = board, case["clue"], case["number"]
                if key not in seen:
                    seen[key] = len(cases)
                    cases.append(case)
                assert cases[seen[key]] == case
                keys[arm, idx, kind] = seen[key]
    assert len({tuple(sorted(x["remaining"])) for x in cases}) == len(cards)
    locations, groups = groups_for(cases)
    assert sum(map(len, groups)) == len(cases)
    return keys, locations, groups


def prepare(stage):
    frozen = verify_inputs(stage)
    dev = stage == "dev"
    source = CACHE / "shortlist.json" if dev else DOC / "freeze.json"
    assert source.exists()
    interval = "developmentBlind" if dev else "blind"
    lo, hi = PLAN["boards"][interval]
    selections = load(source)
    arms = selections["screen"] if dev else list(ARMS)
    data = {a: rows(stage, interval, a) for a in arms}
    expected = selections["policies"] if dev else frozen["policies"]
    assert all(load(CACHE / "runs" / stage / f"policy-{a}.json")[a] == expected[a] for a in arms)
    cards = boards(interval)
    assert len(cards) == hi - lo + 1
    used = 0 if dev else load(ROOT / "dev" / "manifest.json")["callsPerReader"]
    max_calls = LIMIT["maxCallsPerSelector"] - used
    # Keep every original and guided arm ahead of extra diagnostic ablations.
    # Exclude an entire diagnostic arm if it would exceed the fixed call cap.
    while True:
        keys, locations, groups = project(data, cards, lo)
        if len(groups) <= max_calls:
            break
        last = list(data)[-1]
        assert not dev and last in DIAGNOSTICS
        del data[last]
    names = set(data)
    if not dev:
        assert set(ARMS) - set(DIAGNOSTICS) <= names
        assert all(any(k[0] == a and k[2] == "extra" for k in keys) for a in FULL_EXTRA & names)
    manifest = {
        "stage": stage,
        "source": digest(source),
        "boards": [lo, hi],
        "arms": list(data),
        "offers": len(keys),
        "distinct": len(locations),
        "batch": LIMIT["batch"],
        "callsPerReader": len(groups),
        "previous": used,
        "scheduledTotalPerReader": used + len(groups),
        "selectors": LIMIT["selectors"],
        "prompts": sha(cli.encode(groups).encode()),
        "references": sha(cli.encode(sorted(keys.items())).encode()),
    }
    save(ROOT / stage / "manifest.json", manifest)
    print(stage, len(keys), "offers", len(locations), "distinct", len(groups), "calls per reader", flush=True)
    return data, cards, keys, locations, groups, manifest


def collect(stage, groups, live=False, workers=1):
    assert 1 <= workers <= 4
    cli.BANK = ROOT / stage / "responses"
    tasks = [(m, i) for i in range(len(groups)) for m in MODELS]
    paths = {(m, i): cli.path_for(cli.identity(m, groups[i], "guess", "Italian")) for m, i in tasks}
    assert len(set(paths.values())) == len(tasks)
    assert set(cli.BANK.glob("*.json")) <= set(paths.values())
    assert not list(cli.BANK.glob("*.stop")), "Review the stopped batch before any further dispatch"
    assert not list(cli.BANK.glob("*.inflight")), "Do not repeat a possibly dispatched batch"
    if live:
        cli.BANK.mkdir(mode=0o700, parents=True, exist_ok=True)
    stop = threading.Event()

    def work(key):
        m, i = key
        path = paths[key]
        batch = groups[i]
        if live and not path.exists():
            if stop.is_set():
                return
            try:
                assert capacity() < 100 - LIMIT["minimumReservePercent"]
                if stop.is_set():
                    return
                flag = path.with_suffix(".inflight")
                flag.touch(mode=0o600, exist_ok=False)
                rec = cli.invoke(m, batch, "guess", "Italian", live=True)
                assert path.exists()
                flag.unlink()
            except Exception:
                stop.set()
                raise
            print(stage, m, i + 1, "/", len(groups), round(rec["seconds"], 2), "s", flush=True)
        else:
            rec = cli.invoke(m, batch, "guess", "Italian")
        values = cli.verify_output(rec["result"], len(batch))
        return [valid_guess(c, v) for c, v in zip(batch, values, strict=True)], rec

    with ThreadPoolExecutor(max_workers=workers) as pool:
        results = dict(zip(tasks, pool.map(work, tasks), strict=True))
    assert set(cli.BANK.glob("*.json")) == set(paths.values())
    answers, execution = {}, {}
    for m in MODELS:
        log = [results[m, i][1] for i in range(len(groups))]
        answers[m] = [results[m, i][0] for i in range(len(groups))]
        execution[m] = {
            "selector": cli.MODELS[m],
            "calls": len(log),
            "effort": cli.EFFORT,
            "transport": cli.VERSION,
            "invalid": sum(not x for x in itertools.chain.from_iterable(answers[m])),
            "seconds": sum(r["seconds"] for r in log),
            "medianSeconds": float(np.median([r["seconds"] for r in log])),
            "tokens": {
                k: sum(r["usage"][k] for r in log) for k in ("input_tokens", "cached_input_tokens", "output_tokens")
            },
            "digest": sha(cli.encode([digest(paths[m, i]) for i in range(len(groups))]).encode()),
        }
    return answers, execution


def score(data, cards, keys, locations, answers):
    # Score the same public prediction separately if two policies gave
    # identical clues but privately intended different sets of cards.
    for (arm, idx, kind), case in keys.items():
        names = {c["layoutId"]: c["word"].lower() for c in cards[idx]}
        offer = data[arm][idx][kind]
        targets = [names[x] for x in offer["intended"]]
        assert len(set(targets)) == offer["number"]
        i, j = locations[case]
        for m, results in answers.items():
            picks = results[i][j]
            outcome = tally(cards[idx], {"number": offer["number"], "words": targets, "error": None}, picks)
            error = next(
                (role for role, k in [("assassin", "vet"), ("enemy", "wrong"), ("neutral", "neutral")] if outcome[k]),
                None,
            )
            offer["observers"][m] = {
                "hits": outcome["correct"],
                "error": error,
                "targets": len(set(targets) & set(picks)),
                "weak": names[offer["weak"]] in picks,
                "invalid": not picks,
            }
    return data


def replay(stage, live=False, workers=1):
    data, cards, keys, locations, groups, manifest = prepare(stage)
    answers, execution = collect(stage, groups, live, workers)
    stats = {"manifest": manifest, "execution": execution, "meteredUsd": 0, "retries": 0, "fallbacks": 0}
    save(ROOT / stage / "summary.json", stats)
    return score(data, cards, keys, locations, answers), stats


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("stage", choices=["dev", "test"])
    how = p.add_mutually_exclusive_group()
    how.add_argument("--collect", action="store_true")
    how.add_argument("--plan", action="store_true")
    p.add_argument("--workers", type=int, default=2)
    a = p.parse_args()
    if a.plan:
        *_, manifest = prepare(a.stage)
        print(manifest, "capacity used", capacity(), "%")
    else:
        _, summary = replay(a.stage, a.collect, a.workers)
        print(summary["execution"])
