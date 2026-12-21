"""Independent score and coverage checks on immutable test files."""

import json
import subprocess

import numpy as np
from jobs import ARMS, CHECKS, FULL_EXTRA, VERSUS, rows, verify_inputs
from jury import MODELS, ROOT, cli, prepare
from quality_common import (
    CACHE,
    DOC,
    IDS,
    PLAN,
    READERS,
    digest,
    load,
    matrix,
    save,
    sha,
)


def decks():
    code = """
    import {makeBoard} from "./scripts/language-study/italian-runtime.mjs";
    const [a,b]=process.argv.slice(1).map(Number);
    console.log(JSON.stringify(Array.from({length:b-a+1},(_,i)=>makeBoard(a+i).cards)));
    """
    bounds = PLAN["boards"]["openings"]
    return json.loads(subprocess.check_output(["node", "--input-type=module", "-e", code, *map(str, bounds)]))


def outside():
    grids = {tag: matrix(tag) for tag in READERS}
    summary = load(DOC / "openings.json")
    cards = decks()
    checked = 0
    for arm in ARMS:
        offers = rows("test", "openings", arm)
        for kind in ["natural", "pair", "extra"]:
            if kind == "extra" and arm not in FULL_EXTRA:
                continue
            hits = exact = 0
            for record, deck in zip(offers, cards, strict=True):
                proposal = record[kind]
                if not proposal:
                    assert kind != "natural"
                    continue
                i, n = IDS[proposal["clue"]], proposal["number"]
                assert proposal["extra"] == (i >= 10000)
                if kind == "extra":
                    assert i >= 10000 and n == 2
                words = [IDS[c["word"].lower()] for c in deck]
                for name, grid in grids.items():
                    ordered = np.argsort(-grid[i, words], kind="stable")[:n]
                    # Join labels only after sorting all 25 visible words.
                    ids = [deck[pos]["layoutId"] for pos in ordered]
                    teams = [deck[pos]["team"] for pos in ordered]
                    stop = next((k for k, t in enumerate(teams) if t != "friendly"), n)
                    found = len(set(ids) & set(proposal["intended"]))
                    expected = {
                        "hits": stop,
                        "error": teams[stop] if stop < n else None,
                        "targets": found,
                        "weak": proposal["weak"] in ids,
                    }
                    assert proposal["observers"][name] == expected
                    hits += stop
                    exact += int(n == 2 and found == 2)
                    checked += 1
            means = summary["means"]["outside"][kind][arm]
            assert abs(hits / (len(offers) * len(grids)) - means["correct"]) < 1e-6
            assert abs(exact / (len(offers) * len(grids)) - means["exact"]) < 1e-6
    return checked


def primary():
    data, cards, keys, locations, groups, _ = prepare("test")
    raw = {}
    cli.BANK = ROOT / "test" / "responses"
    for m in MODELS:
        for i, batch in enumerate(groups):
            file = cli.path_for(cli.identity(m, batch, "guess", "Italian"))
            entry = load(file)
            assert entry["checksum"] == sha(cli.encode(entry["result"]).encode())
            for j, case in enumerate(batch):
                ans = entry["result"]["answers"][j]
                assert ans["id"] == str(j)
                words = [w.strip().lower() for w in ans["words"]]
                if (
                    len(words) != case["number"]
                    or len(set(words)) != len(words)
                    or not set(words) <= set(case["remaining"])
                ):
                    words = []
                raw[m, i, j] = words
    rng = np.random.default_rng(PLAN["bootstrap"]["seed"])
    count = len(cards)
    weights = rng.multinomial(count, [1 / count] * count, PLAN["bootstrap"]["draws"]) / count
    reported = load(DOC / "blind.json")
    for kind, key in [("extra", "exact"), ("natural", "correct")]:
        values = {}
        for arm in ("wide", "revised"):
            totals = []
            for idx, board in enumerate(cards):
                case = data[arm][idx][kind]
                if case is None:
                    totals.append(0)
                    continue
                i, j = locations[keys[arm, idx, kind]]
                role = {c["word"].lower(): c["team"] for c in board}
                targets = {c["word"].lower() for c in board if c["layoutId"] in case["intended"]}
                total = 0
                for m in MODELS:
                    picks = raw[m, i, j]
                    if kind == "extra":
                        assert len(targets) == 2 and case["extra"]
                        total += set(picks) == targets
                    else:
                        for word in picks:
                            if role[word] != "friendly":
                                break
                            total += 1
                totals.append(total / len(MODELS))
            values[arm] = np.asarray(totals)
        diff = values["revised"] - values["wide"]
        estimate = reported["paired"]["pooled"][kind]["revised-wide"][key]
        assert estimate["confidence"] == 0.975
        assert np.allclose(
            [estimate[k] for k in ("estimate", "low", "high")],
            [diff.mean(), *np.quantile(weights @ diff, [0.0125, 0.9875])],
            atol=1e-6,
            rtol=0,
        )
    return 2 * 2 * len(MODELS) * count


def games():
    def validate(r):
        assert r["reason"] in ("agents", "assassin")
        assert r["vet"] == int(r["reason"] == "assassin") and r["vet"] in (0, 1)
        assert r["winner"] in ("blue", "red") and 0 < r["turns"] < 200
        assert 0 <= r["correct"] + r["wrong"] <= 17 and 0 <= r["neutral"] <= 7
        assert 0 <= r["extraTwos"] <= r["twos"] <= r["multi"] <= r["turns"]
        assert 0 <= r["extraExact"] <= r["exact"] <= r["both"] <= r["firstTwo"] <= r["twos"]
        assert 0 <= r["tail"] <= r["turns"] and 0 <= r["early"] <= r["pass"]

    n = 0
    for p in READERS + ["same"]:
        for arm in ARMS:
            for r in rows("test", "games", arm, p):
                validate(r)
                n += 1
    assert n == load(DOC / "games.json")["count"]
    for phase, pairs in [("duels", VERSUS), ("replication", CHECKS)]:
        summary = load(DOC / (phase + ".json"))
        before = n
        for a, b in pairs:
            for p in READERS + ["same"]:
                wins = total = 0
                for team, x, y in [("blue", a, b), ("red", b, a)]:
                    for r in rows("test", phase, x, p, y):
                        validate(r)
                        assert r[r["winner"]]["vet"] == 0
                        for metric in ("turns", "vet", "tail", "correct", "early", "exact"):
                            assert r[metric] == r["blue"][metric] + r["red"][metric]
                        wins += r["winner"] == team
                        total += 1
                result = summary["comparisons"][a + "-" + b][p]
                assert (wins, total) == (result["wins"], result["games"])
                assert result["wonBoth"] + result["split"] + result["lostBoth"] == result["readerBoardPairs"]
                n += total
        assert n - before == summary["count"]
    return n


def audits(publish):
    freeze = load(DOC / "freeze.json")
    chosen = freeze["bank"]
    identity = {}
    for case in ["scores", "mixed", "four", "legacy", "guided", "padova"]:
        identity[case] = load(CACHE / f"parity-{case}-identity.json")
    verified = {
        case: load(CACHE / f"parity-{case}-{chosen}.json") for case in ["scores", "mixed", "four", "guided", "padova"]
    }
    for interval, arm, test, readers in [
        ("developmentOpenings", "wide", "Identity", ["open"]),
        ("developmentOpenings", "guidedOld", "guideIdentity", ["open"]),
        ("developmentGames", "wide", "Identity", ["same", *READERS[:2]]),
    ]:
        for p in readers:
            assert rows("dev", interval, arm, p) == rows("dev", interval, test, p)
    manifest = {}
    for key in sorted(({p["bank"] for p in freeze["policies"].values()} | {"identity"}) - {"original"}):
        d = CACHE / "tables" / key
        manifest[key] = {"packing": load(d / "spec.json"), "change": load(d / "ready.json")}
    public = {term: load(CACHE / (term + ".json")) for term in ["evidence", "uniform"]}
    src = public["evidence"]
    public["stability"] = load(CACHE / "language" / "order-summary.json")
    lex = src["meaning"]["calls"] + src["rating"]["calls"] + public["stability"]["execution"]["calls"]
    assert lex <= PLAN["sources"]["maxCalls"]
    assert len(list((CACHE / "language/responses").glob("*.json"))) == lex
    assert not list((CACHE / "language/responses").glob("*.stop"))
    assert not list((CACHE / "language/responses").glob("*.inflight"))
    test = load(CACHE / "jury/test/summary.json")
    dev = load(CACHE / "jury/dev/summary.json")
    totals = {name: dev["execution"][name]["calls"] + test["execution"][name]["calls"] for name in MODELS}
    assert max(totals.values()) <= PLAN["blind"]["maxCallsPerSelector"]
    count = sum(load(DOC / (name + ".json"))["count"] for name in ["games", "duels", "replication"])
    assert count == len(READERS + ["same"]) * (len(ARMS) + 2 * (len(VERSUS) + len(CHECKS))) * 256
    logs = sorted((CACHE / "runs/test").glob("*.json"))
    assert not any(p.name.startswith("development") for p in logs)
    publish(
        "audit",
        negativeControl=identity,
        verification=verified,
        tables=manifest,
        files=len(logs),
        outcomesDigest=sha("\n".join(f"{p.name}:{digest(p)}" for p in logs).encode()),
        fullGames=count,
        requests=dict(terra=lex, **totals),
        meteredUsd=0,
        retries=0,
        **public,
    )


if __name__ == "__main__":
    verify_inputs("test")
    audit = load(DOC / "audit.json")
    report = {
        "selection": digest(DOC / "freeze.json"),
        "independentGuesses": outside(),
        "primaryReaderCases": primary(),
        "validatedGames": games(),
    }
    assert audit["selection"] == report["selection"] and audit["fullGames"] == report["validatedGames"]
    save(DOC / "checks.json", report)
    print(report)
