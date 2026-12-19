"""Fixed additive rank corrections on the previously studied association models."""
import json
from pathlib import Path
from types import SimpleNamespace

import numpy as np
from generalization import opening_groups, partition
from interpretation import FLORIDA, LINKS, LM, combine, fit, load_lm
from public_board import CACHE, OUT, ROOT, Study, average, bootstrap, digest, vectors
from public_features import read_features
from residual import residual

# Each correction uses its own fitted logits and the corresponding embedding.
# An unlinked local control needs only the two projection matrices at inference.
RECIPES = {
    "Cloud links": ("gemini", LINKS, "Rank 16"),
    "All links": ("gemini", LINKS + FLORIDA, "All links + rank16"),
    "LM + links": ("gemini", LINKS + FLORIDA + LM, "LM + links + rank16"),
    "Local links": ("gemma", LINKS, "Local links + rank16"),
    "gemma": ("gemma", [], "Gemma + rank16"),
}
COMPARE = {
    "All links + rank16": ["All links", "Rank 16", "gemini"],
    "LM + links + rank16": ["LM + links", "Rank 16", "All links + rank16", "gemini"],
    "Local links + rank16": ["Local links", "gemma", "Gemma + rank16", "gemini"],
    "Gemma + rank16": ["gemma"],
}


def predict(public, features, embeddings, train, labels):
    context = SimpleNamespace(public=public, splits={"train": train})
    values = {"gemini": features["gemini_cos"], "gemma": features["gemma_cos"]}
    for base, (model, signals, key) in RECIPES.items():
        names = [model + "_cos", *signals]
        params = fit(names, features, public.mask, train, labels)
        logits = combine(features, params)
        if signals:
            values[base] = logits
        else:
            assert params[names[0]] > 0  # Temperature preserves the raw ranking.
        step = residual(context, embeddings[model], logits, labels, keep=16)
        values[key] = logits + .05 * step
    return values


def crossfit(s, features, embeddings, groups, starts):
    by_start = partition(starts, 5, "opening")
    opening_fold = np.array([by_start[w] for w in starts])[groups]
    cc = s.splits["allCC"]
    coverage = np.zeros(len(cc), dtype=int)
    scores = {}
    for family in range(5):
        for board in range(5):
            test = cc & (s.folds == family) & (opening_fold == board)
            train = cc & (s.folds != family) & (opening_fold != board)
            assert test.any() and train.any()
            assert not set(groups[train]) & set(groups[test])
            assert not set(s.families[train]) & set(s.families[test])
            predictions = predict(s.public, features, embeddings, train, s.targets & train[:, None])
            for name, value in predictions.items():
                if name not in scores:
                    scores[name] = np.full(value.shape, np.nan)
                scores[name][test] = value[test]
            coverage[test] += 1
        print("Completed clue partition", family, flush=True)
    assert np.array_equal(coverage, cc.astype(int))
    return scores


def summarize(measures, mask, families, boards, *, avoid):
    columns = ["recall"]
    if np.isfinite(measures["gemini"]["firstAgreement"][mask]).any():
        columns.append("firstAgreement")
    if avoid:
        columns.append("avoid")
    models = {k:average({m:v[m] for m in columns + ["multi", "exact"]}, mask)
              for k, v in measures.items()}
    paired = {}
    for candidate, baselines in COMPARE.items():
        paired[candidate] = {}
        for reference in baselines:
            contrasts = paired[candidate][reference] = {}
            for metric in columns:
                delta = (measures[candidate][metric] - measures[reference][metric])[mask]
                contrasts[metric] = dict(byFamily=bootstrap(delta, families[mask]),
                                         byBoard=bootstrap(delta, boards[mask]))
    return dict(turns=int(mask.sum()), families=len(set(families[mask])), boards=len(set(boards[mask])),
                models=models, paired=paired)


def check_parity(measures, mask, reference):
    assert mask.sum() == reference["turns"]
    comparisons = 0
    for model in ["gemini", *RECIPES, "Rank 16"]:
        observed = average(measures[model], mask)
        expected = reference["models"][model]
        for k in observed.keys() & expected.keys():
            assert observed[k] == expected[k], (model, k, observed[k], expected[k])
            comparisons += 1
        assert observed["recall"] == expected["recall"]
    return comparisons


def main():
    s = Study()
    features = read_features(s.public)
    features.update(load_lm(s.public))
    embeddings = {k:vectors(k+"2") for k in ("gemini", "gemma")}
    groups, starts, _ = opening_groups(s)
    public = json.loads((OUT/"public-boards.json").read_text())
    general = json.loads((OUT/"generalization.json").read_text())
    assert general["source"] == public["sources"] == digest(CACHE/"turns.json")

    # Reuse the original training population for a matched out-of-source comparison.
    train = s.splits["train"]
    direct = predict(s.public, features, embeddings, train, s.targets & train[:, None])
    check = predict(s.public, features, embeddings, train, s.targets)
    assert all(np.array_equal(v, check[k]) for k, v in direct.items())
    transfer = {k:s.measures(v) for k,v in direct.items()}
    parity = {key:check_parity(transfer, s.splits[key], public["results"][key])
              for key in ("confirmation", "connector", "strategy")}
    print("Transfer controls matched", parity, flush=True)

    scores = crossfit(s, features, embeddings, groups, starts)
    cc = s.splits["allCC"]
    # Only the CC rows come from the crossed fits. Fill other rows for validation.
    measures = {k:s.measures(np.where(cc[:, None], v, direct[k])) for k,v in scores.items()}
    parity["openings"] = check_parity(measures, cc, general["results"]["openings"])
    report = dict(
        purpose="Exploratory composition of fixed components on previously evaluated turns.",
        method="Each branch receives one rank-16 step with multiplier 0.05 on its own listwise logits. Gemma alone uses a fitted positive temperature before the step. No parameter sweep.",
        scoring="Mean intended recall in top N using target count as a proxy for N. First agreement averages valid first choices per turn. Avoid measures any black card in the prefix. Unavailable labels are omitted.",
        design="Cultural Codes excludes the tested opening and clue partitions from every fit in a five-by-five grid. Connector and Strategy use the original 4450 Cultural Codes training turns only. Confirmation is used only for control parity.",
        uncertainty="Candidate minus reference, 5000 paired percentile bootstraps separately by approximate clue family and board. Initial boards for Cultural Codes, exact visible sets otherwise. Fixed predictions, nominal 95% intervals without multiplicity adjustment.",
        source=general["source"], parityChecks=parity,
        inputs={name:digest(ROOT/name) for name in ("features.json", "graph.json", "word-all.json")},
        scripts={name:digest(Path(__file__).with_name(name)) for name in (
            "combination.py", "generalization.py", "interpretation.py", "residual.py",
            "public_board.py", "public_features.py")},
        results={"openings": summarize(measures, cc, s.families, groups, avoid=True)})
    for name in ("connector", "strategy"):
        report["results"][name] = summarize(transfer, s.splits[name], s.families, s.boards, avoid=False)
    for name, part in report["results"].items():
        print(name, {k:v["recall"] for k,v in part["models"].items()})
    (OUT/"combination.json").write_text(json.dumps(report, indent=2, allow_nan=False)+"\n")


if __name__ == "__main__":
    main()
