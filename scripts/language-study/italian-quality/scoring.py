"""Clue-only semantic rescoring rules. No board, player or outcome inputs."""

import argparse
import csv
from pathlib import Path

import numpy as np
from evidence import grade_grid, lexical
from pack import materialize, pack
from quality_common import (
    CACHE,
    START,
    TAIL,
    W,
    aligned,
    clip,
    digest,
    features,
    from_matrix,
    load,
)
from uniform import orthographic

# Distinct controls isolate transfer, grades and translated meanings. The
# final three hypotheses change how strongly the same evidence is trusted.
RULES = ("ratings", "gloss", "grounded", "precise", "pace", "bilingual", "consensus")
SWOW = Path(".cache/strategy-study/external/r123.csv")
PIN = "2abcec263a2f9e9e3edf7711761b54e18b379a7b46e18eec138a4d14df4c7fc4"


def translated_norms(en):
    # Private ablation only. Require exact whole glosses. Never use a missing
    # English association as negative evidence about an Italian expression.
    from collections import defaultdict

    assert digest(SWOW) == PIN
    mapped = defaultdict(list)
    for i, word in enumerate(en):
        if word:
            mapped[word.lower()].append(i)
    x = np.zeros((TAIL, W), dtype="f")
    with SWOW.open(encoding="utf-8-sig") as file:
        for record in csv.DictReader(file):
            a = mapped.get(record["cue"].lower())
            b = mapped.get(record["response"].lower())
            if not a or not b:
                continue
            link = min(1.0, (float(record["R123.Strength"]) / 0.15) ** 0.5)
            for i in a:
                for j in b:
                    if i >= START and j < W:
                        x[i - START, j] = max(x[i - START, j], link)
                    if j >= START and i < W:
                        x[j - START, i] = max(x[j - START, i], 0.66 * link)
    return x


def temperature(fam):
    # Rarity is a discount, not a vocabulary filter. No reordering or removal.
    return np.array([0.50, 0.81, 0.94, 1.0], dtype="f")[fam.astype(int), None]


def surface():
    # The original grid already includes the Italian shape check. Strip that
    # adjustment here so the scorer will apply it once, after serialization.
    return features("support")[START:] + 0.23 * orthographic()[START:].astype("f")


def anchored(rating, raw):
    # Independent grade-only rule. A zero explicitly contradicts a surface
    # match. A missing judgment is uncertain, not a vote against the word.
    grade = np.array([0.025, 0.07, 0.155, 0.31, 0.52, 0.67], dtype="f")[rating.clip(0, 5)]
    return np.where(rating >= 0, 0.48 * raw + 0.52 * grade, np.minimum(0.75 * raw, 0.27))


def prepare():
    meta = load(CACHE / "evidence.json")
    en, _links, fam = lexical()

    def grid(name):
        return from_matrix(name, meta["components"][name]["hash"])

    eng = np.clip(grid("english"), -0.08, 0.48)
    ctx = np.clip(grid("context"), -0.08, 0.40)
    resp = grid("explicit")
    fwd = np.clip(grid("forward"), -0.08, 0.48)
    # Agreement across languages and across associates is useful when
    # spelling dominates the unmodified E5 score. Strong idioms can stand
    # on the explicit response alone.
    association = np.maximum(0.55 * eng + 0.45 * ctx, 0.78 * ctx)
    association = np.maximum(association, 0.58 * fwd) + 0.10 * resp
    strength = 0.76 * clip((association - 0.045) / 0.18) + 0.24 * clip((np.maximum(eng, ctx) - 0.07) / 0.135)
    conflict = clip((0.19 - eng) / 0.12) * clip((0.19 - ctx) / 0.12) * (1 - resp)
    ready = temperature(fam)
    return ready, strength, conflict, resp, en


def rules(requested):
    assert set(requested) <= set(RULES)
    r = grade_grid()
    orig = surface()
    if "ratings" in requested:
        yield "ratings", anchored(r, orig)
    if set(requested) <= {"ratings"}:
        return
    fit = load(CACHE / "uniform.json")
    est = from_matrix("uniform", fit["uniform"])
    guess = features("guess")[START:]
    trust, q, conflict, spoken, en = prepare()
    # Semantic transfer aims at a real Italian expression, not a near
    # spelling. The hint is allowed to be only moderately close in English.
    proof = 0.15 * q + 0.095 * spoken - 0.20 * conflict
    cross = (0.78 * orig + 0.22 * est + proof - 0.13 * (1 - q)) * trust
    if "gloss" in requested:
        yield "gloss", np.minimum(cross, 1.26 * guess + 0.045)
    levels = np.array([0.01, 0.07, 0.155, 0.29, 0.49, 0.665], dtype="f")
    judged = np.where(r < 0, np.minimum(0.74 * est, 0.29), levels[r])
    # Require corroboration for very strong scores. Agreement with the
    # fixed guesser protects pace, but cannot negate a low grade.
    extreme = clip((est - 0.27) / 0.23)
    looks_real = np.maximum(q, np.maximum(0.90 * spoken, 0.78 * extreme))
    combined = 0.25 * orig + 0.20 * est + 0.55 * judged
    boost = 0.14 * looks_real + 0.065 * spoken
    dubious = np.where(r < 0, 0.06, 0.12 * (r < 3) + 0.055 * (r == 3)).astype("f")
    clear = np.clip((r.astype("f") - 3.0) / 2, 0, 1)
    penalty = 0.18 * conflict * (1 - 0.65 * clear) + dubious
    x = (combined + boost - penalty) * trust
    if "grounded" in requested:
        yield "grounded", np.minimum(x, 1.24 * guess + 0.08)
    if "precise" in requested:
        ceiling = np.where(r == -1, 0.21 + 0.17 * spoken, 0.16 + 0.15 * (r >= 3) + 0.48 * (r >= 4)).astype("f")
        corroborated = (
            0.2 * orig + 0.24 * est + 0.56 * judged + 0.15 * q + 0.11 * spoken - 0.14 * (1 - looks_real) - penalty
        ) * trust**1.5
        yield "precise", np.minimum(np.minimum(corroborated, ceiling), 1.25 * guess + 0.05)
    if "pace" in requested:
        ambitious = (
            0.51 * orig
            + 0.11 * est
            + 0.38 * judged
            + 0.10 * looks_real
            + 0.07 * clear
            + 0.06 * spoken
            - 0.10 * conflict
            - 0.11 * ((r >= 0) & (r <= 1)).astype("f")
        ) * trust**0.65
        yield "pace", np.minimum(ambitious, 1.28 * guess + 0.055)
    if "bilingual" in requested:
        norm = translated_norms(en)
        yield "bilingual", np.minimum(x + 0.15 * norm * trust, 1.24 * guess + 0.08)
    if "consensus" in requested:
        # Keep new evidence even for less familiar words, but require two
        # of three independent types of evidence for the largest bonuses.
        native = 0.50 * aligned("gemma")[START:] + 0.25 * aligned("mini")[START:] + 0.25 * aligned("mpnet")[START:]
        agreement = clip((native - 0.085) / 0.21)
        lexical = np.maximum(q, spoken)
        judgement = np.where(r < 0, 0, clip((r.astype("f") - 2) / 2.5))
        corroboration = np.maximum(np.minimum(agreement, lexical), np.minimum(judgement, np.maximum(agreement, lexical)))
        quality = (
            0.29 * orig
            + 0.29 * est
            + 0.42 * judged
            + 0.17 * corroboration
            + 0.065 * spoken
            - 0.095 * (1 - corroboration)
            - 0.75 * penalty
        ) * trust
        yield "consensus", np.minimum(quality, 1.25 * guess + 0.065)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("names", nargs="*")
    parser.add_argument("--materialize", action="store_true")
    args = parser.parse_args()
    names = args.names or RULES
    done = []
    for name, x in rules(names):
        assert x.dtype == np.float32
        recipe = {"rule": name, "source": digest(Path(__file__)), "grades": digest(CACHE / "language" / "ratings.i8")}
        if name != "ratings":
            recipe.update(signals=digest(CACHE / "evidence.json"), control=digest(CACHE / "uniform.json"))
        if name == "bilingual":
            recipe["external"] = PIN
        pack(name, x, recipe)
        done.append(name)
        del x
    assert set(done) == set(names)
    if args.materialize:
        for name in done:
            materialize(name)


if __name__ == "__main__":
    main()
