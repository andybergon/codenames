"""Confirm frozen interpretation candidates against plain 768-d Gemini on visible boards."""
import json
from pathlib import Path

import numpy as np
from public_board import (Study, CC, ROOT, CACHE, OUT, DATA, SOURCE, Public,
                          average, score, vectors, digest, bootstrap, norm)
from public_features import read_features
from interpretation import load_lm, combine, train
from residual import residual

PRIMARY = "Cloud links"
SECONDARY = ["Rank 16", "LM + links", "Pack int8"]
FROZEN = [PRIMARY, *SECONDARY, "Local links", "BGE links", "gemma", "BGE", "Whiten",
          "All links", "Learned blend", "LM + Gemini"]


def byte_rows(x):
    return norm(np.rint(x*(127/np.abs(x).max(1,keepdims=True))).astype(np.int8).astype("f"))


def pack_score(p, gemini, features, weights):
    # Missing prompts can get their direct similarity, but no cached graph bonus.
    coef = weights["gemini_cos"]
    corrections = {k:v/coef for k, v in weights.items() if k != "gemini_cos"}
    graph = np.clip(np.rint(256*combine(features, corrections)), -127, 127)/256
    direct = score(p, byte_rows(gemini))
    return direct + np.where(p.clues[:,None] < 30000, graph, 0)


def summary(s, vals, part, metrics):
    stats = average(vals, part)
    if not (s.source[part] == CC).all():
        stats.pop("avoid", None)
    if metrics is not None:
        stats["paired"] = {}
        for k in ("recall", "multi", "exact", "firstAgreement", "avoid", "firstHit"):
            if k not in stats:
                continue
            delta = vals[k][part]-metrics[k][part]
            stats["paired"][k] = bootstrap(delta, s.families[part])
            if k == "recall":
                stats["paired"][k]["board"] = bootstrap(delta, s.boards[part])
    return stats


def evaluate():
    s = Study()
    p = s.public
    f = read_features(p)
    f.update(load_lm(p))
    configs, values = train(s, f, True)
    gemini = vectors("gemini2")
    values["Rank 16"] = values[PRIMARY] + .05*residual(s, gemini, values[PRIMARY], s.targets)
    values["Pack int8"] = pack_score(p, gemini, f, configs[PRIMARY])
    # Negative control: permute the clue on the same board at the same intended count.
    dev = s.splits["development"]
    changed = p.clues.copy()
    rng = np.random.default_rng(1284)
    for n in np.unique(s.n):
        ids = np.flatnonzero(dev & (s.n == n))
        changed[ids] = rng.permutation(changed[ids])
    shuffled = score(Public(changed, p.cards, p.mask), gemini)
    assert np.array_equal(s.measures(values["gemini"])["recall"], s.measures(score(p, gemini))["recall"])
    metrics = {k:s.measures(v) for k,v in values.items()}
    select = s.splits["confirmation"]
    train_set = s.splits["train"]
    known = np.isin(s.families, s.families[train_set | dev])
    subsets = dict(confirmation=select, connector=s.splits["connector"], strategy=s.splits["strategy"],
                   novelConnector=s.splits["connector"] & ~known, novelStrategy=s.splits["strategy"] & ~known,
                   cached=select & (p.clues < 30000), missing=select & (p.clues >= 30000),
                   allCC=s.splits["allCC"])
    report = dict(primary=PRIMARY, secondary=SECONDARY, policy="public remaining, top intended N, lexical ties",
                  uncertainty="5,000 percentile pairs by approximate clue stem and separately by exact visible word set, seed 12192026",
                  metadata={k:SOURCE["metadata"][k] for k in [CC, "connector","strategyHumanClues"]},
                  termsHash=DATA["inputHash"], sources=digest(CACHE/"turns.json"),
                  scripts={name:digest(Path(__file__).with_name(name)) for name in [
                      "public_board.py", "public_features.py", "association_graph.py", "interpretation.py",
                      "word_language.py", "residual.py", "validate-interpretation.py"]},
                  inputs=json.loads((ROOT / "features.json").read_text()), lm=json.loads((ROOT/"word-all.json").read_text()),
                  graph=json.loads((ROOT/"graph.json").read_text()),
                  counts={k:int(v.sum()) for k,v in s.splits.items()},
                  controls=dict(shuffled=average(s.measures(shuffled),dev),
                                chance=round(float((s.n[dev]/s.public.mask.sum(1)[dev]).mean()),6)),
                  development={k:average(v,dev) for k,v in metrics.items()},
                  rankStudy=json.loads((ROOT/"residual.json").read_text()), results={})
    # Coefficients and real rows stay private. Persist aggregate metrics only.
    for name, part in subsets.items():
        bucket = dict(turns=int(part.sum()), families=len(set(s.families[part])),
                      boards=len(set(s.boards[part])), multi=int((part & (s.n>1)).sum()),
                      models={})
        if np.all(s.source[part] == CC):
            bucket["human"] = dict(recall=round(float(np.mean(s.actual[part])),6),
                                   firstHit=round(float(np.nanmean(s.actual_first[part])),6),
                                   firstN=int(np.isfinite(s.actual_first[part]).sum()))
        ref = metrics["gemini"]
        bucket["models"]["gemini"] = summary(s, ref, part, None)
        # The all-turn bucket includes the training partition. Only publish
        # unfitted controls there. generalization.py computes cross-fit scores.
        eligible = ["gemma", "BGE"] if name=="allCC" else FROZEN
        for key in eligible:
            paired = key in [PRIMARY,*SECONDARY] and name in ("confirmation","connector","strategy")
            bucket["models"][key] = summary(s, metrics[key], part, ref if paired else None)
        for left, right in [("gemma","Local links"),("BGE","BGE links")]:
            if name in ("confirmation","connector","strategy"):
                bucket["models"][right]["ownDelta"] = bootstrap(
                    (metrics[right]["recall"]-metrics[left]["recall"])[part], s.families[part])
        report["results"][name] = bucket
        print(name, bucket["turns"], {k:bucket["models"][k]["recall"] for k in ["gemini", *eligible[:6]]},flush=True)
    (OUT / "public-boards.json").write_text(json.dumps(report,indent=2)+"\n")
    return report


if __name__ == "__main__":
    evaluate()
