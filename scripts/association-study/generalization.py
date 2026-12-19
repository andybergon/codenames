"""Sensitivity analysis on existing Cultural Codes turns, with no new model selection."""
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
from types import SimpleNamespace

import numpy as np
from interpretation import FLORIDA, LINKS, LM, combine, fit, load_lm
from public_board import CACHE, OUT, ROOT, TERMS, Study, bootstrap, digest, rank, vectors
from public_features import read_features
from residual import residual

BASES = {"Cloud links": "gemini", "Rank 16": "gemini", "Local links": "gemma",
         "All links": "gemini", "LM + links": "gemini", "Shuffled links": "gemini"}


def opening_groups(study):
    """Recover the one 25-word opening containing each player's remaining words."""
    ids = np.flatnonzero(study.splits["allCC"])
    boards = {i: frozenset(study.turns[i]["remaining"]) for i in ids}
    starts = sorted(tuple(sorted(b)) for b in set(boards.values()) if len(b) == 25)
    sets = list(map(frozenset, starts))
    groups = np.full(len(study.turns), -1)
    sides = defaultdict(list)
    for i, words in boards.items():
        # Require a unique opening. Never break ambiguity using a hidden field.
        groups[i], = [j for j, b in enumerate(sets) if words <= b]
        # Keys are used only for the descriptive audit below.
        sides[groups[i], frozenset(study.turns[i]["avoid"])].append(i)
    by_start = defaultdict(list)
    adjacent = follows = 0
    for (group, _), rows in sides.items():
        by_start[group].append({boards[i] for i in rows if len(boards[i]) < 25})
        for i, j in zip(rows, rows[1:]):
            adjacent += 1
            follows += boards[i].difference(study.turns[i]["guesses"]) == boards[j]
    assert all(len(pairs) == 2 for pairs in by_start.values())
    original = study.splits
    audit = dict(openings=len(starts), turns=len(ids), uniqueVisibleSets=len(set(boards.values())),
                 twoKeyOpenings=len(by_start), adjacentWithinKey=adjacent, sameKeyFollowsGuesses=follows,
                 sharedLaterStates=sum(bool(a & b) for a, b in by_start.values()),
                 confirmationTurnsSharingOpeningWithTraining=int(np.isin(
                     groups[original["confirmation"]], groups[original["train"]]).sum()))
    return groups, starts, audit


def partition(keys, width, salt):
    """Balance counts of distinct keys with a deterministic hash ordering."""
    def value(key):
        return sha256(f"treats-2026-12-19|{salt}|{key}".encode()).digest()
    return {key: i % width for i, key in enumerate(sorted(keys, key=value))}


def predict(public, features, embeddings, train, targets, shuffled):
    local = SimpleNamespace(public=public, splits={"train": train})

    def reg(names, labels=targets):
        return combine(features, fit(names, features, public.mask, train, labels))

    graph = reg(["gemini_cos", *LINKS])
    return {"gemini": features["gemini_cos"], "gemma": features["gemma_cos"],
            "Cloud links": graph, "Local links": reg(["gemma_cos", *LINKS]),
            "Rank 16": graph + .05 * residual(local, embeddings, graph, targets, keep=16),
            "All links": reg(["gemini_cos", *LINKS, *FLORIDA]),
            "LM + links": reg(["gemini_cos", *LINKS, *FLORIDA, *LM]),
            "Shuffled links": reg(["gemini_cos", *LINKS], shuffled)}


def summarize(study, groups, hits, test, extra):
    recalls = {key: value[test].sum(1) / study.n[test] for key, value in hits.items()}

    def paired(values, reference):
        delta = values - recalls[reference]
        return dict(reference=reference, byOpening=bootstrap(delta, groups[test]),
                    byFamily=bootstrap(delta, study.families[test]))

    models = {}
    for key, values in recalls.items():
        result = dict(recall=round(float(values.mean()), 6))
        if key in BASES:
            result.update(paired(values, BASES[key]))
        if key in ("Rank 16", "All links", "LM + links"):
            result["increment"] = paired(values, "Cloud links")
        if key == "LM + links":
            result["languageIncrement"] = paired(values, "All links")
            result["versusRank16"] = paired(values, "Rank 16")
        if key in extra:
            result.update({k:round(float(np.nanmean(v[test])), 6) for k,v in extra[key].items()})
        models[key] = result
    return dict(turns=int(test.sum()), intendedCards=int(study.n[test].sum()),
                chance=round(float((study.n[test] / study.public.mask[test].sum(1)).mean()), 6),
                models=models)


def run(study, inputs, groups, starts, mode):
    p, cc = study.public, study.splits["allCC"]
    hits = defaultdict(lambda: np.zeros_like(study.targets))
    extra = defaultdict(lambda: {k:np.full(len(cc), np.nan)
                                 for k in ("shuffledTestRecall", "firstAgreement", "avoid")})
    coverage = np.zeros_like(study.targets, dtype=np.int16)
    sizes, folds = [], []
    if mode == "original":
        cc = study.splits["confirmation"]
        splits = [(study.splits["train"], cc, study.targets & cc[:, None])]
    else:
        if mode == "openings":
            by_start = partition(starts, 5, "opening")
            partitions = np.array([by_start[w] for w in starts])
            tests = [(cc & (partitions[groups] == k), cc & (partitions[groups] != k),
                      study.targets) for k in range(5)]
        elif mode == "cards":
            blocks = partition({w for board in starts for w in board}, 25, "card")
            lookup = np.array([blocks.get(word, -1) for word in TERMS])
            assert len(blocks) == 100
            tests = []
            for k in range(25):
                selected = (lookup[p.cards] == k) & study.targets
                blocked = np.array([any(blocks[w] == k for w in words) for words in starts])
                train = cc & ~blocked[groups] & (lookup[p.clues] != k)
                assert not np.any((lookup[p.cards[train]] == k) & p.mask[train])
                tests.append((cc & selected.any(1), train, selected))
        else:
            raise ValueError(mode)
        splits = [(train & (study.folds != f), test & (study.folds == f), selected)
                  for f in range(5) for test, train, selected in tests]
    features, embeddings, shuffled = inputs
    for index, (train, test, selected) in enumerate(splits):
        assert train.any() and test.any()
        assert not set(study.families[train]) & set(study.families[test])
        assert not set(study.boards[train]) & set(study.boards[test])
        if mode != "original":
            assert not set(groups[train]) & set(groups[test])
        sizes.append(int(train.sum()))
        scores = predict(p, features, embeddings, train, study.targets & train[:, None], shuffled & train[:, None])
        if mode == "original":
            # Hiding every nontraining label must preserve every inferred score.
            check = predict(p, features, embeddings, train, study.targets, shuffled)
            assert all(np.array_equal(check[key], scores[key]) for key in scores)
        coverage[test] += selected[test]
        for name, value in scores.items():
            ordered = rank(value[test], p.mask[test])
            chosen = np.zeros_like(ordered, dtype=bool)
            np.put_along_axis(chosen, ordered, np.arange(chosen.shape[1]) < study.n[test, None], 1)
            hits[name][test] |= chosen & selected[test]
            if mode != "cards":
                # These diagnostics need a single fitted ranker for the whole turn.
                e = extra[name]
                e["shuffledTestRecall"][test] = (chosen & shuffled[test]).sum(1) / study.n[test]
                e["avoid"][test] = (chosen & study.avoid[test]).any(1)
                first = study.first[test]
                top = np.take_along_axis(first, ordered[:, :1], 1).ravel()
                e["firstAgreement"][test] = top / np.where(first.sum(1) > 0, first.sum(1), np.nan)
        if mode != "original" and (index+1) % (len(splits)//5) == 0:
            f = len(folds)
            part = cc & (study.folds == f)
            folds.append(dict(fold=f, turns=int(part.sum()), recall={
                key: round(float(np.mean(v[part].sum(1) / study.n[part])), 6) for key, v in hits.items()}))
            print(mode, folds[-1], flush=True)
    assert np.array_equal(coverage, study.targets & cc[:, None])
    report = summarize(study, groups, hits, cc, extra)
    report.update(fits=len(sizes), trainMin=min(sizes), trainMax=max(sizes), folds=folds)
    return report


def main():
    s = Study()
    groups, starts, audit = opening_groups(s)
    features = read_features(s.public)
    features.update(load_lm(s.public))
    random = np.random.default_rng(7461)
    shuffled = s.targets.copy()
    for i in np.flatnonzero(s.splits["allCC"]):
        active = s.public.mask[i]
        shuffled[i, active] = random.permutation(shuffled[i, active])
    assert np.array_equal(shuffled.sum(1), s.n)
    inputs = features, vectors("gemini2"), shuffled
    results = {}
    for mode in ("original", "openings", "cards"):
        results[mode] = run(s, inputs, groups, starts, mode)
        if mode == "original":
            expected = json.loads((OUT / "public-boards.json").read_text())["results"]["confirmation"]["models"]
            for name, result in results[mode]["models"].items():
                if name != "Shuffled links":
                    assert result["recall"] == expected[name]["recall"]
    report = dict(
        purpose="Sensitivity on reused Cultural Codes turns. All recipes fixed before cross-fitting.",
        method="Mean per-turn top-N intended recall on the complete remaining board. Every target assessed once.",
        original="Same family and exact-set split as public-boards.json, with initial-board clustering added.",
        openings="Cross five clue-family partitions with five initial-board partitions. Exclude both from fitting.",
        cards="Cross five clue-family partitions with 25 groups of four words. Each target is scored with its entire group excluded from training openings and clues. Distinct targets on one turn can use different fits. Frozen vectors and graph still contain these words.",
        uncertainty="Paired 95% percentile intervals over 5,000 bootstraps of either clue families or opening boards. Predictions fixed, with no refitting inside the intervals.",
        controls="Shuffled links randomizes training target positions but retains frozen semantic features. ShuffledTestRecall randomizes evaluation targets within each board. Hiding all nontraining labels leaves original predictions bit-identical.",
        audit=audit, results=results,
        source=digest(CACHE / "turns.json"), inputs={name:digest(ROOT / name) for name in [
            "features.json", "graph.json", "word-all.json"]},
        scripts={name:digest(Path(__file__).with_name(name)) for name in [
            "generalization.py", "public_board.py", "residual.py", "interpretation.py", "public_features.py"]})
    (OUT / "generalization.json").write_text(json.dumps(report, indent=2)+"\n")


if __name__ == "__main__":
    main()
