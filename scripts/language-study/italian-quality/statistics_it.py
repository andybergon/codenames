"""Whole-board pairing, including both readers and opposite colors on each seed."""

from functools import lru_cache

import numpy as np
from metrics import columns, outcome, pool
from quality_common import PLAN

CFG = PLAN["bootstrap"]
MAIN = CFG["primary"]
SECOND = CFG["secondary"]
KINDS = ["natural", "pair", "extra"]
assert (MAIN, SECOND) == (0.975, 0.95)


def opening(data, readers, kind):
    assert kind in KINDS

    def observe(offer, p):
        d = outcome(offer, p)
        # Missing pairs remain zero for *all* assigned boards. "exactIfOffered"
        # is only a descriptive check. It cannot replace this primary outcome.
        assert kind == "natural" or d["number"] in (0, 2)
        assert not offer or kind != "extra" or offer["extra"]
        assert d["correct"] <= d["number"]
        return d

    return pool([columns([observe(item[kind], p) for item in data]) for p in readers])


def games(group):
    assert len({tuple(r["board"] for r in data) for data in group}) == 1
    return pool(
        [
            columns([{k: v for k, v in row.items() if k not in ("board", "winner", "reason")} for row in data])
            for data in group
        ]
    )


# Metrics are ratios of sums, not means of board-by-board rates.
OPEN = {
    "correct": ("correct", None),
    "coverage": ("offered", None),
    "first": ("first", None),
    "number": ("number", None),
    "multi": ("multi", None),
    "two": ("twos", None),
    "extra": ("tail", None),
    "solved": ("solved", None),
    "recall": ("recall", None),
    "invalid": ("bad", None),
    "exact": ("exact", None),
    "bothFriendly": ("both", None),
    "exactIfOffered": ("exact", "twos"),
    "bothIfFirst": ("both", "firstTwo"),
    "opponent": ("wrong", None),
    "neutral": ("neutral", None),
    "vet": ("vet", None),
}
GAME = {
    "correct": ("correct", "turns"),
    "turns": ("turns", None),
    "multi": ("multi", "turns"),
    "number": ("declared", "turns"),
    "opponent": ("wrong", "turns"),
    "neutral": ("neutral", "turns"),
    "vet": ("vet", None),
    "vetPerTurn": ("vet", "turns"),
    "extra": ("tail", "turns"),
    "passedEarly": ("early", "turns"),
    "forced": ("forced", None),
    "rescue": ("rescue", "turns"),
    "two": ("twos", "turns"),
    "exactIfOffered": ("exact", "twos"),
    "bothIfOffered": ("both", "twos"),
    "extraExactIfOffered": ("extraExact", "extraTwos"),
    "extraCorrect": ("extraCorrect", "tail"),
    "extraEarly": ("extraEarly", "tail"),
}


def point(x, metrics):
    v = {k: float(arr.mean()) for k, arr in x.items()}
    return {name: v[a] / (v[b] if b else 1) if b is None or v[b] != 0 else None for name, (a, b) in metrics.items()}


@lru_cache(maxsize=3)
def weights(size):
    # The same row weights apply to both policies and all their readers. A
    # row holds one board, after averaging its reader or color replicates.
    rng = np.random.default_rng(CFG["seed"])
    m = rng.multinomial(size, [1 / size] * size, CFG["draws"]).astype("d") / size
    m.setflags(write=False)
    return m


def slopes(x, metrics):
    keys = list(dict.fromkeys(k for p in metrics.values() for k in p if k is not None))
    result = weights(len(x[keys[0]])) @ np.column_stack([x[k] for k in keys])
    vals = dict(zip(keys, result.T, strict=True))
    return {
        k: vals[a] if b is None else np.divide(vals[a], vals[b], where=vals[b] > 0, out=np.full_like(vals[a], np.nan))
        for k, (a, b) in metrics.items()
    }


def interval(point_value, samples, level=SECOND):
    if point_value is None or not np.isfinite(samples).any():
        return None
    low, high = np.nanquantile(samples, [(1 - level) / 2, 1 - (1 - level) / 2])
    return {"estimate": point_value, "low": float(low), "high": float(high), "confidence": level}


def compare(a, b, metrics, primary=()):
    # a is the challenger, b is its matched reference.
    est, ref = point(a, metrics), point(b, metrics)
    plus, minus = slopes(a, metrics), slopes(b, metrics)
    return {
        k: interval(est[k] - ref[k], plus[k] - minus[k], MAIN if k in primary else SECOND)
        if ref[k] is not None and est[k] is not None
        else None
        for k in metrics
    }


def duel(blue, red):
    assert [r["board"] for r in blue] == [r["board"] for r in red]
    assert all(r["winner"] in ("blue", "red") and (r["vet"] == 1) == (r["reason"] == "assassin") for r in blue + red)
    win = np.array([[a["winner"] == "blue", b["winner"] == "red"] for a, b in zip(blue, red, strict=True)])
    vet = np.array([[a["vet"], b["vet"]] for a, b in zip(blue, red, strict=True)], dtype=bool)
    return win, vet


def summarize_matches(matches):
    # Each board contributes equally, even if the two games have very
    # different lengths or the reader takes different numbers of guesses.
    victories = np.stack([m[0] for m in matches], axis=1)
    hazards = np.stack([m[1] for m in matches], axis=1)
    assert victories.shape == hazards.shape and victories.shape[2] == 2
    count = victories.size
    board = victories.mean((1, 2))
    vet_wins = int((victories & hazards).sum())
    vet_losses = int((~victories & hazards).sum())
    wins = int(victories.sum())
    pairs = victories.sum(2)
    return {
        "boards": len(board),
        "readerBoardPairs": pairs.size,
        "games": count,
        "wins": wins,
        "losses": count - wins,
        "winRate": interval(float(board.mean()), weights(len(board)) @ board),
        "opponentVet": vet_wins,
        "ownVet": vet_losses,
        "completedWins": wins - vet_wins,
        "completedLosses": count - wins - vet_losses,
        "wonBoth": int((pairs == 2).sum()),
        "split": int((pairs == 1).sum()),
        "lostBoth": int((pairs == 0).sum()),
    }
