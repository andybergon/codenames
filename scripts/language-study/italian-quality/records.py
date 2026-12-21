"""Record four matched contrasts from the same evaluation exactly once per run ID."""

import argparse
from pathlib import Path
from types import SimpleNamespace

import record as history
from quality_common import CACHE, DOC, PLAN, digest, load
from record import metric

FILES = [
    "method",
    "development",
    "freeze",
    "blind",
    "openings",
    "games",
    "duels",
    "replication",
    "timing",
    "table-timing",
    "repeat-plan",
    "repeat",
    "matched-plan",
    "matched",
    "lexical-validation",
    "audit",
    "checks",
    "exposure",
    "fixed-pairs",
    "gloss-plan",
    "sensitivity-plan",
    "supplement",
    "fallback-plan",
    "fallback",
]
COMPARISONS = [
    ("it-semantic30", "revised", "wide", "Previous 30k", "Revised 30k"),
    ("it-meanings30", "gloss", "wide", "Previous 30k", "30k with translated meanings and associates"),
    ("it-semantic30-control", "revised", "control", "Current 10k", "Revised 30k"),
    (
        "it-guided-semantic30",
        "guidedNew",
        "guidedOld",
        "Guided Four 30k with previous scores",
        "Guided Four 30k with revised scores",
    ),
]


def comparison(docs, a, b):
    k = a + "-" + b
    metrics = []

    def add(source, panel, kind, field, title, definition, unit, direction):
        doc = docs[source]
        data = doc["means"][panel]
        paired = doc["paired"][panel]
        if kind:
            data, paired = data[kind], paired[kind]
        ci = paired[k][field]
        assert abs(data[a][field] - data[b][field] - ci["estimate"]) < 2e-6
        if ci["confidence"] == 0.975:
            purpose = "Primary contrast." if source == "blind" else "Fresh check of the original comparison."
            definition += f" {purpose} Paired 97.5% interval [{ci['low']:+.5f}, {ci['high']:+.5f}]."
            limits = None
        else:
            assert ci["confidence"] == 0.95
            limits = [ci["low"], ci["high"]]
        metrics.append(
            metric(
                "task_quality" if kind else "gameplay",
                title,
                definition,
                data[b][field],
                data[a][field],
                unit,
                direction,
                ci=limits,
                n=doc["boards"],
            )
        )

    for source, panel, label in [
        ("blind", "pooled", "Astra and Sol"),
        ("openings", "outside", "Three outside embeddings"),
    ]:
        if b != "control":
            for field, descr in [("exact", "both intended cards"), ("bothFriendly", "any two friendly cards")]:
                add(
                    source,
                    panel,
                    "extra",
                    field,
                    label + " on extra words, " + descr,
                    "Require an extra-word clue for two cards. Missing offers and invalid answers count as zero.",
                    "fraction",
                    "higher",
                )
        add(
            source,
            panel,
            "natural",
            "correct",
            label + " correct cards per opening",
            "The bot chooses the clue and number. Stop on the first error. Count every assigned board.",
            "cards/opening",
            "higher",
        )
        add(
            source,
            panel,
            "pair",
            "exact",
            label + " on unrestricted pairs",
            "Require a clue for two cards from the entire available vocabulary. Both intended cards must be selected.",
            "fraction",
            "higher",
        )
        add(
            source,
            panel,
            "natural",
            "extra",
            label + " use of extra words",
            "Share of ordinary opening clues drawn from the extra 20,000 words. This measures exposure.",
            "fraction",
            "neutral",
        )
    for group, label in [("same", "Built-in"), ("outside", "Outside"), ("m3", "BGE-M3")]:
        for field, title, unit, direction in [
            ("correct", "friendly cards", "cards/turn", "higher"),
            ("turns", "game length", "turns/game", "neutral"),
            ("multi", "multi-card clues", "fraction of turns", "neutral"),
            ("opponent", "opponent picks", "cards/turn", "lower"),
            ("neutral", "neutral picks", "cards/turn", "lower"),
            ("vet", "Vet endings", "fraction of games", "lower"),
            ("passedEarly", "early passes", "fraction of turns", "neutral"),
            ("extra", "use of extra words", "fraction of turns", "neutral"),
        ]:
            add(
                "games",
                group,
                None,
                field,
                label + " " + title,
                "Both teams use the specified strategy. Only the built-in guesser may pass early. BGE-M3 also contributes to the outside group.",
                unit,
                direction,
            )
        for part, name in [("duels", "first set"), ("replication", "fresh repeat")]:
            duel = docs[part]["comparisons"][k][group]
            rate = duel["winRate"]
            assert rate["confidence"] == 0.95
            metrics.append(
                metric(
                    "gameplay",
                    label + " win share on the " + name,
                    f"Both colors on each seed. The candidate won {duel['wins']} of {duel['games']} games. "
                    "The difference in opposing win shares is twice the candidate share minus one.",
                    1 - rate["estimate"],
                    rate["estimate"],
                    "fraction",
                    "higher",
                    [round(2 * rate[x] - 1, 6) for x in ["low", "high"]],
                    duel["boards"],
                )
            )
    if a == "revised":
        add(
            "repeat",
            "pooled",
            "natural",
            "correct",
            "Fresh blind openings",
            "Astra and Sol on 240 separate boards. The repeat tests revised versus the current 10k and retains the old 30k as a check.",
            "cards/opening",
            "higher",
        )
        if b == "wide":
            add(
                "repeat",
                "pooled",
                "extra",
                "exact",
                "Fresh blind extra-word pairs",
                "Force an extra-word pair on every board and give zero credit for a missing pair.",
                "fraction",
                "higher",
            )
    if k == "revised-wide":
        for tag, group in [("pooled", "Astra and Sol"), ("outside", "Outside embeddings")]:
            x = docs["matched"]["panels"][tag]["assigned"]
            effect = x["revised-wide"]
            assert effect["confidence"] == 0.95
            metrics.append(
                metric(
                    "task_quality",
                    group + " on the same target cards",
                    "The 10k strategy chooses two cards, and each extension must use an extra word to name those targets. Count missing clues as misses.",
                    x[b],
                    x[a],
                    "fraction",
                    "higher",
                    ci=[effect["low"], effect["high"]],
                    n=x["pairs"],
                )
            )
    blind = docs["blind"]["means"]["pooled"]["natural"]
    metrics.append(
        metric(
            "reliability",
            "Invalid public readings",
            "Fraction of invalid answers from the two readers on ordinary openings. All assigned cases stay in the denominator.",
            blind[b]["invalid"],
            blind[a]["invalid"],
            "fraction",
            "lower",
            n=docs["blind"]["boards"],
        )
    )
    pairs = docs["openings"]["means"]["outside"]["pair"]
    metrics.append(
        metric(
            "reliability",
            "Availability of a clue for two cards",
            "Fraction of boards with any two-card clue using the entire available vocabulary.",
            pairs[b]["coverage"],
            pairs[a]["coverage"],
            "fraction",
            "higher",
            n=docs["openings"]["boards"],
        )
    )
    for timing, method in [("timing", "with board dot products"), ("table-timing", "with precomputed tables")]:
        fixed = docs[timing]["results"]
        if not {a, b} <= set(fixed):
            continue
        for key, label in [("medianMs", "Median"), ("p95Ms", "95th percentile")]:
            metrics.append(
                metric(
                    "latency",
                    label + " warm search " + method,
                    docs[timing]["procedure"] + " Desktop Node only.",
                    fixed[b][key],
                    fixed[a][key],
                    "ms",
                    "lower",
                    n=fixed[b]["boards"],
                )
            )
        metrics.append(
            metric(
                "generation_stability",
                "Repeated search agreement " + method,
                "The same starting board appears in two opposite timing passes. Compare clue, number and target IDs.",
                fixed[b]["agreement"],
                fixed[a]["agreement"],
                "fraction",
                "higher",
                n=fixed[b]["boards"],
            )
        )
    return metrics


def reports(skill):
    history.args = SimpleNamespace(skill=skill)
    history.OUT, history.CACHE, history.DAY = DOC, CACHE, PLAN["date"]
    docs = {k: load(DOC / (k + ".json")) for k in FILES}
    lock = digest(DOC / "freeze.json")
    assert all(
        v["selection"] == lock
        for k, v in docs.items()
        if k not in ("freeze", "method", "development", "gloss-plan", "fallback-plan", "repeat-plan", "matched-plan")
    )
    for phase in ("duels", "replication"):
        extension = docs["supplement"][phase]["comparisons"]
        assert not docs[phase]["comparisons"].keys() & extension.keys()
        docs[phase]["comparisons"].update(extension)
    audit = docs["audit"]
    assert audit["meteredUsd"] == 0 and audit["retries"] == 0
    assert audit["fullGames"] == docs["checks"]["validatedGames"]
    usage = dict(audit["requests"])
    for source in ("repeat", "matched"):
        report = docs[source]
        assert report["meteredUsd"] == report["retries"] == report["fallbacks"] == 0
        for model, stage in report["execution"].items():
            assert usage[model] == report["previousPerReader"]
            usage[model] += stage["calls"]
            assert usage[model] <= PLAN["blind"]["maxCallsPerSelector"]
    for key, a, b, base, candidate in COMPARISONS:
        rows = comparison(docs, a, b)
        k = a + "-" + b
        d = docs["blind"]["paired"]["pooled"]
        extra = (
            ""
            if b == "control"
            else f"Both-target recovery using only the extra words changed by {d['extra'][k]['exact']['estimate'] * 100:+.1f} percentage points. "
        )
        matches = docs["replication"]["comparisons"][k]
        description = (
            extra
            + f"Correct cards per ordinary opening changed by {d['natural'][k]['correct']['estimate']:+.3f} with Astra and Sol. "
            f"The candidate won {matches['same']['winRate']['estimate']:.1%} with the built-in guesser and {matches['outside']['winRate']['estimate']:.1%} with the outside group on fresh boards."
        )
        if a == "revised":
            followup = docs["repeat"]["paired"]["pooled"]["natural"][k]["correct"]
            description += f" On 240 more blind boards, the opening difference was {followup['estimate']:+.3f}."
        decision = "Keep experimental. Use the paired outcomes for the intended partner. No new human trials or mobile timings support a default change."
        contract = (
            "Compare only clue-giver scores for words 10,001 through 30,000."
            if b != "control"
            else "Add 20,000 words with revised scores to the current 10k vocabulary. This contrast includes both size and scoring."
        )
        contract += " Keep identical cards, legality and guessers. Compare 128 blind openings, 512 embedding openings, 256 full games per reader and two sets of 256 color-swapped boards per reader."
        if a == "revised":
            contract += " Repeat ordinary openings on 240 unseen boards."
        if k == "revised-wide":
            contract += " Also test identical target pairs chosen by the current 10k strategy on 224 further boards."
        context = {
            "language": "Italian",
            "phase": "Opening and complete game",
            "boardPool": "Italian extended, 800 cards",
            "family": "Italian extra-word quality",
            "selection": lock,
            "configuration": {s: docs["freeze"]["policies"][s] for s in (a, b)},
            "primary": PLAN["primary"] if k == "revised-wide" else ["Secondary comparison on the same board samples."],
            "sampling": PLAN["boards"]
            | {
                "extraBlind": docs["repeat-plan"]["boards"],
                "fallback": docs["fallback-plan"]["boards"],
                "matched": docs["matched-plan"]["boards"],
            },
            "readers": PLAN["readers"] + ["same"],
            "controlSide": "Same guesser and board, colors swapped",
            "newPlayers": 0,
            "transport": "Node game engine. Subscription CLI for lexical evidence and two blinded readers.",
            "blind": PLAN["blind"],
            "sources": PLAN["sources"],
            "batches": usage,
            "subscriptionRequests": sum(usage.values()),
            "sharedWorkload": "All records report the project total including development and shared evaluations. Count it only once.",
            "hardware": docs["timing"]["cpu"],
            "runtime": docs["timing"]["node"],
        }
        history.record(key, base, candidate, description, decision, contract, context, rows, FILES)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--skill", type=Path, default=Path.home() / ".agents/skills/llm-benchmark")
    reports(parser.parse_args().skill)
