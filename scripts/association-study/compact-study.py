"""Audit the private Node reader. Tune one public pass parameter on development only."""
from pathlib import Path
import hashlib
import json
import subprocess

import numpy as np
from public_board import Study, OUT, average, bootstrap, digest
from generalization import opening_groups


def main():
    s = Study()
    select = s.splits["allCC"]
    rows = np.flatnonzero(select)
    groups, _, _ = opening_groups(s)
    public = [{"words":sorted(s.turns[i]["remaining"]), "clue":s.turns[i]["clue"],
               "number":int(s.n[i])} for i in rows]
    script = Path(__file__).with_name("compact-replay.mjs")
    result = json.loads(subprocess.check_output(["node", str(script)], input=json.dumps(public).encode()))
    report = result.pop("report")
    assert len(report)==len(rows)
    pack = json.loads((OUT/"graph-pack.json").read_text())
    output = dict(**result, scripts={f:digest(script.with_name(f)) for f in [
        "compact-guesser.mjs","compact-replay.mjs","compact-study.py"]}, pack=pack["files"],
        metric="One public turn. Target count stands in for N. Stop on any non-goal. Dynamic aggression with no score pressure, no noise and no bonus guess. The source does not include per-team scores.",
        timingsScope="Warm local Node in-process scoring only on cached clues, first 100 turns skipped. Original awaits server engine. Candidate includes graph and rank correction.",
        selection="Maximize goal cards on development subject to no more tan and black hits than v1. Break ties toward less adjustment. This is exploratory.",
        parity={},results={})
    dev = s.splits["development"][rows]
    confirm = s.splits["confirmation"][rows]
    assert pack["parity"]["turns"] == len(rows)
    assert set(report[0]["orders"]) == set(pack["parity"]["orderedPrefixes"])
    output["orderedPrefixes"] = {"turns": len(rows), "sha256": {}}
    for strategy in report[0]["orders"]:
        orders = [r["orders"][strategy] for r in report]
        prefix_hash = hashlib.sha256(json.dumps(orders,separators=(",",":")).encode()).hexdigest()
        assert prefix_hash == pack["parity"]["orderedPrefixes"][strategy], strategy
        output["orderedPrefixes"]["sha256"][strategy] = prefix_hash
        recalls = np.array([s.targets[i,r["orders"][strategy]].mean() for i,r in zip(rows,report,strict=True)])
        value = round(float(recalls[confirm].mean()),6)
        assert value == pack["results"]["confirmation"]["models"][strategy]["recall"]
        output["parity"][strategy] = value
    metrics = {}
    for key in report[0]["picks"]:
        data = np.zeros((len(rows),5),dtype="f")
        for j,(i,r) in enumerate(zip(rows,report,strict=True)):
            t = s.turns[i]
            order = r["picks"][key]
            assert len(order)==len(set(order))<=s.n[i]
            assert order == r["orders"]["v1" if key=="v1" else "int8LinksRank16"][:len(order)]
            data[j,4] = int(len(order)==0)
            for k in order:
                word = public[j]["words"][k]
                if word in t["avoid"]:
                    data[j,2] = 1
                    break
                if word in t["neutral"]:
                    data[j,3] = 1
                    break
                data[j,0] += 1
                data[j,1] += word in t["targets"]
        metrics[key] = dict(zip(["goals","intended","black","neutral","noPick"],data.T))
    def total(key,m):
        return metrics[key][m][dev].sum()
    legal = [k for k in metrics if k!="v1" and all(total(k,m)<=total("v1",m) for m in ("black","neutral"))]
    output["selected"] = max(legal,key=lambda k:(total(k,"goals"),-float(k)),default="v1")
    for name, mask in (("development",dev),("confirmation",confirm)):
        entries = output["results"][name] = {}
        for key, data in metrics.items():
            summary = entries[key] = average(data,mask)
            if name=="confirmation" and key in ("0","1",output["selected"]):
                summary["paired"] = {m:bootstrap((v-metrics["v1"][m])[mask],groups[rows][mask])
                                     for m,v in data.items()}
                summary["byFamily"] = {m:bootstrap((v-metrics["v1"][m])[mask],s.families[rows][mask])
                                       for m,v in data.items()}
    (OUT/"compact-node.json").write_text(json.dumps(output,indent=2)+"\n")
    print(output["timings"],output["selected"],output["parity"])
    for key,result in output["results"]["confirmation"].items():
        print(key, {k:v for k,v in result.items() if k != "paired"})


if __name__ == "__main__":
    main()
