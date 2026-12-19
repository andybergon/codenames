"""Shadow individual recorded turns with Treats' real decision to pass."""
import json
from pathlib import Path
import subprocess

import numpy as np
from public_board import Study, OUT, ROOT, average, bootstrap, digest, score, vectors, norm
from public_features import read_features
from interpretation import combine, fit, LINKS
from residual import residual

SCRIPT = Path(__file__).with_name("public-guesses.mjs")


def ranks_only(values, base, mask):
    """Match the original score at every rank. Only the identity of the card changes."""
    where = np.argsort(np.argsort(-np.where(mask,values,-np.inf), axis=1, kind="stable"), axis=1, kind="stable")
    return np.take_along_axis(-np.sort(-np.where(mask, base, -np.inf), axis=1), where, axis=1)


def decide(values, public, n, rows):
    items = [dict(number=int(n[i]), scores=values[i, public.mask[i]].tolist()) for i in rows]
    return json.loads(subprocess.check_output(["node", str(SCRIPT)], input=json.dumps(items, allow_nan=False).encode()))


def outcomes(s, rows, decisions):
    results = []
    for i, picks in zip(rows, decisions, strict=True):
        t = s.turns[i]
        words = sorted(t["remaining"])
        correct = target = black = neutral = 0
        assert len(set(picks)) == len(picks) <= s.n[i]
        for j in picks:
            w = words[j]
            if w in t["avoid"]:
                black = 1
                break
            if w in t["neutral"]:
                neutral = 1
                break
            correct += 1
            target += w in t["targets"]
        results.append([correct, target, correct == s.n[i], black, neutral, len(picks) == 0,
                        correct < s.n[i] and not (black or neutral)])
    keys = ["goalCards", "intendedCards", "allSafe", "black", "neutral", "noPick", "passBeforeN"]
    return dict(zip(keys, np.array(results).T))


def main():
    s = Study()
    p = s.public
    f = read_features(p)
    g = vectors("gemini2")
    coefficients = fit(["gemini_cos", *LINKS], f, p.mask, s.splits["train"], s.targets)
    learned = combine(f, coefficients)
    base = f["gemini_cos"]
    scale = coefficients["gemini_cos"]
    graph = learned/scale
    corrected = (learned+.05*residual(s,g,learned,s.targets))/scale
    x = norm(np.rint(g * (127/np.abs(g).max(1,keepdims=True))).astype(np.int8).astype("f"))
    quantized = score(p,x)
    packed = quantized+np.where(p.clues[:,None]<30000,np.clip(np.rint((graph-base)*256),-127,127)/256,0)
    values = {"Gemini":base, "Links ranked":ranks_only(graph,base,p.mask),
              "Links adjusted":graph, "Rank 16 ranked":ranks_only(corrected,base,p.mask),
              "Rank 16 adjusted":corrected, "Int8 adjusted":packed,
              "Int8 ranked":ranks_only(packed,quantized,p.mask)}
    rows = np.flatnonzero(s.splits["allCC"])
    preds = {k:decide(v,p,s.n,rows) for k,v in values.items()}
    for key in ["Links ranked","Rank 16 ranked"]:
        assert list(map(len,preds[key])) == list(map(len,preds["Gemini"]))
    report = dict(assumptions="Each turn starts at the recorded visible board. Unknown scores. Number equals the intended count. Stop at first tan or black. Independent turns, no synthetic continuation.",
                  policy=digest("src/play/bots.js"), adapter=digest(SCRIPT), scoring=digest(__file__),
                  results={})
    valid = np.zeros(len(s.turns), dtype=bool)
    for i in rows:
        t = s.turns[i]
        hazards = set(t["neutral"]+t["avoid"])
        valid[i] = hazards.issubset(t["remaining"]) and not hazards.intersection(t["guesses"][:-1])
    assessment = {k:outcomes(s, rows, v) for k,v in preds.items()}
    for name, mask in {"confirmation":s.splits["confirmation"], "complete":s.splits["confirmation"] & valid,
                       "multi":s.splits["confirmation"] & (s.n>1)}.items():
        local = mask[rows]
        record = {"n":int(local.sum()), "models":{}}
        for key, metrics in assessment.items():
            summary = average(metrics, local)
            if name == "confirmation" and key != "Gemini":
                summary["paired"] = {m:bootstrap((metrics[m]-assessment["Gemini"][m])[local], s.families[rows][local])
                                     for m in metrics}
            record["models"][key] = summary
            if name == "confirmation":
                print(key, {k:v for k,v in summary.items() if k != "paired"},flush=True)
        report["results"][name] = record
    (OUT/"public-turns.json").write_text(json.dumps(report,indent=2)+"\n")


if __name__ == "__main__":
    main()
