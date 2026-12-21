"""Summarize private paired outcomes. Publish only aggregate evidence."""

import argparse

import numpy as np
from jobs import ARMS, CHECKS, FULL_EXTRA, VERSUS, rows
from jury import MODELS, replay
from quality_common import DOC, READERS, digest, load, save
from statistics_it import (
    GAME,
    KINDS,
    OPEN,
    compare,
    duel,
    games,
    opening,
    point,
    summarize_matches,
)

OUTSIDE = {"outside": READERS, **{p: [p] for p in READERS + ["same"]}}
BLIND = {"pooled": MODELS, **{p: [p] for p in MODELS}}
CONTRASTS = [
    ("revised", "wide"),
    ("revised", "control"),
    ("wide", "control"),
    ("revised", "uniform"),
    ("revised", "ratings"),
    ("revised", "gloss"),
    ("revised", "veto"),
    ("veto", "wide"),
    ("uniform", "wide"),
    ("ratings", "wide"),
    ("gloss", "wide"),
    ("revisedHuman", "wideHuman"),
    ("revisedHuman", "revised"),
    ("revisedHuman", "human"),
    ("wideHuman", "wide"),
    ("human", "control"),
    ("four", "control"),
    ("fourWide", "four"),
    ("fourWide", "wide"),
    ("fourWide", "control"),
    ("fourHuman", "four"),
    ("all", "fourWide"),
    ("all", "control"),
    ("guidedNew", "guidedOld"),
    ("guidedNew", "fourWide"),
    ("guidedNew", "revised"),
    ("guidedNew", "control"),
    ("guidedNewHuman", "guidedOldHuman"),
    ("guidedNewHuman", "guidedNew"),
]
OPEN_KEYS = {
    "natural": ["correct", "first", "multi", "extra", "solved", "opponent", "neutral", "vet"],
    "pair": ["correct", "exact", "bothFriendly", "first", "extra", "coverage", "vet"],
    "extra": ["exact", "correct", "bothFriendly", "first", "coverage", "opponent", "neutral", "vet"],
}
GAME_KEYS = ["correct", "turns", "multi", "extra", "opponent", "neutral", "vet", "passedEarly", "exactIfOffered"]


def tidy(obj):
    if isinstance(obj, dict):
        return {k: tidy(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [tidy(v) for v in obj]
    if isinstance(obj, (np.integer, int)) and not isinstance(obj, bool):
        return int(obj)
    if isinstance(obj, (float, np.floating)):
        return round(float(obj), 7)
    return obj


def publish(name, **stats):
    frozen = load(DOC / "freeze.json")
    assert frozen["scripts"]["summarize.py"] == digest(__file__)
    assert frozen["rules"] == digest(DOC / "protocol.json") and frozen["method"] == digest(DOC / "method.json")
    blob = tidy(dict(selection=digest(DOC / "freeze.json"), **stats))
    save(DOC / (name + ".json"), blob)
    print(name, blob.get("boards"), digest(DOC / (name + ".json"))[:15], flush=True)


def difference(data, metrics, primary=()):
    return {
        f"{a}-{b}": compare(data[a], data[b], metrics, primary if (a, b) == ("revised", "wide") else ())
        for a, b in CONTRASTS
        if a in data and b in data
    }


def choice(r, k):
    obj = r[k]
    return (obj["clue"], obj["number"]) if obj else None


def opening_report(data, selections, isblind):
    summary, delta = {}, {}
    for panel, readers in selections.items():
        summary[panel] = {}
        delta[panel] = {}
        for kind in KINDS:
            sub = {a: opening(r, readers, kind) for a, r in data.items() if kind != "extra" or a in FULL_EXTRA}
            summary[panel][kind] = {a: point(x, OPEN) for a, x in sub.items()}
            key = {"natural": ["correct"], "extra": ["exact"]}.get(kind, []) if isblind and panel == "pooled" else []
            delta[panel][kind] = difference(sub, {k: OPEN[k] for k in OPEN_KEYS[kind]}, key)
    return summary, delta


def changes(data):
    out = {}
    for left, right in CONTRASTS:
        if left not in data or right not in data:
            continue
        entry = {}
        for k in KINDS:
            if k == "extra" and not {left, right} <= FULL_EXTRA:
                continue
            pairs = list(zip(data[left], data[right], strict=True))
            assert all(a["board"] == b["board"] for a, b in pairs)
            changed = sum(choice(a, k) != choice(b, k) for a, b in pairs)
            entry[k] = {"changed": changed, "unchanged": len(pairs) - changed}
        out[left + "-" + right] = entry
    return out


def diagnostic(data, readers):
    out = {}
    for kind in ["natural", "pair"]:
        old, new = data["wide"], data["revised"]

        def label(r, kind=kind):
            return "extra" if r[kind] and r[kind]["extra"] else "original" if r[kind] else "missing"

        groups = {}
        all_obs = {a: opening(data[a], readers, kind) for a in ["wide", "revised", "control"]}
        for key in [
            "old-extra",
            "new-extra",
            "extra-to-extra",
            "extra-to-original",
            "original-to-extra",
            "original-to-original",
        ]:
            ix = np.array(
                [
                    label(r) == "extra"
                    if key == "old-extra"
                    else label(s) == "extra"
                    if key == "new-extra"
                    else label(r) + "-to-" + label(s) == key
                    for r, s in zip(old, new, strict=True)
                ]
            )
            if not ix.any():
                continue

            def means(x, ix=ix):
                return {k: float(x[k][ix].mean()) for k in ("correct", "first", "number", "exact", "solved")}

            groups[key] = dict(n=int(ix.sum()), **{a: means(x) for a, x in all_obs.items()})
        out[kind] = groups
    return out


def paired_blind(data):
    results = {}
    for kind, metric in [("extra", "exact"), ("natural", "correct"), ("pair", "exact")]:
        scores = [opening(data[a], MODELS, kind)[metric] for a in ["wide", "revised", "control"]]
        diff = scores[1] - scores[0]
        results[kind] = {
            "metric": metric,
            "improved": int((diff > 0).sum()),
            "same": int((diff == 0).sum()),
            "declined": int((diff < 0).sum()),
            "totalAnswers": len(diff) * len(MODELS),
            "totals": {
                a: round(x.sum() * len(MODELS))
                for a, x in zip(["wide", "revised", "control"], scores, strict=True)
                if kind != "extra" or a != "control"
            },
        }
    return results


def openings(isblind):
    if isblind:
        data, usage = replay("test")
    else:
        data = {a: rows("test", "openings", a) for a in ARMS}
    summary, delta = opening_report(data, BLIND if isblind else OUTSIDE, isblind)
    main = "pooled" if isblind else "outside"
    publish(
        "blind" if isblind else "openings",
        boards=len(data["control"]),
        readers=MODELS if isblind else READERS + ["same"],
        primaryUnit="One opening board. Missing proposals and invalid answers score zero.",
        means=summary,
        paired=delta,
        changed=changes(data),
        conditional=diagnostic(data, MODELS if isblind else READERS),
        **({"requests": usage, "outcomes": paired_blind(data)} if isblind else {}),
    )
    for k, m in [("extra", "exact"), ("natural", "correct"), ("pair", "exact")]:
        print(k, m, delta[main][k]["revised-wide"][m], flush=True)


def complete_games():
    data = {(a, p): rows("test", "games", a, p) for a in ARMS for p in READERS + ["same"]}
    means, delta = {}, {}
    for key, partners in OUTSIDE.items():
        projected = {a: games([data[a, p] for p in partners]) for a in ARMS}
        means[key] = {a: point(v, GAME) for a, v in projected.items()}
        delta[key] = difference(projected, {k: GAME[k] for k in GAME_KEYS})
        print(key, delta[key]["revised-wide"]["correct"])
    n = len(data["wide", "same"])
    totals = {
        p: {
            a: {
                k: sum(r[k] for r in data[a, p])
                for k in (
                    "turns",
                    "correct",
                    "tail",
                    "wrong",
                    "neutral",
                    "vet",
                    "forced",
                    "pass",
                    "early",
                    "extraCorrect",
                    "extraTwos",
                    "extraExact",
                )
            }
            for a in ARMS
        }
        for p in READERS + ["same"]
    }
    publish(
        "games",
        boards=n,
        count=n * len(data),
        means=means,
        paired=delta,
        totals=totals,
        policy="Same strategy for both sides. Fixed guesser. Outside readers take every declared pick until error.",
    )


def matches(interval):
    contrasts = VERSUS if interval == "duels" else CHECKS
    items = {}
    n = 0
    for a, b in contrasts:
        all_pairs = {
            p: duel(rows("test", interval, a, p, b), rows("test", interval, b, p, a)) for p in READERS + ["same"]
        }
        cell = {k: summarize_matches([all_pairs[p] for p in partners]) for k, partners in OUTSIDE.items()}
        items[a + "-" + b] = cell
        n += sum(cell[k]["games"] for k in ["outside", "same"])
        print(interval, a, b, *(round(cell[k]["winRate"]["estimate"], 3) for k in ["same", "outside", *READERS]))
    publish(
        interval,
        boards=items["revised-wide"]["outside"]["boards"],
        count=n,
        comparisons=items,
        definition="Win share of the first named strategy, pairing both colors on each seed.",
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("part", choices=["blind", "openings", "games", "duels", "replication", "audit"])
    task = p.parse_args().part
    if task in ("blind", "openings"):
        openings(task == "blind")
    if task == "games":
        complete_games()
    if task in ("duels", "replication"):
        matches(task)
    if task == "audit":
        from verify import audits

        audits(publish)
