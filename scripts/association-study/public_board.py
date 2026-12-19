"""Public observations, private labels and paired evaluation for association studies."""
from collections import defaultdict
from dataclasses import dataclass
import hashlib
import json
from pathlib import Path
import re

import numpy as np
from vectors import CACHE, DATA, EXPERIMENTS, TERMS, center, norm, load

ROOT = Path(".cache/strategy-study")
OUT = Path("docs/evaluations/association-study")
INDEX = {w: i for i, w in enumerate(TERMS)}
SOURCE = json.loads((CACHE / "turns.json").read_text())
CC, CONNECTOR, HUMAN = "culturalCodes", "connector", "strategyHumanClues"


def digest(file):
    with open(file, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def vectors(model):
    if model != "gemini2":
        return center(load(model))
    root = EXPERIMENTS / model
    meta = json.loads((root / "vector-metadata.json").read_text())
    assert meta["inputHash"] == DATA["inputHash"] and meta["model"] == "google/gemini-embedding-2"
    assert meta["dimensions"] == 768 and meta["taskPrefix"] == "task: sentence similarity | query: "
    raw = np.empty((len(TERMS), 768), dtype="<f4")
    end = 0
    for file in sorted((root / "vectors").glob("*.f32"), key=lambda f: int(f.stem.split("-")[0])):
        start, stop = map(int, file.stem.split("-"))
        assert start == end and stop > start
        raw[start:stop] = np.fromfile(file, "<f4").reshape(stop - start, 768)
        end = stop
    assert end == len(TERMS)
    return center(norm(raw))


def family(word):
    # Approximate English inflection families, independent of targets and guesses.
    s = re.sub("[^a-z]", "", word.lower())
    if s.endswith("ies") and len(s) >= 5:
        s = s[:-3] + "y"
    elif s.endswith("s") and len(s) > 3 and not s.endswith(("ss", "us", "is")):
        s = s[:-1]
    s = re.sub(r"(?<=...)(ing|ed|er|ly)$", "", s)
    if len(s) >= 4 and s[-1] == s[-2]:
        s = s[:-1]
    return s[:-1] if len(s) >= 4 and s.endswith("e") else s


def fold(word):
    h = hashlib.sha256(("treats-2026-12-19-v1|" + family(word)).encode()).hexdigest()
    return int(h[:8], 16) % 5


@dataclass(frozen=True)
class Public:
    clues: np.ndarray
    cards: np.ndarray
    mask: np.ndarray


def observed(rows):
    # The input is (clue, remaining words) only. Exact ties use lexical order.
    words = [sorted(set(board)) for _, board in rows]
    assert all(len(w) == len(row[1]) and w for w, row in zip(words, rows))
    clues = np.array([INDEX[c] for c, _ in rows])
    mask = np.arange(max(map(len, words)))[None, :] < np.array(list(map(len, words)))[:, None]
    cards = np.zeros(mask.shape, int)
    cards[mask] = [INDEX[w] for board in words for w in board]
    return Public(clues, cards, mask)


def score(p, matrix):
    values = np.empty(p.mask.shape, "f")
    for start in range(0, len(p.clues), 128):
        r = slice(start, start + 128)
        values[r] = np.einsum("nd,nkd->nk", matrix[p.clues[r]], matrix[p.cards[r]])
    return np.where(p.mask, values, -np.inf)


def rank(values, mask):
    assert np.isfinite(values[mask]).all()
    return np.argsort(-np.where(mask, values, -np.inf), axis=1, kind="stable")


class Study:
    def __init__(self):
        # The GPT and co-occurrence studies use different inference tasks.
        self.turns, self.source = [], []
        for source in (CC, CONNECTOR, HUMAN):
            rows = SOURCE["datasets"][source]
            self.turns += rows
            self.source.extend([source]*len(rows))
        self.source = np.asarray(self.source)
        self.public = observed([(t["clue"], t["remaining"]) for t in self.turns])
        self.families = np.array([family(t["clue"]) for t in self.turns])
        self.folds = np.array([fold(t["clue"]) for t in self.turns])
        self.boards = np.array(["|".join(sorted(t["remaining"])) for t in self.turns])
        is_cc = self.source == CC
        seal = is_cc & (self.folds == 0)
        dev = is_cc & (self.folds == 1) & ~np.isin(self.boards, self.boards[seal])
        train = is_cc & (self.folds >= 2) & ~np.isin(self.boards, self.boards[seal | dev])
        self.splits = dict(train=train, development=dev, confirmation=seal,
                           connector=self.source == CONNECTOR, strategy=self.source == HUMAN, allCC=is_cc)
        for a, b in ((train, seal), (dev, seal), (train, dev)):
            assert not (set(self.families[a]) & set(self.families[b]))
            assert not (set(self.boards[a]) & set(self.boards[b]))
        self.targets = np.zeros_like(self.public.mask)
        self.avoid = self.targets.copy()
        self.first = self.targets.astype(float)
        self.n = np.array([len(t["targets"]) for t in self.turns])
        self.actual = np.full(len(self.turns), np.nan)
        self.actual_first = np.full(len(self.turns), np.nan)
        for i, t in enumerate(self.turns):
            word_ids = {word: j for j, word in enumerate(sorted(t["remaining"]))}
            assert set(t["targets"]) <= set(word_ids) and len(set(t["targets"])) == self.n[i] > 0
            self.targets[i, [word_ids[w] for w in t["targets"]]] = True
            self.avoid[i, [word_ids[w] for w in t["avoid"] if w in word_ids]] = True
            for guesses in t["guessSets"] if "guessSets" in t else [t["guesses"]]:
                valid = [w for w in guesses if w in word_ids]
                if valid:
                    self.first[i, word_ids[valid[0]]] += 1
            if is_cc[i]:
                guesses = t["guesses"]
                self.actual[i] = len(set(guesses[:self.n[i]]) & set(t["targets"])) / self.n[i]
                if guesses:
                    self.actual_first[i] = float(guesses[0] in t["targets"])
        assert (self.targets.sum(1) == self.n).all()
        assert not (self.targets & self.avoid).any()
        assert np.all(self.n <= self.public.mask.sum(1))

    def measures(self, values):
        ordered = rank(values, self.public.mask)
        selected = np.arange(ordered.shape[1])[None, :] < self.n[:, None]
        hits = np.take_along_axis(self.targets, ordered, 1)
        recall = (hits & selected).sum(1) / self.n
        bad = np.take_along_axis(self.avoid, ordered, 1)
        actual = np.take_along_axis(self.first, ordered[:, :1], 1).ravel()
        return dict(recall=recall, exact=(recall == 1).astype(float),
                    multi=np.where(self.n > 1, recall, np.nan),
                    firstHit=hits[:, 0].astype(float),
                    firstAgreement=actual / np.where(self.first.sum(1) > 0, self.first.sum(1), np.nan),
                    avoid=(bad & selected).any(1).astype(float))


def average(metrics, mask):
    return {k: round(float(np.nanmean(m[mask])), 6) for k, m in metrics.items()
            if np.isfinite(m[mask]).any()}


def bootstrap(delta, groups, draws=5000, seed=12192026):
    """Resample groups; within each replicate weight original observations equally."""
    valid = np.isfinite(delta)
    _, group = np.unique(groups[valid], return_inverse=True)
    total = np.bincount(group, weights=delta[valid])
    size = np.bincount(group)
    rng = np.random.default_rng(seed)
    values = []
    for i in range(0, draws, 100):
        index = rng.integers(len(size), size=(min(100, draws-i), len(size)))
        values.extend(total[index].sum(1) / size[index].sum(1))
    return dict(n=int(valid.sum()), groups=len(size), delta=round(float(np.nanmean(delta)), 6),
                interval=np.quantile(values, [.025, .975]).round(6).tolist())


if __name__ == "__main__":
    study = Study()
    select = study.splits["allCC"]
    print({k: int(v.sum()) for k, v in study.splits.items()})
    print("Human prefix", np.mean(study.actual[select]))
    for model in ("gemini2", "gemma2", "bge-small"):
        sim = score(study.public, vectors(model))
        result = average(study.measures(sim), select)
        print(model, result)
        assert abs(result["recall"] - dict(zip(["gemini2","gemma2","bge-small"],
                                              [.702495,.682208,.558921]))[model]) < .00001
