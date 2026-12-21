"""Independent post-freeze retrieval checks, separate from gameplay and selection."""

from collections import defaultdict

import duckdb
import numpy as np
from external import EXPECTED, clean
from jobs import DIAGNOSTICS
from quality_common import (
    CACHE,
    DOC,
    IDS,
    LOCK,
    OLD,
    START,
    N,
    W,
    digest,
    features,
    legal,
    load,
    save,
)
from statistics_it import interval, weights


def sources(allowed):
    assert digest(OLD / "human.json") == LOCK["inputs"]["human.json"]
    index = load(OLD / "human.json")["summaries"]
    for key in ["direct", "back"]:
        file = OLD / (key + ".json")
        assert digest(file) == index[key]["sha256"]
        links = {(i - START, j) for i, j, _ in load(file) if i >= START and allowed[i - START, j]}
        is_reverse = key == "back"
        yield "padova" + key.capitalize(), is_reverse, links
    for part, pin in EXPECTED.items():
        source = OLD / "sources" / f"ghig-{part}.parquet"
        assert digest(source) == pin
        table = duckdb.read_parquet(str(source))
        assert table.columns == ["w1", "w2", "w3", "w4", "w5", "choices", "label"]
        direct, reverse = set(), set()
        for *inputs, answers, label in table.fetchall():
            solution = IDS.get(clean(answers[label]), -1)
            for cue in inputs:
                hint = IDS.get(clean(cue), -1)
                if hint >= START and 0 <= solution < W and allowed[hint - START, solution]:
                    direct.add((hint - START, solution))
                if solution >= START and 0 <= hint < W and allowed[solution - START, hint]:
                    reverse.add((solution - START, hint))
        yield "puzzle" + part.capitalize() + "Hints", False, direct
        yield "puzzle" + part.capitalize() + "Answers", False, reverse


def top(scores, positives, k):
    # Expected hit when tied items are uniformly ordered, not arbitrary IDs.
    values = scores[positives]
    better = (scores[:, None] > values).sum(0)
    tied = (scores[:, None] == values).sum(0)
    return float(np.mean(np.clip((k - better) / tied, 0, 1)))


def evaluate(scores, eligible, links, backward):
    grouped = defaultdict(list)
    for i, j in sorted(links):
        assert eligible[i, j]
        src, dest = (j, i) if backward else (i, j)
        grouped[src].append(dest)
    ks = [20, 100] if backward else [5, 16]
    out = {k: [] for k in ks}
    chance = {k: [] for k in ks}
    for cue, answers in sorted(grouped.items()):
        valid = eligible[:, cue] if backward else eligible[cue]
        vec = scores[:, cue] if backward else scores[cue]
        assert np.all(valid[answers])
        values = np.where(valid, vec, -np.inf)
        for k in ks:
            out[k].append(top(values, answers, k))
            chance[k].append(k / valid.sum())
    return {k: np.asarray(out[k]) for k in ks}, {k: float(np.mean(chance[k])) for k in ks}


def grids(freeze):
    yield "wide", features("support")[START:]
    for name in ["revised", *DIAGNOSTICS]:
        key = freeze["policies"][name]["bank"] + "/support.f32"
        file = CACHE / "tables" / key
        assert digest(file) == freeze["tables"][key]
        yield name, np.memmap(file, dtype="<f4", mode="r", shape=(N, W))[START:]


def summarize():
    f = DOC / "freeze.json"
    frozen = load(f)
    assert frozen["scripts"]["validation.py"] == digest(__file__)
    use = legal()[START:]
    out = {}
    for source, reverse, links in sources(use):
        result = {}
        for name, grid in grids(frozen):
            scores, chance = evaluate(grid, use, links, reverse)
            if name == "wide":
                base = scores
            result[name] = {
                k: {
                    "recall": float(v.mean()),
                    "difference": interval(float((v - base[k]).mean()), weights(len(v)) @ (v - base[k])),
                }
                for k, v in scores.items()
            }
        out[source] = {
            "pairs": len(links),
            "groups": len(next(iter(scores.values()))),
            "random": chance,
            "search": "clues" if reverse else "cards",
            "results": result,
        }
        print(
            source, len(links), {k: [round(result[arm][k]["recall"], 4) for arm in ["wide", "revised"]] for k in scores}
        )
    save(
        DOC / "lexical-validation.json",
        {
            "selection": digest(f),
            "statistics": out,
            "note": "Equal weight per source cue. Legal exact-vocabulary links only. Average over slot ties. "
            "Intervals resample cues. Padova direct uses the extra word as a cue, Padova back the card. "
            "Puzzle hints and answers name the role of the extra word. No Padova bonus applied to any score.",
        },
    )


if __name__ == "__main__":
    summarize()
