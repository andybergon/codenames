"""Audit related clues crossing folds and isolate their effect on the existing CC study."""
from collections import Counter, defaultdict
from itertools import combinations
import json
from pathlib import Path
import subprocess
from types import SimpleNamespace

import numpy as np
from scipy import sparse
from combination import crossfit
from generalization import opening_groups, partition
from interpretation import load_lm
from public_board import CACHE, OUT, ROOT, Study, average, bootstrap, digest, family, fold, vectors
from public_features import read_features

SOURCE = Path("src/generated/english-word-relations.js")
BASE = {"Cloud links": "gemini", "Rank 16": "gemini", "LM + links": "gemini",
        "LM + links + rank16": "gemini", "Local links": "gemma", "Local links + rank16": "gemma"}
METRICS = ("recall", "firstAgreement", "avoid")


def components(s):
    cc = s.splits["allCC"]
    rows = np.array([t["clue"].strip().lower() for t in s.turns])
    counts = Counter(rows[cc])
    words = sorted(counts)
    index = {w:i for i,w in enumerate(words)}
    old = defaultdict(list)
    for w in words:
        old[family(w)].append(w)
    stems = {pair for siblings in old.values() for pair in combinations(siblings, 2)}
    # Some entries only exist in one direction. Retain each observed pair once.
    js = f'import {{ENGLISH_WORD_RELATIONS as m}} from "./{SOURCE}";process.stdout.write(JSON.stringify([...m]));'
    mapping = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", js]))
    links = {tuple(sorted((u.lower(), v.lower()))) for u, values in mapping for v in values
             if u.lower() in index and v.lower() in index and u.lower() != v.lower()}
    edges = links | stems
    a, b = zip(*[(index[u], index[v]) for u,v in edges], strict=True)
    matrix = sparse.coo_matrix((np.ones(len(a)), (a,b)), shape=(len(words), len(words)))
    n, labels = sparse.csgraph.connected_components(matrix, directed=False)
    groups = defaultdict(list)
    for w, label in zip(words, labels, strict=True):
        groups[label].append(w)
    # The first member anchors the previous fold. Clusters already contained in
    # one fold cannot change fold under this rule. Selection is label independent.
    owner = {w:group[0] for group in groups.values() for w in group}
    assert len(groups) == n and len(owner) == len(words)
    assert all(owner[u] == owner[v] for u,v in edges)
    strict = np.array([index[owner[w]] if active else -1 for w,active in zip(rows,cc,strict=True)])
    folds = np.array([fold(owner[w]) if active else -1 for w,active in zip(rows,cc,strict=True)])
    assert np.array_equal(s.folds[cc], np.array([fold(w) for w in rows[cc]]))
    assert all(fold(owner[u]) == fold(owner[v]) for u,v in links)
    joined = [g for g in groups.values() if len(set(map(family, g))) > 1]
    across = [g for g in joined if len(set(map(fold, g))) > 1]
    changed = cc & (s.folds != folds)
    assert all(w in {v for g in across for v in g} for w in rows[changed])
    crossing = {(u,v) for u,v in links if fold(u) != fold(v)}
    direct_endpoints = {w for pair in crossing for w in pair}
    original_train, confirmation = (set(rows[s.splits[k]]) for k in ("train", "confirmation"))
    leaked = {u for u,v in crossing if u in confirmation and v in original_train}
    leaked.update(v for u,v in crossing if v in confirmation and u in original_train)

    def sizes(gs):
        return dict(groups=len(gs), words=sum(map(len, gs)), maxWords=max(map(len, gs)),
                    turns=sum(counts[w] for g in gs for w in g),
                    maxTurns=max(sum(counts[w] for w in g) for g in gs))

    audit = dict(relationKeys=len(mapping), observedRelationPairs=len(links),
                 relationPairsInsideOldFamily=len(links & stems), relationPairsAcrossOldFolds=len(crossing),
                 crossFoldFraction=round(len(crossing)/len(links), 6), relationPairsAcrossNewFolds=0,
                 wordsOnCrossFoldPairs=len(direct_endpoints),
                 turnsOnCrossFoldPairs=sum(counts[w] for w in direct_endpoints),
                 originalConfirmationTurnsWithDirectTrainingLink=sum(counts[w] for w in leaked),
                 original=sizes(old.values()), strict=sizes(groups.values()), joined=sizes(joined),
                 acrossOldFolds=sizes(across), reassignedTurns=int(changed.sum()),
                 reassignedWords=len(set(rows[changed])))
    return strict, folds, audit


def main():
    s = Study()
    cc = s.splits["allCC"]
    strict, folds, audit = components(s)
    groups, starts, _ = opening_groups(s)
    opening = partition(starts, 5, "opening")
    boards = np.array([opening[w] for w in starts])[groups]
    for f in range(5):
        for b in range(5):
            train = cc & (folds != f) & (boards != b)
            test = cc & (folds == f) & (boards == b)
            assert not set(s.families[train]) & set(s.families[test])
            assert not set(strict[train]) & set(strict[test])
            assert not set(groups[train]) & set(groups[test])
    control = json.loads((OUT/"combination.json").read_text())
    assert control["source"] == digest(CACHE/"turns.json")
    features = read_features(s.public)
    features.update(load_lm(s.public))
    embeddings = {k:vectors(k+"2") for k in ("gemini", "gemma")}

    def evaluate(families, assignment):
        view = SimpleNamespace(splits=s.splits, public=s.public, targets=s.targets,
                               families=families, folds=assignment)
        scores = crossfit(view, features, embeddings, groups, starts)
        return {k:s.measures(np.where(cc[:, None], scores[k], 0)) for k in ("gemini", "gemma", *BASE)}

    old = evaluate(s.families, s.folds)
    for name, metrics in old.items():
        assert average({m:metrics[m] for m in METRICS}, cc) == {
            m:control["results"]["openings"]["models"][name][m] for m in METRICS}
    new = evaluate(strict, folds)
    models = {}
    for name, metrics in new.items():
        row = models[name] = average({m:metrics[m] for m in METRICS}, cc)
        if name in BASE:
            row["reference"] = BASE[name]
            for label, other in (("vsRaw", new[BASE[name]]), ("vsOriginalSplit", old[name])):
                row[label] = {m:bootstrap((metrics[m] - other[m])[cc], strict[cc]) for m in METRICS}
        else:
            assert all(np.array_equal(metrics[m][cc], old[name][m][cc], equal_nan=True) for m in METRICS)
        print(name, row["recall"], row.get("vsOriginalSplit", {}).get("recall", {}).get("delta", 0))
    report = dict(
        purpose="Sensitivity on reused Cultural Codes turns, retaining the combination.py recipes.",
        grouping="Connected components over observed lowercase clue strings. Edges join equal prior family() values or a direct relation in either direction in the generated English map. A component inherits its lexicographically first clue's prior fold.",
        limitation="The generated map covers project vocabulary. No edges are inferred through unobserved words. A crossing link is potential exposure, not proof the fit used information from the relative.",
        design="Both schemes refit the same five-by-five grid excluding the tested clue group partition and the entire opening partition. Original recall, first agreement and avoid aggregates match combination.json.",
        uncertainty="Strict minus raw or strict minus prior split on identical turns. 5000 paired percentile bootstraps by strict component. Nominal 95% intervals conditional on the fitted predictions.",
        source=control["source"], relations=digest(SOURCE), control=digest(OUT/"combination.json"),
        scripts={name:digest(Path(__file__).with_name(name)) for name in (
            "strict-families.py", "combination.py", "generalization.py", "public_board.py",
            "interpretation.py", "residual.py", "public_features.py")},
        inputs={name:digest(ROOT/name) for name in ("features.json", "graph.json", "word-all.json")},
        audit=audit, models=models)
    (OUT/"strict-families.json").write_text(json.dumps(report, indent=2, allow_nan=False)+"\n")


if __name__ == "__main__":
    main()
