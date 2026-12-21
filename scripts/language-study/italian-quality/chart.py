"""Build the offline comparison from aggregate results, with no board records."""

import json

from quality_common import DOC, HERE, digest, load, write

PANELS = {
    "pooled": "Astra + Sol",
    "astra": "Astra",
    "sol": "Sol",
    "outside": "Three outside embeddings",
    "itbert": "Italian SBERT",
    "use": "DistilUSE",
    "m3": "BGE-M3",
    "same": "Built-in guesser",
}
LABELS = {
    "control": "10k · current",
    "wide": "30k · previous",
    "revised": "30k · revised",
    "uniform": "30k · learned filter",
    "ratings": "30k · ratings only",
    "gloss": "30k · meanings only",
    "veto": "30k · lower scores only",
    "grounded": "30k · grounded",
    "precise": "30k · stricter filter",
    "bilingual": "30k · English links",
    "consensus": "30k · agreement",
    "human": "10k · Padova",
    "wideHuman": "30k · previous + Padova",
    "revisedHuman": "30k · revised + Padova",
    "four": "Four · 10k",
    "fourHuman": "Four · 10k + Padova",
    "fourWide": "Four · 30k",
    "all": "Four · 30k + Padova",
    "guidedOld": "Guided Four · previous",
    "guidedNew": "Guided Four · revised",
    "guidedOldHuman": "Guided Four · previous + Padova",
    "guidedNewHuman": "Guided Four · revised + Padova",
}
OPEN = [
    ("natural", "correct"),
    ("pair", "exact"),
    ("extra", "exact"),
    ("natural", "extra"),
    ("natural", "vet"),
    ("extra", "coverage"),
]
GAME = ["correct", "turns", "extra", "passedEarly", "vet", "opponent", "neutral", "multi"]


def project(report):
    blind, regular, game, first, repeat = (report[k] for k in ["blind", "openings", "games", "duels", "replication"])
    extra = report["supplement"]
    extra_scores = extra["sensitivity"]["scores"]
    panels = {}
    for key, label in PANELS.items():
        src = blind if key in blind["means"] else regular
        x = src["means"][key]
        values = {a: [x[k][a][metric] if a in x[k] else None for k, metric in OPEN] for a in x["natural"]}
        paired = src["paired"][key]
        differences = [paired[k]["revised-wide"][metric] for k, metric in OPEN]
        panels[key] = {"label": label, "n": src["boards"], "values": values, "effects": differences}
        part = "blind" if src is blind else "openings"
        counts = report["exposure"][part]
        panels[key]["distinct"] = {arm: counts[arm]["natural"]["distinctExtra"] for arm in ("wide", "revised")}
        if src is regular:
            for arm, entry in extra_scores[key].items():
                row = [entry[k][metric] for k, metric in OPEN]
                assert values.get(arm, row) == row
                values[arm] = row
            panels[key]["fallback"] = report["fallback"]["panels"][key]["exact"]
            panels[key]["fixed"] = report["fixed-pairs"]["panels"][key]["assigned"]
        panels[key]["againstCurrent"] = paired["natural"]["revised-control"]["correct"]
    repeats = {}
    extra_readings = report["repeat"]
    for key, summary in extra_readings["means"].items():
        changes = extra_readings["paired"][key]
        values = {
            arm: [summary[k][arm][metric] if arm in summary.get(k, {}) else None for k, metric in OPEN]
            for arm in summary["natural"]
        }
        repeats[key] = {
            "n": extra_readings["boards"],
            "values": values,
            "effects": [changes[k]["revised-wide"][metric] if k in changes else None for k, metric in OPEN],
            "againstCurrent": changes["natural"]["revised-control"]["correct"],
        }
    matches = {}
    for phase, original in [("duels", first), ("replication", repeat)]:
        more = extra[phase]["comparisons"]
        assert not more.keys() & original["comparisons"].keys()
        for name, group in (original["comparisons"] | more).items():
            matches.setdefault(name, [])
            matches[name].append(
                {
                    k: {
                        **v["winRate"],
                        "n": v["games"],
                        **{
                            stat: v[stat]
                            for stat in ("wins", "completedWins", "completedLosses", "ownVet", "opponentVet")
                        },
                    }
                    for k, v in group.items()
                }
            )
    scores = {p: {a: [row[f] for f in GAME] for a, row in values.items()} for p, values in game["means"].items()}
    for key, panel in extra_scores.items():
        for arm, entry in panel.items():
            row = [entry["games"][metric] for metric in GAME]
            assert scores[key].get(arm, row) == row
            scores[key][arm] = row
    assert set(scores["same"]) == set(LABELS)
    return {
        "panels": panels,
        "readingRepeat": repeats,
        "matched": {
            k: report["matched"][k]
            for k in ("boards", "assigned", "wideOffers", "revisedOffers", "sameClue", "fallbackOffers", "panels")
        },
        "labels": LABELS,
        "games": scores,
        "duels": matches,
        "count": sum(r["count"] for r in (game, first, repeat)) + extra["validatedGames"],
        "fallbackBoards": report["fallback"]["assigned"],
        "size": game["boards"],
    }


def render(values):
    raw = json.dumps(values, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    template = (HERE / "chart-template.html").read_text()
    assert template.count("<!--AGGREGATES-->") == 1
    assert "</script" not in raw
    return template.replace("<!--AGGREGATES-->", raw)


if __name__ == "__main__":
    docs = {
        k: load(DOC / (k + ".json"))
        for k in [
            "blind",
            "openings",
            "games",
            "duels",
            "replication",
            "exposure",
            "fixed-pairs",
            "supplement",
            "fallback",
            "repeat",
            "matched",
        ]
    }
    assert {d["selection"] for d in docs.values()} == {digest(DOC / "freeze.json")}
    result = project(docs)
    write(DOC / "comparison.html", render(result).encode())
    print(result["count"], "games", len(result["labels"]), "variants")
