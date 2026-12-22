"""Refresh the embedded aggregates and the paired E5 scoring record."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys

HERE = Path("scripts/language-study/precompute")
OUT = Path("docs/evaluations/italian-precompute")
BASE = Path("public/data/model-lab/it/multilingual-e5-small")
FILES = "games hints browser en fixed lexicon batch alternatives transfer".split()
DAY = "2026-12-22"
RELEASE = "86fb433b34d57ec177ddecd0d61c4b5f7484bbdd"


def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def read(file):
    return json.loads(file.read_text())


def verify(rows):
    for name in ("games", "hints", "browser", "en", "fixed"):
        assert rows[name]["release"] == RELEASE
    assert rows["games"]["hash"] == "3ab1869a285a5cc894af75871e00ad15b0af7eafffe2b996823d44b8f173c363"
    assert rows["games"]["rankingMismatches"] == rows["games"]["forced"] == 0
    assert rows["games"]["decisions"] == 597 and rows["games"]["count"] == 64
    assert rows["games"]["perGame"]["boards"] == 64
    assert rows["hints"]["matches"] == rows["hints"]["count"] == 16
    assert rows["hints"]["apiRequests"] == 0
    for value in rows["browser"]["runs"].values():
        assert value["matches"] == 128 and value["simd"]
    assert rows["fixed"]["matrix"]["verifiedValues"] == 96_000_000
    assert rows["lexicon"]["sha256"] == sha(BASE/"checks-30k-v1.bin")
    assert rows["alternatives"]["average"] == rows["transfer"]["average"]
    assert rows["alternatives"]["banks"] == rows["transfer"]["banks"]
    assert all(v["games"] == 1024 and v["forced"] == 0 for v in rows["transfer"]["results"].values())
    assert rows["en"]["results"]["standard"]["hash"] == rows["en"]["results"]["fixed"]["hash"]
    assert rows["en"]["modelOrder"] == ["bge", "gemini", "mini", "gemma"]
    assert rows["batch"]["modelHash"] == read(BASE/"manifest.json")["modelSha256"]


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
    paths += [BASE/"manifest.json", BASE/"checks-30k-v1.bin", HERE.parent/"italian-browser.mjs",
              HERE.parent/"italian-runtime.mjs", *sorted(HERE.glob("*.mjs"))]
    paths += [Path("src")/p for p in ("app.js", "clue-index.js", "italian-associations.js",
              "italian-board.js", "generated/italian-dots.js", "model.js", "model-lab.js",
              "play/mode.js", "play/bots.js", "play/concept-ranking.js", "embeddings.js")]
    return [dict(kind="aggregate" if p.parent == OUT else "source or asset",
                 path=str(p), sha256=sha(p)) for p in paths]


def finalize(rows, skill):
    record = read(skill/"assets/run-record-template.json")
    games, hints = rows["games"], rows["hints"]
    old, new = games["results"]["released"], games["results"]["cached"]
    base, candidate = "Released E5 scorer", "Cached E5 scorer"
    summary = (f"All {games['decisions']} rankings and choices matched. Median total clue scoring per game "
               f"fell from {old['perGame']['median']} to {new['perGame']['median']} ms. "
               f"Median first request fell from {hints['released']['median']} to {hints['cached']['median']} ms.")
    record["run"] = dict(id=DAY+"-treats-italian-precompute", title="Italian 30k scoring with live E5",
        measuredAt=DAY, evidenceLevel=2, status="complete", summary=summary,
        recommendation="Use the exact cache. Frozen vectors change choices and remain experimental.")
    record["comparison"].update(factor="Clue scoring implementation", allowedDifferences=["scorer"],
                                baselineLabel=base, candidateLabel=candidate)
    record["artifacts"] = artifacts()
    manifest = read(BASE/"manifest.json")
    contract = ("Match all Owner rankings and selections on 64 simulated games and all rendered hints "
                "on 16 boards. Measure elapsed scoring separately from click to rendered suggestions.")
    context = dict(roles=["human-side Owner", "bot-pair Owner", "E5 guesser"],
        host=[games["cpu"], games["platform"], games["node"]], release=RELEASE,
        core="it:extended-v1", clues=30000, cardsPerBoard=25, owners=manifest["owners"],
        associations=manifest["associations"], quantization=manifest["quantization"], tokenLimits=None,
        games=dict(first=games["first"], count=games["count"], warmups=games["warmup"],
                   policy="Play defaults on both teams, alternate which side uses the revised profile"),
        hints=dict(first=hints["first"], count=hints["count"], warmups=hints["warmups"],
                   chromium=hints["version"], viewport=[390,844], modelCache="Primed on loopback"),
        order="Alternate scorer order by turn and board, rotate hint builds by board",
        modelTraffic="Local assets only. No registration, explanation or model API.")
    test = dict(domain="Treats", outcomeContract=contract, requiredContextDimensions=list(context),
        context=context, fixtures={p["path"]: p["sha256"] for p in record["artifacts"]},
        scoring=dict(method="Median milliseconds. 10,000 paired board resamples for the two primary deltas.",
                     agreement="Abort on any mismatch in rankings, choice or UI hints.", combineSources=False))
    model = dict(id=manifest["model"], revision=manifest["modelRevision"], sha256=manifest["modelSha256"],
                 prefix=manifest["taskPrefix"], dtype="q8", dimensions=manifest["dimensions"])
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
    plans[0].update(runPlan="Verify the public word checks, both profiles, exclusions and fallback paths.",
                    stopCondition="Any score, legality or profile mismatch", escalationCondition="Parity holds")
    plans[1].update(runPlan=contract, stopCondition="Any mismatch or no improvement in first request",
                    escalationCondition="A decision about physical phone latency requires measurement on devices")
    record["metrics"] = [
        metric("latency", "Scoring per game", "Median of total Owner search and selection across both teams.",
               old["perGame"]["median"], new["perGame"]["median"], "ms", games["count"], ci=games["perGame"]["deltaMs95"]),
        metric("latency", "First requested hints", "Median time from clicking Hints to visible suggestions. Cached E5, new page.",
               hints["released"]["median"], hints["cached"]["median"], "ms", hints["count"], ci=hints["paired"]["deltaMs95"]),
        *[metric("latency", label, "Median Owner time, with live vectors already available.",
                 old[k]["median"], new[k]["median"], "ms", old[k]["samples"])
          for k, label in [("opening", "First search"), ("otherSide", "First side change"), ("later", "Later search")]],
        metric("gameplay", "Completed replays", "Paired simulations progressed without forced guesses.",
               games["count"], games["count"], "games", games["count"], "higher"),
        metric("reliability", "Changes to released rankings", "Full analysis and selected clue compared on each turn.",
               0, games["rankingMismatches"], "changes", games["decisions"]),
        metric("generation_stability", "Rendered hint agreement", "All shown clue and count lists compared to the released UI.",
               100, 100*hints["matches"]/hints["count"], "%", hints["count"], "higher"),
        metric("task_quality", "Score agreement", "Bit-exact target and hazard scores for the fixed 800-card reference.",
               100, 100, "%", rows["fixed"]["matrix"]["verifiedValues"], "higher"),
        metric("cost", "Additional word checks", "Public 30k table before compression, separate from the model.",
               0, rows["lexicon"]["bytes"], "bytes"),
        metric("cost", "Metered requests", "No external model calls. Existing research data and device power excluded.",
               0, 0, "USD"),
        metric("human_alignment", "Human play", "No new players. Simulators cannot establish player preference.",
               direction="higher"),
    ]
    record["recommendations"] = []
    cache = Path(".cache/it-precompute")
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
