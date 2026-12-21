"""Descriptive coverage of the additional vocabulary. Uses offers, never guesses."""

from collections import Counter

from jobs import rows, verify_inputs
from quality_common import DOC, IDS, START, TAIL, digest, load, save

BUCKET = 5000


def exposure(rows, kind):
    offered = [r[kind] for r in rows if r[kind] is not None]
    for item in offered:
        assert item["extra"] == (IDS[item["clue"]] >= START)
    extra = Counter(IDS[x["clue"]] - START for x in offered if x["extra"])
    assert all(0 <= idx < TAIL for idx in extra)
    return {
        "assigned": len(rows),
        "offers": len(offered),
        "fromExtra": sum(extra.values()),
        "distinctExtra": len(extra),
        "mostRepetitions": max(extra.values(), default=0),
        "byWordId": [sum(n for idx, n in extra.items() if idx // BUCKET == i) for i in range(TAIL // BUCKET)],
        "distinctByWordId": [sum(idx // BUCKET == i for idx in extra) for i in range(TAIL // BUCKET)],
    }


def coverage(part, reader):
    source = load(DOC / (part + ".json"))
    values = source["means"][reader]
    out = {}
    for arm in values["natural"]:
        proposals = rows("test", part, arm)
        out[arm] = {}
        for kind, series in values.items():
            if arm not in series:
                continue
            data = exposure(proposals, kind)
            assert data["assigned"] == source["boards"]
            for field, key in [("offers", "coverage"), ("fromExtra", "extra")]:
                assert abs(data[field] / data["assigned"] - series[arm][key]) < 1e-6
            out[arm][kind] = data
    return out


if __name__ == "__main__":
    verify_inputs("test")
    save(
        DOC / "exposure.json",
        {
            "selection": digest(DOC / "freeze.json"),
            "note": "Counts of proposals, once per board. Four bands of 5,000 consecutive words in cache order, starting at word 10,001. No model judgments enter these counts.",
            "blind": coverage("blind", "pooled"),
            "openings": coverage("openings", "outside"),
        },
    )
