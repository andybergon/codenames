"""Verify the subscription ledger and export latency and token totals without raw game data."""
import json
from pathlib import Path
import numpy as np
from play_cli import MODELS, BANK, ROOT, digest, encode

DIR = ROOT / "en"
OUT = Path("docs/evaluations/language-study")


def summary(logs):
    rows = [r["usage"] for r in logs]
    assert all(r.get("cache_write_input_tokens", 0) == 0 for r in rows)
    # output_tokens already includes reasoning tokens.
    counts = np.asarray([[r["input_tokens"]-r["cached_input_tokens"],r["cached_input_tokens"],r["output_tokens"]]
                        for r in rows])
    seconds = [r["elapsed"] for r in logs]
    return dict(calls=len(logs),cases=sum(r["cases"] for r in logs),tokens=counts.sum(0).tolist(),
                callSecondsP50P95=np.round(np.percentile(seconds,[50,95]),4).tolist(),
                totalSeconds=round(sum(seconds),4),requestDigest=digest(encode([x["key"] for x in logs]).encode()))


def report():
    report = dict(checked="2026-12-21", models=MODELS, order=["uncached","cached","output"],
        actualApiUsd=0, method="Subscription CLI time includes startup and transport. Node timings are warm "
        "in-process computations, excluding HTTP, model startup and downloads.",stages={})
    timing = json.loads((DIR/"timing.json").read_text())
    report["timing"] = dict(engineLoadMs=round(timing["engineLoad"],3),node=timing["node"],
        warmP50P95Ms={m:np.round(np.percentile(values,[50,95]),5).tolist()
                      for m,values in timing["timings"].items()})
    assert not list(BANK.glob("*.stop"))
    versions = set()
    for m in MODELS:
        all_logs = []
        rows = {}
        for stage in ["owner","human","panel","alternate","repeat","single","triples","italian"]:
            path = (ROOT/"it"/f"panel-{m}.json") if stage=="italian" else (DIR/f"{stage}-{m}.json")
            logs = json.loads(path.read_bytes())["logs"]
            rows[stage]=summary(logs)
            all_logs.extend(logs)
        assert len({r["key"] for r in all_logs})==len(all_logs)==149+rows["italian"]["calls"]+rows["triples"]["calls"]
        entry = {}
        for f in BANK.glob("*.json"):
            rec = json.loads(f.read_text())
            ident=rec["identity"]
            if ident["selector"]!=MODELS[m]:
                continue
            versions.add(ident["transport"])
            assert digest(encode(ident).encode())==f.stem
            assert digest(encode(rec["result"]).encode())==rec["checksum"]
            request=json.loads(ident["prompt"])
            entry[f.stem]=dict(key=f.stem,cases=len(request["cases"]),elapsed=rec["seconds"],
                               language=request["language"],usage=rec["usage"])
        assert all(r["usage"]==entry[r["key"]]["usage"] for r in all_logs)
        rest = [r for key,r in entry.items() if key not in {x["key"] for x in all_logs}]
        assert len(rest)==1 and rest[0]["language"]=="English" and len(entry)<=180
        rows["probe"]=summary(rest)
        rows["all"]=summary([entry[k] for k in sorted(entry)])
        report["stages"][m]=rows
        print(m,rows["all"]["calls"],"requests, owner median and p95",rows["owner"]["callSecondsP50P95"])
    report["version"], = versions
    (OUT / "execution.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")
    for filename in ["human-scores","owners-scores","stability"]:
        aggregate = json.loads((DIR / (filename+".json")).read_text())
        (OUT / ("english-"+filename+".json")).write_text(json.dumps(aggregate,indent=2,allow_nan=False)+"\n")


if __name__=="__main__":
    report()
