"""Write a private, offline inspection sheet. Never put individual trials in the report."""

import subprocess
from collections import defaultdict

from jury import MODELS, ROOT, collect, project
from matched import prepare
from quality_common import CACHE, DOC, IDS, digest, load, write
from repeat import generate

OUT = CACHE / "italian-clue-examples.md"
GROUPS = [
    "More readers found both cards",
    "Fewer readers found both cards",
    "Equally many readers",
    "Same clue",
    "Missing clue",
]


def pair(offer, targets, location, answers):
    if not offer:
        return "none", 0
    assert len(set(targets)) == offer["number"] == 2 and IDS[offer["clue"].lower()] >= 10000
    assert all(w.isalpha() for w in [offer["clue"], *targets])
    g, j = location
    hits = sum(set(answers[reader][g][j]) == set(targets) for reader in MODELS)
    return offer["clue"].upper(), hits


def sheet(items, section, expected):
    by = defaultdict(list)
    for seed, (left, right) in items:
        (a, x), old = left
        (b, y), new = right

        def display(targets):
            return " + ".join(sorted(w.upper() for w in targets)) or "none"

        if section == 1:
            assert set(old) == set(new)
            cells = [f"{seed}", display(old), a, b]
        else:
            cells = [f"{seed}", a, display(old), b, display(new)]
        label = 4 if "none" in (a, b) else 3 if a == b and set(old) == set(new) else 0 if y > x else 1 if y < x else 2
        by[label].append([*cells, f"{x} → {y}"])
    assert sum(map(len, by.values())) == len(items) == expected["boards"]
    for i, arm in enumerate(["wide", "revised"]):
        total = sum(v[i][0][1] for _, v in items)
        assert abs(total / (2 * len(items)) - expected[arm]) < 1e-7
    cols = (
        ["🃏 Board", "🎯 Cards", "📚 Previous", "🌿 Revised", "🤖 Readers"]
        if section == 1
        else ["🃏 Board", "📚 Previous", "🎯 Cards", "🌿 Revised", "🎯 Cards", "🤖 Readers"]
    )
    lines = []
    for group, heading in enumerate(GROUPS):
        if not by[group]:
            continue
        lines += [
            f"### {section}{chr(97 + group)}. {heading} ({len(by[group])})",
            "",
            "| " + " | ".join(cols) + " |",
            "|" + "---|" * len(cols),
        ]
        lines.extend("| " + " | ".join(row) + " |" for row in by[group])
        lines.append("")
    return lines


def fixed():
    doc = load(DOC / "matched.json")
    assert doc["sample"] == digest(ROOT / "matched/sample.json")
    trials, keys, locations, groups, manifest = prepare()
    assert manifest == load(ROOT / "matched/manifest.json")
    answers, _ = collect("matched", groups)
    items = []
    for i, t in enumerate(trials):
        row = []
        for side, offer in enumerate(t["offers"]):
            answer = pair(
                offer,
                t["targets"],
                locations[keys[i, side]] if offer else None,
                answers,
            )
            row.append((answer, t["targets"]))
        items.append((t["seed"], row))
    return sheet(items, 1, dict(**doc["panels"]["pooled"]["assigned"], boards=doc["assigned"]))


def chosen():
    doc = load(DOC / "repeat.json")
    sample, _ = generate("sample")
    start = load(DOC / "repeat-plan.json")["boards"][0]
    data = sample["offers"]
    for series in data.values():
        for row in series:
            row["pair"] = None
    keys, locations, groups = project(data, sample["cards"], start)
    answers, _ = collect("repeat", groups)
    items = []
    for i, cards in enumerate(sample["cards"]):
        trial = []
        for side in ("wide", "revised"):
            offer = data[side][i]["extra"]
            targets = [x["word"].lower() for x in cards if offer and x["layoutId"] in offer["intended"]]
            answer = pair(offer, targets, locations[keys[side, i, "extra"]] if offer else None, answers)
            trial.append((answer, targets))
        items.append((start + i, trial))
    values = {k: v["exact"] for k, v in doc["means"]["pooled"]["extra"].items()}
    return sheet(items, 2, {"boards": doc["boards"], **values})


if __name__ == "__main__":
    subprocess.run(["git", "check-ignore", "-q", str(OUT)], check=True)
    lines = [
        "# Italian clue examples",
        "",
        (
            "Private synthetic boards. All clues come from the extra 20,000 words and ask for two cards. "
            "The last column counts how many readers (Astra and Sol) found both intended cards, from zero to two. "
            "The arrow goes from the previous scores to the revised scores. A missing clue gets zero. "
            "The groups include every assigned pair, including ties and losses."
        ),
        "",
        "## 1. Same two cards",
        "",
        "The 10k strategy selected the targets. Only the choice of clue varies.",
        "",
        *fixed(),
        "## 2. Each strategy picks its targets",
        "",
        "A separate set of boards. Both the clue and the intended cards may change.",
        "",
        *chosen(),
    ]
    write(OUT, ("\n".join(lines).rstrip() + "\n").encode())
    OUT.chmod(0o600)
    print("Private inspection sheet checked against both reports", OUT)
