"""Verify the paired English measurements and refresh the self-contained chart."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys

HERE = Path("scripts/english-precompute")
OUT = Path("docs/evaluations/english-precompute")
BASE = Path("public/data/model-lab")
FILES = "local cloud mixed hints hints-webkit browser picker geometry lexicon cold partners frozen interleave".split()
DAY = "2026-12-22"
RELEASE = "313801be8b359351a349ec94704c05e69c013c7e"
# Release choices recorded before finalizing the fast search.
EXPECTED = {
    "local": (605, "83c2767d397d8dbc02762c0c6996469762bff412dc38da53426cd55bdef6ecb4"),
    "cloud": (632, "beaf5022a0395f1da17bb7c34262fb11b0cb24dc4226f1061fef8824c63b13a3"),
    "mixed": (659, "f5c0806043562b39b5ee9cf6bb962a7d0b1eea4334b20fc8300f7b7679f67229"),
}


def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def read(file):
    return json.loads(file.read_text())


def verify(rows):
    for name in set(FILES) - {"lexicon"}:
        assert rows[name]["release"] == RELEASE
    for name, (decisions, signature) in EXPECTED.items():
        run = rows[name]
        assert run["mismatches"] == run["forced"] == 0
        assert run["decisions"] == decisions and run["choices"] == signature
        assert run["paired"]["boards"] == run["count"] == 64
        assert run["settings"] == rows["local"]["settings"]
        assert all(r["all"]["samples"] == decisions for r in run["results"].values())
    assert rows["mixed"]["results"]["cached"]["four"]["samples"] == rows["mixed"]["humanSideTurns"] == 315
    for key, browser in (("hints", "chromium"), ("hints-webkit", "webkit")):
        hint = rows[key]
        assert hint["matches"] == hint["count"] == 24 and hint["engine"] == browser
        assert hint["apiRequests"] == 0 and hint["sizes"] == rows["hints"]["sizes"]
    assert rows["hints"]["choices"] == "1957ef23d4df123ef1651119648e3e421603a4ebf51245fa7a290993d214a6e2"
    assert rows["hints-webkit"]["choices"] == rows["hints"]["choices"]
    assert set(rows["browser"]["runs"]) == {"chromium", "webkit"}
    for run in rows["browser"]["runs"].values():
        assert run["matches"] == 48 and run["fallbacks"] == 4 and run["simd"]
    geometry = rows["geometry"]
    assert geometry["scores"] == geometry["simdMatches"] == geometry["scalarMatches"] == 24_030_000
    assert geometry["packHash"] == rows["cloud"]["model"] == rows["mixed"]["model"]
    for row in ("hints", "hints-webkit", "frozen", "browser"):
        assert rows[row]["modelHash"] == rows["local"]["model"]
    assert rows["frozen"]["different"]["clueOrNumber"] == 18 and rows["frozen"]["count"] == 64
    assert rows["lexicon"]["counts"]["30000"] == 2888 and rows["lexicon"]["words"] == 803
    partner = rows["partners"]
    assert partner["rankings"] == 384 and partner["suggestions"] == 42114
    assert partner["forcedRescues"] == 8 and partner["mismatches"] == 0
    assert rows["cold"]["count"] == 8
    assert rows["interleave"]["count"] == 64 and rows["interleave"]["windowSize"] == 8
    for kind in ("four", "bge"):
        assert rows["cold"]["results"][kind]["mismatches"] == 0
        assert rows["interleave"]["results"][kind]["matches"] == 64
    picker = rows["picker"]
    assert picker["weights"]["bge-small"] == rows["local"]["model"]
    assert {(c["model"], c["size"]) for c in picker["results"] if c["matches"] == 16} == {
        (m, n) for m in ("minilm-l3", "minilm-l6", "bge-small") for n in (3000, 10000, 30000, 100000)}


def metric(family, label, definition, a=None, b=None, unit=None, n=None, direction="lower", ci=None):
    observed = a is not None and b is not None
    item = dict(family=family, label=label, definition=definition, benefitDirection=direction,
                requiredFromLevel=2 if observed else 4, measuredAtLevel=2 if observed else None,
                status="measured" if observed else "unavailable", baseline=a, candidate=b,
                delta=round(b-a, 6) if observed else None, unit=unit)
    if n:
        item["sampleSize"] = n
    if ci:
        item["interval95"] = ci
    return item


def artifacts():
    paths = [OUT/(name+".json") for name in FILES]
    paths += [BASE/m/"manifest.json" for m in ("minilm-l3", "minilm-l6", "bge-small")]
    paths += [*sorted(HERE.glob("*.mjs")), HERE/"report.py", Path("scripts/english-cache-smoke.mjs"),
              Path("scripts/association-study/listener-search.mjs"), Path("scripts/language-study/precompute/stats.mjs")]
    paths += [Path("src")/p for p in ("app.js", "clue-index.js", "candidate-dots.js", "english-board.js",
              "generated/italian-dots.js", "generated/english-checks.js", "generated/english-word-relations.js",
              "model.js", "model-lab.js", "word-data.js", "board-share.js", "gameplay.js", "embeddings.js",
              "play/game-state.js", "play/mode.js", "play/bots.js", "play/concept-ranking.js", "play/settings.js")]
    paths += [Path("server")/p for p in ("four-search.js", "play-analysis.js", "play-inference.js", "play-pack.js",
              "cloud-inference.js", "partner-engine.js")]
    return [dict(kind="aggregate" if p.parent == OUT else "source or asset",
                 path=str(p), sha256=sha(p)) for p in paths]


def finalize(rows, skill):
    record = read(skill/"assets/run-record-template.json")
    games, hints, mixed = rows["local"], rows["hints"], rows["mixed"]
    webkit = rows["hints-webkit"]
    total = sum(rows[name]["decisions"] for name in EXPECTED)
    old, new = games["results"]["released"], games["results"]["cached"]
    base, candidate = "Released English scorer", "Cached English scorer"
    summary = (f"All {total} decisions matched over 192 simulations. Local median time scoring clues per game "
               f"fell from {old['perGame']['median']} to {new['perGame']['median']} ms. "
               f"The first hint appeared {hints['released']['median']-hints['cached']['median']:.0f} ms sooner in "
               f"Chromium and {webkit['released']['median']-webkit['cached']['median']:.0f} ms sooner in WebKit.")
    record["run"] = dict(id=DAY+"-treats-english-precompute", title="English scoring with the 30k vocabulary",
        measuredAt=DAY, evidenceLevel=2, status="complete", summary=summary,
        recommendation="Retain live BGE encoding and cache exact scores. Measure hosted and phone latency separately.")
    record["comparison"].update(factor="Clue scoring implementation", allowedDifferences=["scorer"],
                                baselineLabel=base, candidateLabel=candidate)
    record["artifacts"] = artifacts()
    manifest = read(BASE/"bge-small/manifest.json")
    contract = ("Match all decisions over 64 local, 64 server BGE and 64 server Four/BGE games, plus 24 "
                "first hint lists in each browser. Time server code locally. Separate scoring, startup and click latency.")
    context = dict(roles=["BGE clue giver", "Four clue giver", "public BGE simulated guesser"],
        host=[games["cpu"], games["platform"], games["node"]], release=RELEASE,
        decks=["English Core", "English Extended"], clues=30000, cardsPerBoard=25,
        settings=games["settings"], serverPack=rows["geometry"]["packHash"],
        fourManifest=rows["partners"]["manifest"], quantization=manifest["quantization"], tokenLimits=None,
        games={name: {k:rows[name][k] for k in ("first", "count", "warmups", "choices")} for name in EXPECTED},
        hints=dict(first=hints["first"], count=hints["count"], warmups=hints["warmups"],
                   chromium=hints["version"], webkit=webkit["version"], viewport=[390,844],
                   modelCache="Seeded with local weights and verified by SHA-256"),
        order="Alternate scorer order by turn within deck and seat. Rotate click order by board.",
        modelTraffic="Local files only. No Google sessions, quota charges, external model requests or explanations.")
    test = dict(domain="Treats", outcomeContract=contract, requiredContextDimensions=list(context),
        context=context, fixtures={p["path"]: p["sha256"] for p in record["artifacts"]},
        scoring=dict(method="Median milliseconds. 10,000 paired board resamples for games and first hint latency.",
                     agreement="Abort on any mismatch in rankings, choice or UI hints.", combineSources=False))
    model = dict(id=manifest["model"], sha256=games["model"], dtype="q8", dimensions=manifest["dimensions"],
                 partner=["BGE-small", "Gemini Embedding 2", "MiniLM-L12", "EmbeddingGemma 2"])
    record["configuration"] = dict(baseline=dict(model=model, scorer=base),
                                   candidate=dict(model=model, scorer=candidate), test=test)
    record["budget"]["actualCostUsd"] = 0
    plans = record["levelPlans"]
    for i, plan in enumerate(plans):
        plan["actionability"] = "complete" if i < 2 else "actionable" if i == 2 else "planning-only"
        if i < 2:
            plan.update(estimateKind="exact", stageTotalUsd=0, cumulativeWorstCaseUsd=0,
                        workloadCosts=[dict(label="Local CPU and browser", estimatedCostUsd=0)],
                        providerCallCount=0)
        else:
            plan.update(estimateKind="unavailable", providerCallCount=None, runPlan=(
                "Test a physical phone on cold and warm starts with fresh boards." if i == 2 else
                "Blind human play only for a policy that intentionally changes decisions."))
    plans[0].update(runPlan="Verify the public word checks, SIMD and scalar scores, exclusions and fallback paths.",
                    stopCondition="Any score, legality or profile mismatch", escalationCondition="Parity holds")
    plans[1].update(runPlan=contract, stopCondition="Any mismatch or no improvement in first request",
                    escalationCondition="A decision about physical phone latency requires measurement on devices")
    metrics = []
    for mode, label in [("local", "Local BGE"), ("cloud", "Server BGE"), ("mixed", "Server Four and BGE")]:
        result = rows[mode]["results"]
        metrics.append(metric("latency", label + " per game",
            "Median total time for both clue givers on the same host, excluding transport and guessing.",
            result["released"]["perGame"]["median"], result["cached"]["perGame"]["median"],
            "ms", rows[mode]["count"], ci=rows[mode]["paired"]["deltaMs95"]))
    four = mixed["results"]
    record["metrics"] = metrics + [
        metric("latency", "Four per turn", "Median time choosing an English Core clue for a simulated human seat.",
               four["released"]["four"]["median"], four["cached"]["four"]["median"], "ms", 315),
        metric("latency", "Chromium first hints", "Click to first displayed suggestions in Chromium with cached BGE.",
               hints["released"]["median"], hints["cached"]["median"], "ms", hints["count"], ci=hints["paired"]["deltaMs95"]),
        metric("latency", "WebKit first hints", "Click to first displayed suggestions in WebKit with cached BGE.",
               webkit["released"]["median"], webkit["cached"]["median"], "ms", webkit["count"], ci=webkit["paired"]["deltaMs95"]),
        *[metric("latency", label, "Local BGE scoring with centered inputs available.",
                 old[k]["median"], new[k]["median"], "ms", old[k]["samples"])
          for k, label in [("opening", "First search"), ("otherSide", "First side change"), ("later", "Later search")]],
        *[metric("latency", label + " first server request", "New process, from local file read through first score.",
                 r["released"]["total"]["median"], r["cached"]["total"]["median"],
                 "ms", rows["cold"]["count"], ci=r["paired"]["deltaMs95"])
          for label, r in [("BGE", rows["cold"]["results"]["bge"]), ("Four", rows["cold"]["results"]["four"])]],
        *[metric("latency", label + " with interleaved games", "Median return turn after seven other boards.",
                 r["released"]["median"], r["interleaved"]["median"], "ms", rows["interleave"]["count"])
          for label, r in [("BGE", rows["interleave"]["results"]["bge"]), ("Four", rows["interleave"]["results"]["four"])]],
        metric("gameplay", "Completed replays", "Paired simulations without forced guesses.", 192, 192, "games", 192, "higher"),
        metric("reliability", "Changes to released choices", "Analysis and selection compared on each turn.",
               0, sum(rows[name]["mismatches"] for name in EXPECTED), "changes", total),
        metric("generation_stability", "Rendered hint agreement", "All shown clue and count lists compared to the released UI.",
               100, 100*(hints["matches"]+webkit["matches"])/(hints["count"]+webkit["count"]),
               "%", hints["count"]+webkit["count"], "higher"),
        metric("task_quality", "Score agreement", "Every Float32 value from the fixed 801-word server pack.",
               100, 100, "%", rows["geometry"]["scores"], "higher"),
        metric("cost", "Compiled word checks", "Gzipped JS loaded alongside the English clue shards.",
               0, hints["sizes"]["cached"]["checks"]["gzip"], "bytes"),
        metric("cost", "Metered requests", "No external model calls. Existing research data and device power excluded.",
               0, 0, "USD"),
        metric("human_alignment", "Human play", "Simulated turns cannot establish player preference.", direction="higher"),
    ]
    record["recommendations"] = []
    cache = Path(".cache/en-precompute")
    cache.mkdir(parents=True, exist_ok=True)
    raw = cache/"record.json"
    raw.write_text(json.dumps(record, indent=2, ensure_ascii=False, allow_nan=False)+"\n")
    subprocess.run([sys.executable, str(skill/"scripts/benchmark_report.py"), "finalize", "--input", str(raw),
                    "--record-out", str(OUT/"report.json"), "--ledger", "docs/evaluations/association-study/ledger.md",
                    "--report-base", str(OUT/"report"), "--format", "both"], check=True)
    for name in ("report.html", "report.md"):
        path = OUT/name
        path.write_text("\n".join(line.rstrip() for line in path.read_text().splitlines())+"\n")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--skill", type=Path, default=Path.home()/".agents/skills/llm-benchmark")
    parser.add_argument("--finalize", action="store_true")
    args = parser.parse_args()
    rows = {name: read(OUT/(name+".json")) for name in FILES}
    verify(rows)
    chart = OUT/"index.html"
    start, end = '<script type="application/json" id="results">', '</script>'
    top, rest = chart.read_text().split(start)
    old, bottom = rest.split(end, 1)
    payload = json.dumps(rows, separators=(",", ":"), allow_nan=False).replace("<", r"\u003c")
    if args.finalize:
        finalize(rows, args.skill)
        chart.write_text(top + start + payload + end + bottom)
    else:
        assert old == payload, "Stale chart data"
        record = read(OUT/"report.json")
        assert record["artifacts"] == artifacts(), "Stale benchmark inputs"
        print("Verified aggregate data, chart, source hashes and reference decisions.")


if __name__ == "__main__":
    main()
