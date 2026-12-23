"""Build the bilingual session review from aggregate scores and synthetic cases only.
Run from the root of a full clone. Both data revisions are in main's history.
"""

import hashlib
import json
import subprocess
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

here = Path(__file__).resolve().parent
lab = "85b41be4e8544e6c5ae80eb70a0dc6059dc045c0"
release = "86fb433b34d57ec177ddecd0d61c4b5f7484bbdd"
docs = Path("docs/evaluations")
roots = {
    "a": docs / "association-study",
    "e": docs / "language-study",
    "p": docs / "language-study" / "italian-plus",
    "q": docs / "language-study" / "italian-quality",
    "g": Path("scripts/generated"),
    "t": here,
}
sources = {}


@lru_cache(None)
def get(code):
    kind, stem = code.split("/")
    path = roots[kind] / (stem + ".json")
    if kind == "t":
        raw = path.read_bytes()
    else:
        rev = lab if kind in ("p", "q") else release
        raw = subprocess.check_output(["git", "show", rev + ":" + str(path)])
    sources[code] = [
        str(Path("scripts/language-study/session-review") / path.name if kind == "t" else path),
        hashlib.sha256(raw).hexdigest()[:16],
    ]
    return json.loads(raw)


def line(name, score, **vals):
    assert isinstance(score, (float, int)), (name, score)
    # Omit absent values. An unavailable measurement is not a zero.
    return {
        k: round(v, 8) if isinstance(v, float) else v
        for k, v in dict(name=name, y=score, **vals).items()
        if v is not None
    }


def time(stats):
    return {
        "ms": stats.get("medianMs", stats.get("median", stats.get("p50"))),
        "p95": stats.get("p95Ms", stats.get("p95")),
    }


plots = []


def add(key, title, metric, base, rows, origin, note, axis="order", pct=False, feature=None, limit=None):
    if not rows:
        return
    assert len({r["name"] for r in rows}) == len(rows), (key, title, [r["name"] for r in rows])
    assert not any(p["key"] == key for p in plots), key
    for f in origin.split():
        get(f)
    plots.append(
        {
            "key": key,
            "title": title,
            "metric": metric,
            "base": base,
            "rows": rows,
            "origin": origin,
            "note": note,
            "axis": axis,
            "pct": pct,
            "feature": feature,
            "limit": limit,
        }
    )


labels = {
    "four": "Four",
    "bge-small": "BGE",
    "bge": "BGE",
    "bge-guarded": "BGE + bridges",
    "astra": "Astra",
    "sol": "Sol",
    "terra": "Terra",
    "gemma2": "Gemma 2",
    "gemini2": "Gemini 2",
    "local": "Local BGE",
    "qwen": "Qwen embedding",
    "qwenLM": "Qwen 8B",
    "combined": "Combined + SWOW",
    "vote": "Vote with 2 GPTs",
    "vectors": "Vector vote",
    "combinedProxy": "Combined + fallback",
    "gemini": "Gemini 2",
    "gemma": "Gemma 2",
    "plan-greedy": "Greedy",
    "plan-wide": "Planner",
    "plan-cover": "Coverage",
    "plan-fast": "Fast planner",
    "four-legal": "Four (legal first)",
    "four-pace": "Four + pace",
    "four-race": "Four + race",
    "four-chase": "Four + chase",
    "blend-minilm-l12": "BGE + L12",
    "voyage-4-large": "Voyage 4",
    "mpnet-base": "MPNet",
    "cohere-v4": "Cohere v4",
    "minilm-l6": "MiniLM L6",
    "same": "Built-in",
    "outside": "Outside mean",
    "itbert": "Italian SBERT",
    "use": "DistilUSE",
    "m3": "BGE-M3",
    "bge3": "BGE-M3",
    "labse": "LaBSE",
    "e5": "E5",
    "vetsure": "Split scores",
    "semrich": "Meaning filter",
    "clean30": "Association links",
}


def L(s):
    return labels.get(s, s)


gpts = ["astra", "sol", "terra"]
exe = get("e/execution")
timer = get("t/readers")["timings"]


def read_stats(s, task):
    if s in gpts:
        med, high = exe["stages"][s]["owner" if task == "write" else "single"]["callSecondsP50P95"]
        return {"ms": 1000 * med, "p95": 1000 * high, "run": "Generate", "family": "GPT"}
    if task == "write" or s == "combined":
        med, high = exe["timing"]["warmP50P95Ms"][s]
        return {"ms": med, "p95": high, "run": "Lookup" if s != "bge" else "Local", "family": L(s)}
    if s in ("bge-guarded", "bge-small"):
        return {**time(timer["enEnhanced" if s == "bge-guarded" else "enDirect"]), "run": "Local"}
    if s == "vote":
        return {"run": "Generate", "family": "GPT"}
    if s == "qwenLM":
        return {"run": "Generate"}
    return {"run": "Vectors"}


point = "Correct cards / opening"
rate = "Correct cards / turn"
recall = "Target recall"
guard = "Vet denotes the game-ending card. A fast finish can reflect an early loss. "


def games(name, x, **extra):
    return line(
        name,
        x["rate"],
        turns=x["meanTurns"],
        multi=x["multi"],
        n=x["games"],
        vet=x["vet"] / x["games"],
        wrong=x["wrong"] / x["games"],
        neutral=x["neutral"] / x["games"],
        early=x.get("early", x.get("earlyPass")),
        **extra,
    )


def basic(name, x, **extra):
    return line(
        name,
        x["correctCardsPerTurn"],
        turns=x["meanTurnsPerGame"],
        multi=x["multiClueRate"],
        n=x["completedGames"],
        vet=x["assassinHits"] / x["completedGames"],
        wrong=x["wrongTeamHits"] / x["completedGames"],
        neutral=x["neutralHits"] / x["completedGames"],
        **extra,
    )


def recall_line(name, x, **extra):
    return line(
        name,
        x["recall"],
        exact=x.get("exact", x.get("full")),
        first=x.get("firstHit"),
        agree=x.get("firstAgreement"),
        multiRecall=x.get("multi"),
        risk=x.get("avoid"),
        invalid=x.get("invalid"),
        **extra,
    )


# 1. English clue giving
owners = get("e/english-owners-scores")
for j, partner in enumerate(["combinedProxy", "local", "qwen", "qwenLM", "gemma2"]):
    rows = []
    for arm in ["bge", "four"] + gpts:
        score = owners["summary"][arm][partner]
        rows.append(
            line(
                L(arm),
                score["correct"],
                number=score["number"],
                multi=score["multi"],
                first=score["first"],
                target=score["targetRecall"],
                solved=score["complete"],
                vet=score["vet"],
                wrong=score["wrong"],
                neutral=score["neutral"],
                invalid=score["invalid"],
                vocab=None if arm in gpts else 30000,
                **read_stats(arm, "write"),
            )
        )
    add(
        "1a" + str(j + 1),
        "Guesser · " + L(partner),
        point,
        "64 English openings · compulsory picks",
        rows,
        "e/english-owners-scores e/execution",
        (
            "Four scored 2.23 against 2.22 for Sol. Twelve of 279 distinct queries used a local Gemma approximation. "
            if j == 0
            else ""
        )
        + "The guesser is a model. Each point times the clue giver only. GPT includes CLI startup and transport. BGE and Four use warm Node with data ready. A wrong pick ends the turn.",
        "ms",
        feature="Four",
    )
for i, name in enumerate(gpts):
    match = owners["matched"][name]["peers"]["four"]
    rows = []
    for key, author in [("control", "four"), ("scores", name)]:
        x = match[key]
        rows.append(
            line(
                L(author),
                x["correct"],
                number=x["number"],
                vet=x["vet"],
                invalid=x["invalid"],
                **read_stats(author, "write"),
            )
        )
    d, lo, hi = match["difference"]["correct"]
    add(
        "1b" + str(i + 1),
        "Other GPTs guess · " + L(name) + " vs Four",
        point,
        "64 boards · guesses from " + ", ".join(L(z) for z in gpts if z != name),
        rows,
        "e/english-owners-scores e/execution",
        f"Difference {d:+.3f} per opening, paired 95% interval [{lo:+.3f}, {hi:+.3f}]. Each author faces the same two other GPTs as Four in this comparison. The panel changes between authors.",
        "ms",
    )
sensitivity = get("a/sensitivity-games")
for i, (who, tests) in enumerate(sorted(sensitivity["panel"].items())):
    for j, (rule, test) in enumerate(tests.items()):
        r = test["comparison"]["effects"]["correctCardsPerTurn"]
        add(
            "1c" + str(i + 1) + chr(97 + j),
            L(who) + " · " + rule,
            rate,
            "512 full games per strategy · English",
            [games(L(name), x, vocab=30000) for name, x in test["cells"].items()],
            "a/sensitivity-games",
            f"Four’s change {r['estimate']:+.3f}, paired 95% interval [{r['lower']:+.3f}, {r['upper']:+.3f}]. "
            + "Matched aligns score scales. Native uses each model’s scale. Compulsory forces the announced number until an error. Cohere was held out of selection. Voyage and MPNet helped choose Four. "
            + guard,
            "vet",
            feature="Four",
        )
combo = {
    "four": "Four",
    "hybrid": "Combined + SWOW → Four",
    "standalone": "Combined + SWOW alone",
    "union": "Union → Four",
    "wide": "Four ×2 shortlist",
    "reversed": "Four → Combined + SWOW",
    "noNorms": "Combined alone",
    "noNormsHybrid": "Combined → Four",
}
screen = get("a/clue-screen")
for j, (who, x) in enumerate(screen["games"].items()):
    add(
        "1d" + str(j + 1),
        "Clue search · " + L(who),
        rate,
        "256 full games per method · 30k clues",
        [
            games(combo[s], z, **time(screen["timings"][s]), run="Lookup", vocab=30000)
            for s, z in x["profiles"].items()
        ],
        "a/clue-screen",
        "The arrow separates the shortlist from the final judge. Union lets Four judge proposals from both models. Combined without SWOW is included as a control. Warm timings use a common experimental implementation. "
        + guard,
        "ms",
        feature="Four",
    )
x = get("a/association-openings")
add(
    "1e",
    "A learned proxy for a person’s first picks",
    point,
    "512 English openings · simulated choices",
    [
        line(
            L(s),
            y["correct"],
            number=y["number"],
            solved=y["full"],
            vet=y["vet"],
            wrong=y["enemy"],
            neutral=y["neutral"],
        )
        for s, y in x["openings"].items()
    ],
    "a/association-openings",
    "A ranking fitted to recorded guesses imitates an unfamiliar partner. The estimator can share mistakes with the strategies it evaluates. These are simulated picks.",
    "vet",
    feature="Four",
)

# 2. Human-authored English clues
human = get("e/english-human-scores")
slices = {
    "cc": "Cultural Codes · mixed",
    "cc1": "Cultural Codes · one target",
    "cc2": "Cultural Codes · two targets",
    "cc3": "Cultural Codes · three targets",
    "strategy": "Strategy · three targets",
}
for j, (sl, title) in enumerate(slices.items()):
    x = human["slices"][sl]
    rows = []
    for model in ["bge-small", "bge-guarded", "gemma2", "gemini2", "qwen", "qwenLM", "combined"] + gpts:
        if model not in x["models"]:
            continue
        z = x["models"][model]["scores"]
        rows.append(recall_line(L(model), z, **read_stats(model, "read")))
    add(
        "2a" + str(j + 1),
        title,
        recall,
        f"{x['turns']} recorded human clues · all public cards",
        rows,
        "e/english-human-scores e/execution t/readers",
        "Fraction of intended targets ranked in the first N, averaged by clue. N is the intended count where the declared count is unavailable. The regular comparison batched eight clues per GPT call. The time axis uses the separate eight single-call probes per GPT. Local timing starts with the clue vector, Combined uses a table hit. Missing timings stay in the list.",
        "ms" if j == 0 else "run",
        True,
        "Combined + SWOW",
    )
for i, (group, info) in enumerate(get("e/english-followup")["groups"].items()):
    add(
        "2b" + str(i + 1),
        {"fresh": "New Strategy triples", "outside": "Clues outside the main pack"}.get(
            group, slices.get(group, group)
        )
        + " · votes",
        recall,
        str(info["n"]) + " human clues · exploratory fusion",
        [
            recall_line(L(m), dict(stats, invalid=stats["invalid"] / info["n"]), **read_stats(m, "read"))
            for m, stats in info["models"].items()
        ],
        "e/english-followup e/execution t/readers",
        "The post hoc vote adds Astra and Sol to the packed reader. Outside the pack, Gemini 2 anchors the vote. The vector vote uses three non-generative lists. Fresh triples use the same order for every model. No paid live API was tested. A vote would add multiple model calls.",
        "run",
        True,
        "Combined + SWOW",
    )
pub = get("a/public-boards")
for j, (cut, desc) in enumerate(
    [
        ("confirmation", "Held split"),
        ("connector", "Connector"),
        ("strategy", "Strategy"),
        ("novelConnector", "New Connector families"),
        ("novelStrategy", "New Strategy families"),
        ("cached", "Inside the dictionary"),
        ("missing", "Outside the dictionary"),
    ]
):
    x = pub["results"][cut]
    add(
        "2c" + str(j + 1),
        desc + " · links and sense features",
        recall,
        str(x["turns"]) + " clues · full remaining board",
        [recall_line(m, z) for m, z in x["models"].items()],
        "a/public-boards",
        "The target is the clue giver’s intention. Recorded guesses can differ from it. The held split separates clue families and boards. These feature recipes predate the final packed reader. The mixed training bucket is excluded.",
        "order",
        True,
    )
add(
    "2c8",
    "Graph, inverse rank and calibration",
    recall,
    str(pub["counts"]["development"]) + " development turns · Cultural Codes",
    [recall_line(m, z) for m, z in pub["development"].items()],
    "a/public-boards",
    "Screening only. Inverse rank discounts cards linked to many other clues. Diffusion follows neighboring words. CSLS adjusts for dense neighborhoods. Selection on these turns makes this an optimistic comparison.",
    "order",
    True,
)
for group, desc in [("openings", "Cultural Codes"), ("connector", "Connector"), ("strategy", "Strategy")]:
    x = get("a/extra-associations")["results"][group]
    names = {
        "local": "Local",
        "localNorms": "Local + SWOW",
        "mobile": "Combined",
        "mobileNorms": "Combined + SWOW",
        "gemma": "Gemma 2",
        "gemini": "Gemini 2",
    }
    add(
        "2d" + str(["openings", "connector", "strategy"].index(group) + 1),
        desc + " · human association links",
        recall,
        str(x["n"]) + " clues · recorded targets",
        [recall_line(names.get(m, m), z) for m, z in x["means"].items()],
        "a/extra-associations",
        "SWOW adds human word associations. Cross-fitted Cultural Codes predictions reuse the study data. Connector draws on related associations, so transfer there warrants caution. The 160-turn sample uses a different mix.",
        "order",
        True,
        "Combined + SWOW",
    )
for j, (which, desc) in enumerate(
    [("culturalCodes", "Cultural Codes"), ("connector", "Connector"), ("strategyHumanClues", "Strategy")]
):
    x = get("a/dimensions-public")["results"]
    rows = []
    for s, c in x.items():
        a = c[which]["recall"]
        dims, fmt = s.split("-")
        rows.append(
            line(
                s.replace("-", " · "),
                a["rates"][s],
                dim=int(dims),
                mb=30000 * int(dims) * (1 if fmt == "int8" else 4) / 1e6,
                family=fmt,
                n=a["n"],
            )
        )
    add(
        "2e" + str(j + 1),
        "Gemini 2 precision · " + desc,
        recall,
        str(a["n"]) + " public-board turns · fixed embeddings",
        rows,
        "a/dimensions-public",
        "The storage axis is an estimate for 30,000 dense vectors, excluding indices, scales and metadata. Unit-normalized prefixes and quantized vectors are compared on the same turns. No request-time model generation.",
        "mb",
        True,
        "768 · int8",
    )


# 3. Italian clue giving. Keep the unforced and constrained outcomes distinct.
ital = {
    "control": "10k meaning",
    "wide": "Previous 30k",
    "human": "10k + Padova",
    "four": "10k Four",
    "wideHuman": "Previous + Padova",
    "fourHuman": "10k Four + Padova",
    "fourWide": "30k Four",
    "all": "30k Four + Padova",
    "guidedOld": "Guided previous",
    "guidedOldHuman": "Guided old + Padova",
    "revised": "Revised 30k",
    "revisedHuman": "Revised + Padova",
    "guidedNew": "Guided revised",
    "guidedNewHuman": "Guided new + Padova",
    "uniform": "Uniform correction",
    "ratings": "Ratings only",
    "gloss": "Meanings only",
    "veto": "Reduce only",
    "switch1_10": "Four on first turn",
    "projection": "Projection",
    "guide-projection": "Guided projection",
    "guide-learned": "Learned guide",
}


def il(s):
    return ital.get(s, s)


def itaux(s, sim=False):
    depth = get("q/freeze")["policies"][s]["policy"]["depth"]
    t = get("q/table-timing" if sim else "t/runtime")["results"].get(s, {})
    return dict(
        vocab=depth,
        run="Lookup" if sim else "Local",
        mb=None if sim else (7.99569 if depth == 10000 else 19.89511),
        **time(t),
    )


def itopening(s, x, criterion, sim=False):
    return line(
        il(s),
        x[criterion],
        **itaux(s, sim),
        multi=x["multi"],
        first=x["first"],
        number=x["number"],
        exact=x["exact"],
        vet=x["vet"],
        wrong=x["opponent"],
        neutral=x["neutral"],
        extra=x["extra"],
        cover=x["coverage"],
        target=x["recall"],
    )


for j, (cut, criterion) in enumerate(
    [("natural", "correct"), ("extra", "exact"), ("natural", "recall"), ("extra", "correct")]
):
    title = (
        ("Unrestricted openings" if cut == "natural" else "Extra 20k only")
        + " · "
        + {"correct": "friendly hits", "exact": "exact pairs", "recall": "intended cards"}[criterion]
    )
    for i, who in enumerate(["pooled", "astra", "sol"]):
        x = get("q/repeat")["means"][who][cut]
        note = (
            "The clue giver chose its own count and targets. Revised vs previous gained 0.360 friendly cards [0.238, 0.481] pooled. Revised vs 10k was −0.0125 [−0.081, +0.054]."
            if cut == "natural"
            else "Both strategies had to offer exactly two targets with a clue from the extra 20k. Targets could change. A missing offer scored zero. Pooled exact pair recovery rose 37.5 percentage points [30.2, 45.0]."
        )
        add(
            "3a" + str(j + 1) + chr(97 + i),
            title + " · " + ("both readers" if i == 0 else L(who)),
            {"exact": "Exact pair recovery", "correct": point, "recall": recall}[criterion],
            "240 fresh Italian boards · " + ("Astra and Sol" if i == 0 else L(who)),
            [itopening(s, z, criterion) for s, z in x.items()],
            "q/repeat t/runtime q/freeze",
            note
            + " The two primary contrasts with previous 30k use 97.5% intervals. The unrestricted 10k comparison uses 95%. Timing uses a separate warm search on normal openings for each profile. The GPT readers are offline evaluators.",
            "ms",
            criterion != "correct",
            "Revised 30k",
        )
for i, name in enumerate(["mean", "astra", "sol"]):
    data = get("e/meaning-confirmation")["results"][name]
    rows = []
    for arm, stage in [("e5", "baseline"), ("vetsure", "prior"), ("semrich", "candidate")]:
        x = data[arm]["scores"]
        rows.append(
            line(
                L(arm),
                x["correct"],
                **time(get("e/meaning-performance")[stage]),
                number=x["number"],
                vet=x["vet"],
                multi=x["multi"],
                target=x["targetRecall"],
                neutral=x["neutral"],
                wrong=x["wrong"],
                first=x["first"],
                vocab=10000,
                run="Local",
            )
        )
    add(
        "3b" + str(i + 1),
        "First 10k improvements · " + ("both readers" if i == 0 else L(name)),
        point,
        "96 Italian openings · fixed 10k vocabulary",
        rows,
        "e/meaning-confirmation e/meaning-performance",
        "The split strategy gives helpful and dangerous links separate scores. The meaning filter checks support from related words and translations. These are GPT guesses. The later 240 boards are a different sample.",
        "ms",
        feature="Meaning filter",
    )
for j, (cut, criterion) in enumerate([("natural", "correct"), ("extra", "exact"), ("pair", "exact")]):
    for i, who in enumerate(["pooled", "astra", "sol"]):
        data = get("q/blind")["means"][who][cut]
        add(
            "3c" + str(j + 1) + chr(97 + i),
            ["Free choice", "Extra words only", "Two targets only"][j]
            + " · "
            + ("both readers" if not i else L(who)),
            point if criterion == "correct" else "Exact pair recovery",
            "128 first-round boards · blind model readers",
            [itopening(s, x, criterion, True) for s, x in data.items()],
            "q/blind q/table-timing q/freeze",
            "Illustrative screen. Precomputed simulation timings omit application vector math and loading. Padova is an optional association signal. Missing offers score zero. The separate 240-board test repeats the principal comparison.",
            "ms",
            criterion != "correct",
            "Revised 30k",
        )
for j, key in enumerate(["assigned", "bothOffered", "differentClues"]):
    sample = get("q/matched")["panels"]["pooled"][key]
    add(
        "3d" + str(j + 1),
        "Same pair · " + ["all assignments", "both offered", "different clues"][j],
        "Exact pair recovery",
        str(sample["pairs"]) + " fixed target pairs · Astra and Sol",
        [
            line(il(arm) if arm != "fallback" else "Revised + fallback", sample[arm])
            for arm in ["wide", "revised", "fallback"]
            if arm in sample
        ],
        "q/matched",
        "Each arm must cover the same two cards. The all-assignment estimate includes missing offers. Restricting to boards with two offers changes the sample. This diagnostic separates improved wording from choosing easier targets.",
        "order",
        True,
        "Revised 30k",
    )

# 4. Italian guessing. No recorded games in these tests.
for j, (group, x) in enumerate(get("e/italian-confirmation")["typed"]["groups"].items()):
    vals = x["metrics"]
    names = {
        "all": "All diagnostic clues",
        "extra": "Extra 20k cues",
        "bank": "In the original bank",
        "outside": "Outside the bank",
        "hard": "Hard cues",
        "ordinary": "Ordinary cues",
    }
    rows = [
        line(name, vals["recall"][s], exact=vals["exact"][s], **time(timer[t]), run="Local")
        for name, s, t in [("E5", "baseline", "itDirect"), ("E5 + links", "candidate", "itEnhanced")]
    ]
    add(
        "4a" + str(j + 1),
        names[group],
        recall,
        f"{x['clues']} authored clues · {x['boards']} boards",
        rows,
        "e/italian-confirmation t/readers",
        "Each authored clue has eight distractor sets. The authors knew E5’s weaknesses. Time measures scoring after encoding, on 128 independent synthetic inputs. The latest 30k change leaves this reader unchanged.",
        "ms",
        True,
        "E5 + links",
    )
for i, which in enumerate(["all", "first"]):
    x = get("e/italian-human")[which]
    for j, (metric, label) in enumerate(
        [
            ("top10", "Top 10 recall"),
            ("expectedFirstAmong25", "Expected first among 25"),
            ("reciprocalRank", "Mean reciprocal rank"),
        ]
    ):
        m = x["metrics"][metric]
        add(
            "4b" + str(i + 1) + chr(97 + j),
            label + " · " + ("first responses" if i else "all responses"),
            label,
            f"62 Italian cues · {x['eligible']:,} eligible of {x['observed']:,} responses",
            [line("E5", m["baseline"]), line("E5 + links", m["candidate"])],
            "e/italian-human",
            "Independent association task with 56 participants. Only responses matching deck cards can be ranked. The 25-card score estimates random distractors. No game was played. Linked minus baseline, 95% interval ["
            + ", ".join(f"{v:+.3f}" for v in m["interval95"])
            + "].",
            "order",
            metric != "reciprocalRank",
            "E5 + links",
        )

# 5. Whole games, matched partners, and release validation
for i, who in enumerate(["same", "outside", "itbert", "use", "m3"]):
    cells = get("q/games")["means"][who]
    for j in [0, 1]:
        subset = cells.keys() if j else ["control", "wide", "revised"]
        rows = []
        for s in subset:
            x = cells[s]
            rows.append(
                line(
                    il(s),
                    x["correct"],
                    vet=x["vet"],
                    multi=x["multi"],
                    turns=x["turns"],
                    number=x["number"],
                    wrongTurn=x["opponent"],
                    neutralTurn=x["neutral"],
                    early=x["passedEarly"],
                    extra=x["extra"],
                    **itaux(s, j),
                )
            )
        add(
            ("5b" if j else "5a") + str(i + 1),
            L(who) + " · " + ("all Italian variants" if j else "release choices"),
            rate,
            "256 full games per reader and method · Italian",
            rows,
            "q/games q/freeze " + ("q/table-timing" if j else "t/runtime"),
            (
                "Times use precomputed simulation tables. "
                if j
                else "Times use warm application search on 32 openings, twice each. "
            )
            + "Built-in guesses can pass. Outside readers take the declared number until a mistake. Outside mean averages three models. "
            + guard,
            "ms",
            feature="Previous 30k" if not i else "Revised 30k",
        )
for dr, stage in enumerate(["replication", "duels"]):
    pairs = get("q/" + stage)["comparisons"]
    for i, who in enumerate(["same", "outside", "itbert", "use", "m3"]):
        rows = []
        for label, match in pairs.items():
            first, second = label.split("-")
            x = match[who]
            w = x["winRate"]
            rows.append(
                line(
                    il(first) + " vs " + il(second),
                    w["estimate"],
                    lo=w.get("low"),
                    hi=w.get("high"),
                    n=x["games"],
                    vet=x["ownVet"] / x["games"],
                )
            )
        add(
            ("5c" if not dr else "5d") + str(i + 1),
            L(who) + " · " + ("fresh duels" if not dr else "initial duels"),
            "First strategy wins",
            "256 boards · both colors per method · Italian",
            rows,
            "q/" + stage,
            "The first strategy is the numerator. Each comparison played both sides on each board. Intervals use paired boards. In the fresh built-in duel, the previous 30k won 411 of 512 games against revised.",
            "order",
            True,
        )
for i, who in enumerate(["same", "minilm-l6"]):
    app = get("e/app-comparison")["results"]
    filename = "g/italian-play-" + ("minilm-transfer" if i else "policy") + "-benchmark"
    x = get(filename)
    rows = []
    for arm in ["e5", "vetsure", "semrich"]:
        for depth in ["3000", "10000"]:
            rows.append(
                basic(L(arm) + " " + depth[:-3] + "k", app[arm][depth][who], vocab=int(depth), family=L(arm))
            )
    for policy in ["current", "hybrid"]:
        label = "30k legacy picker" if policy == "current" else "Previous 30k"
        rows.append(basic(label, x["policies"][policy], vocab=30000, family="30k"))
    add(
        "5e" + str(i + 1),
        L(who) + " · Italian app regression",
        rate,
        "100 controlled boards per strategy · Italian",
        rows,
        "e/app-comparison " + filename + (" t/paired" if i == 0 else ""),
        "The 3k and 10k runs use the historical app benchmark. The release runs the previous 30k strategy with a legacy or hybrid clue picker. Hybrid is the app default. MiniLM is an intentionally mismatched reader. "
        + guard,
        "vocab",
        feature="Previous 30k",
    )
v = get("a/vocabulary-games")["measured"]
speed = get("a/vocabulary-speed")["results"]
rows = []
for count in v:
    for s, speedKey in [("bge-small", "current"), ("plan-greedy", "greedy"), ("plan-wide", "planner")]:
        x = v[count]["profiles"][s]
        rows.append(
            games(
                L(s) + " " + str(int(count) // 1000) + "k",
                x,
                vocab=int(count),
                family=L(s),
                **time(speed[count][speedKey]),
            )
        )
add(
    "5f",
    "English · vocabulary and planning",
    rate,
    "512 full games per cell · known BGE teammate",
    rows,
    "a/vocabulary-games a/vocabulary-speed",
    "BGE uses the standard clue policy. Greedy takes the best immediate group. Planner leaves coverable groups for later. All three are tuned to a known bot. Warm overall timings include preparing the board. Planning is experimental.",
    "vocab",
    feature="Planner 30k",
)
for j, (name, test) in enumerate(get("a/guesser-games")["results"].items()):
    add(
        "5g" + str(j + 1),
        L(name) + " gives the clue · English bots",
        rate,
        "512 full games per guesser",
        [
            games({"bge": "BGE", "gemini": "Gemini 2", "portable": "Combined + SWOW"}[m], x)
            for m, x in test["methods"].items()
        ],
        "a/guesser-games",
        "This measures compatibility in a bot pair. A team using matching embeddings can exploit agreements that people do not share. "
        + guard,
        "vet",
    )


# Detailed experiments retained so screened variants can be inspected without
# merging their observations or transferring a time from another implementation.
def invert(arms):
    out = defaultdict(dict)
    for name, panels in arms.items():
        for who, x in panels.items():
            out[who][name] = x
    return out


def game_grid(prefix, tag, table, source, note, fmt=L):
    for i, (partner, data) in enumerate(table.items()):
        rows = [games(fmt(a), x) for a, x in data.items()]
        add(
            prefix + str(i + 1),
            tag + " · " + L(partner),
            rate,
            str(rows[0]["n"]) + " games per method · English",
            rows,
            source,
            note,
            "vet",
        )


screening = (
    "Development screen only. The partner and boards helped select the method. No claim about real players."
)
panels = get("a/strategy-screens")
for i, name in enumerate(["matrix", "screen", "development"]):
    game_grid(
        "1f" + str(i + 1) + ".",
        ["Cross-play", "Candidate screen", "Finalists"][i],
        invert(panels[name]),
        "a/strategy-screens",
        screening,
    )
game_grid(
    "1g",
    "Confirmation",
    {s: x["cells"] for s, x in get("a/strategy-games")["confirmation"].items()},
    "a/strategy-games",
    "Same seeded boards for each clue giver. MPNet and Voyage had helped select Four. The built-in BGE partner favors BGE. "
    + guard,
)
game_grid(
    "1h",
    "Race score screen",
    invert({s: x["cells"] for s, x in get("a/pace-screen")["scores"].items()}),
    "a/pace-screen",
    screening,
)
game_grid(
    "1i",
    "Race score confirmation",
    {s: x["cells"] for s, x in get("a/pace-confirmation")["panel"].items()},
    "a/pace-confirmation",
    "Four-race changes risk according to the game score. Read fatal errors alongside the pace improvement.",
)
for i, (who, panel) in enumerate(get("a/pressure")["panel"].items()):
    add(
        "1j" + str(i + 1),
        "Compulsory picks · " + L(who),
        point,
        "512 openings · English",
        [
            line(
                "Four " + str(int(s) // 1000) + "k" if s.isdigit() else L(s),
                x["correct"],
                number=x["number"],
                vet=x["vet"],
                wrong=x["enemy"],
                neutral=x["neutral"],
                vocab=int(s) if s.isdigit() else 30000,
            )
            for s, x in panel["results"].items()
        ],
        "a/pressure",
        "Every reader takes the announced number unless a mistake ends the turn. No stopping threshold can confer a scale advantage.",
        "vocab",
    )
wins = [(L(s), x) for s, x in get("a/strategy-games")["duel"].items()]
wins.extend(("Cohere " + s, x) for s, x in get("a/cohere-duels")["competition"].items())
add(
    "1k",
    "Four vs BGE · each partner",
    "Four wins",
    "512 paired boards · two colors per partner",
    [
        line(label, x["winRate"], lo=x["interval"][0], hi=x["interval"][1], n=x["boards"] * 2)
        for label, x in wins
    ],
    "a/strategy-games a/cohere-duels",
    "Each point is a separate duel with the stated partner on both sides. Cohere used a different board block. With the standard BGE guesser, Four loses its advantage.",
    "order",
    True,
)
for j, cut in enumerate(["culturalCodes", "connector", "strategyHumanClues", "strategyGptClues"]):
    raw = get("a/retrieval-public")["results"][cut]["recall"]
    google = get("a/cloud-public")["results"][cut]["recall"]
    assert raw["n"] == google["n"]
    scores = dict(raw["rates"])
    scores["Gemini 2"] = google["rates"]["Gemini Embedding 2"]
    add(
        "2f" + str(j + 1),
        "Embeddings · " + ["Cultural Codes", "Connector", "Strategy human clues", "Strategy GPT clues"][j],
        recall,
        str(raw["n"]) + " turns · public cards only",
        [line(n, y) for n, y in scores.items()],
        "a/retrieval-public a/cloud-public",
        "The corrected test keeps all visible cards, including untargeted friendly cards. Gemma means EmbeddingGemma 2. Scaled, coherence and contrast variants adjust the score geometry.",
        "order",
        True,
    )
for i, (src, desc) in enumerate(
    [
        ("a/generalization", "Family and board checks"),
        ("a/combination", "Combining features"),
        ("a/mobile-signals", "Qwen response signals"),
    ]
):
    for j, (group, x) in enumerate(get(src)["results"].items()):
        if "models" not in x:
            continue
        add(
            "2g" + str(i + 1) + chr(97 + j),
            desc + " · " + group,
            recall,
            str(x["turns"]) + " clues · public board",
            [recall_line(m, z) for m, z in x["models"].items()],
            src,
            "Feature checks on reused datasets. Openings uses cross-fitting with opening and clue-family separation. The cards split holds out target words. A feature gain here is exploratory.",
            "order",
            True,
        )
for i, (label, panel) in enumerate(get("a/transfer-clues")["results"].items()):
    for j, (group, x) in enumerate(panel.items()):
        add(
            "2h" + str(i + 1) + chr(97 + j),
            "Connector " + label[-1] + " · " + group,
            recall,
            str(x["n"]) + " turns · 20 words visible",
            [
                recall_line({"gemma": "Gemma 2", "local": "Local", "localNorms": "Local + SWOW"}.get(m, m), z)
                for m, z in x["means"].items()
            ],
            "a/transfer-clues",
            "The experiments share boards. Association norms informed the design of Connector. Common subsets apply the prior coverage restriction.",
            "order",
            True,
        )
for i, stage in enumerate(["confirmation", "development"]):
    rows = []
    for name, p in get("a/history")["results"].items():
        x = p[stage]
        if name.endswith("learned"):
            rows.append(recall_line(name.split("-")[0] + " baseline", x["baseline"]))
        rows.append(recall_line(name, x["adjusted"]))
    add(
        "2i" + str(i + 1),
        "Public history · " + stage,
        recall,
        "Cultural Codes · prior public clues only",
        rows,
        "a/history",
        "Retain public earlier clues from the same stream. The adjustment for unresolved clues can also boost a distractor.",
        "order",
        True,
    )
x = get("a/grade-screen")["results"]
add(
    "2i3",
    "Pairwise ratings · development",
    recall,
    str(x["n"]) + " development turns",
    [recall_line(m, z) for m, z in x["models"].items()],
    "a/grade-screen",
    screening,
    "order",
    True,
)
for i, (k, x) in enumerate(get("a/public-turns")["results"].items()):
    add(
        "2j" + str(i + 1),
        "Passing decision · " + k,
        "Goal cards / turn",
        str(x["n"]) + " replays · human clues",
        [
            line(m, z["goalCards"], risk=z["black"], neutralTurn=z["neutral"], early=z["passBeforeN"])
            for m, z in x["models"].items()
        ],
        "a/public-turns",
        "The bot can stop early. Outcomes include friendly cards outside the intended set. A role is consulted only after ranking to evaluate the pick.",
        "risk",
    )
x = get("a/decisions")["crossed"]
add(
    "2j4",
    "Stopping rules · cross-fitted",
    "Goal cards / turn",
    str(x["turns"]) + " turns · Cultural Codes",
    [
        line(s, y["means"]["goals"], risk=y["means"]["black"], neutralTurn=y["means"]["neutral"])
        for s, y in x["methods"].items()
    ],
    "a/decisions",
    "Same-attempt controls hold the pick budget fixed. Taking every declared pick can improve yield at the expense of safety.",
    "risk",
)
game_grid(
    "5h",
    "Planning variants",
    invert({s: x["cells"] for s, x in get("a/partner-screen")["scores"].items()}),
    "a/partner-screen",
    screening,
)
game_grid(
    "5i",
    "Planning confirmation",
    {m: x["cells"] for m, x in get("a/partner-games")["comparison"].items()},
    "a/partner-games",
    "A fixed partner can anticipate the exact guess order. These novel boards check transfer between boards with that same partner.",
)
for j, (who, x) in enumerate(get("a/partner-games")["stress"].items()):
    add(
        "5j" + str(j + 1),
        "Planner stress · " + who,
        rate,
        "English games · " + str(x["listener"]),
        [games(title, x[name]) for name, title in [("baseline", "BGE"), ("selected", "Planner")]],
        "a/partner-games",
        "Noisy guesses or a different calibrated partner break the assumption that the simulated order will be followed.",
        "vet",
    )
add(
    "5k",
    "Early dictionary screen",
    rate,
    "20-game smoke test · development",
    [
        basic(L(x["model"]) + " " + str(x["count"] // 1000) + "k", x, vocab=x["count"], family=L(x["model"]))
        for x in get("a/scale-games")
    ],
    "a/scale-games",
    "Small development run. Use the independent, larger 512-game planner comparison to assess dictionary size for a known BGE bot.",
    "vocab",
)
bekko = get("a/bekko-results")
rr = []
for m, x in bekko["play"].items():
    mod = bekko["models"]["BGE" if m == "base" else m]
    rr.append(
        basic(
            "BGE" if m == "base" else m,
            dict(x, completedGames=20),
            ms=mod["analysis"]["10000"]["median"],
            dim=mod["encoder"]["dimensions"],
            encode=mod["encoder"]["latencyMs"]["1"][0],
        )
    )
add(
    "5l",
    "Bekko and static encoders",
    rate,
    "20 English games · MiniLM-L6 guesses · 10k",
    rr,
    "a/bekko-results",
    "Historical speed screen before the search optimization. Fast encoding does not remove the cost of searching the full dictionary. Only the gameplay measure is used here. The old restricted target pools are excluded.",
    "ms",
)
rr = []
for m, z in bekko["models"].items():
    for depth, x in z["analysis"].items():
        rr.append(
            line(
                m + " " + str(int(depth) // 1000) + "k",
                x["median"],
                ms=z["encoder"]["latencyMs"]["1"][0],
                vocab=int(depth),
                dim=z["encoder"]["dimensions"],
                family=m,
            )
        )
add(
    "6a",
    "What a faster encoder changes",
    "Search time (ms)",
    "English timing screen · lower is better",
    rr,
    "a/bekko-results",
    "X measures one term. Y measures both teams before the scoring optimization. Neither includes a download. Lower values are faster on both axes.",
    "ms",
)
for stage, src in enumerate(["e/italian-development", "e/owner-development", "e/meaning-development"]):
    data = get(src)
    if stage == 0:
        arms = data["decisions"]
        add(
            "3e1",
            "Association designs · screening",
            point,
            "160 openings per variant · Italian",
            [
                line(
                    m,
                    z["opening"]["correct"],
                    family=z["family"],
                    exact=z["opening"]["exact"],
                    vet=z["opening"]["vet"],
                    multi=z["opening"]["multi"],
                )
                for m, z in arms.items()
            ],
            src,
            screening,
            "vet",
        )
        full = {m: z["games"] for m, z in arms.items() if "games" in z}
    else:
        items = data["openings"]
        if stage == 2:
            items = {m: z["correct"] for m, z in items.items()}
        for idx, (who, t) in enumerate(invert(items).items()):
            rows = [
                line(m, z["correct"], exact=z["exact"], vet=z["vet"], multi=z["multi"])
                if stage == 1
                else line(m, z)
                for m, z in t.items()
            ]
            add(
                "3e" + str(stage + 1) + chr(97 + idx),
                ["", "Split scores", "Meaning filter"][stage] + " · " + L(who),
                point,
                "Italian development openings",
                rows,
                src,
                screening,
                "order",
            )
        full = data["games" if stage == 2 else "finalists"]
        for idx, (who, t) in enumerate(invert(data["positions"]).items()):
            add(
                "3f" + str(stage) + chr(97 + idx),
                ["", "Split scores", "Meaning filter"][stage] + " · " + L(who),
                "Correct / position",
                "Midgame development positions",
                [
                    line(
                        m,
                        z["correct"] / z["positions"],
                        n=z["positions"],
                        multi=z["multi"] / z["positions"],
                        risk=z["vet"] / z["positions"],
                    )
                    for m, z in t.items()
                ],
                src,
                screening,
                "risk",
            )
    for j, (who, d) in enumerate(invert(full).items()):
        add(
            "5m" + str(stage + 1) + chr(97 + j),
            ["Association links", "Split scores", "Meaning filter"][stage] + " · " + L(who),
            rate,
            "Italian game screen · " + ("64" if not stage else "128") + " games",
            [
                line(
                    m,
                    z["correct"],
                    vet=z["vet"] / z.get("games", 64),
                    multi=z["multi"],
                    turns=z["turns"] / z.get("games", 1),
                )
                for m, z in d.items()
            ],
            src,
            screening,
            "vet",
        )
for j, src in enumerate(["e/italian-confirmation", "e/owner-confirmation", "e/meaning-games"]):
    data = get(src)
    for k, (who, x) in enumerate((data["paired"] if j < 2 else data["vs"]["e5"]["paired"]).items()):
        partner, depth = who.split("-")
        phases = [("E5", x["baseline"])]
        if j == 2:
            phases.append(("Split scores", data["vs"]["vetsure"]["paired"][who]["baseline"]))
        phases.append((["Association links", "Split scores", "Meaning filter"][j], x["candidate"]))
        add(
            "5n" + str(j + 1) + "." + str(k + 1),
            phases[-1][0] + " · " + L(partner) + " " + depth[:-3] + "k",
            rate,
            str(x["boards"]) + " paired Italian games per variant",
            [
                line(
                    m,
                    z["correct"] / z["turns"],
                    vet=z["vet"] / x["boards"],
                    multi=z["multi"] / z["turns"],
                    turns=z["turns"] / x["boards"],
                )
                for m, z in phases
            ],
            src,
            "These earlier stages used separate sets of boards. Compare only the methods within one panel. "
            + guard,
            "vet",
        )


# 30k extension screens, the 2 × 2 × 2 study, no-answer controls and word checks.
def it_meas(name, z, mode):
    if mode == "games":
        return line(
            name,
            z["correct"],
            turns=z["turns"],
            vet=z["vet"],
            multi=z["multi"],
            wrongTurn=z.get("wrong", z.get("opponent")),
            neutralTurn=z["neutral"],
        )
    return line(
        name,
        z["exact"] if mode == "fixed" else z["correct"],
        vet=z["vet"],
        number=z.get("number"),
        multi=z["multi"],
        cover=z.get("coverage"),
        exact=z.get("exact"),
    )


def it_grid(key, desc, mode, arms, source, base, note):
    add(
        key,
        desc,
        {"games": rate, "opening": point, "fixed": "Exact recovery"}[mode],
        base,
        [it_meas(il(name), z, mode) for name, z in arms.items()],
        source,
        note,
        "order" if mode == "fixed" else "vet",
        mode == "fixed",
    )


for i, name in enumerate(["games", "openings", "blind", "extension"]):
    src = "p/" + name
    data = get(src)
    for j, (test, x) in enumerate([(k, v) for k, v in data.items() if isinstance(v, dict) and "scores" in v]):
        mode = "games" if test in ["known", "transfer", "same"] else "fixed" if test == "pair" else "opening"
        for off, (who, ss) in enumerate(dict(pooled=x["scores"], **x.get("byReader", {})).items()):
            it_grid(
                ("5o" if mode == "games" else "3g") + str(i + 1) + str(j + 1) + chr(97 + off),
                ("Projection study" if name == "extension" else "Earlier factorial")
                + " · "
                + test
                + " · "
                + L(who),
                mode,
                ss,
                src,
                {
                    "games": "Full games",
                    "openings": "512 openings",
                    "blind": "128 openings · Astra and Sol",
                    "extension": "Projection screen",
                }[name],
                "Earlier 30k means the original extension, before semantic rescoring. The three factors were vocabulary, Four and Italian association norms from Padova. A Padova label describes a signal, never a human player.",
            )
it_grid(
    "4c",
    "Padova · reader only",
    "games",
    {s: z["scores"] for s, z in get("p/games")["operativeOnly"].items()},
    "p/games",
    "256 Italian games · guesser change only",
    "These controls enable the Padova signal on the guessing side. The selected production reader uses the earlier association table.",
)
for i, (stage, variants) in enumerate(get("p/development").items()):
    for j, who in enumerate(["transfer", "same"]):
        for idx, (mode, key) in enumerate(
            [("games", "games"), ("opening", "opening"), ("fixed", "forcedPair")]
        ):
            d = {
                m: u["readings"][who][key]
                for m, u in variants.items()
                if key in u["readings"].get(who, {}) and u["readings"][who][key]
            }
            it_grid(
                ("5p" if not idx else "3h") + str(i + 1) + str(j + 1) + chr(97 + idx),
                "Italian tuning · " + stage + " · " + who + " · " + key,
                mode,
                d,
                "p/development",
                "First extension · development",
                screening,
            )
for j, (who, x) in enumerate(get("q/openings")["means"].items()):
    for off, key in enumerate(["natural", "pair", "extra"]):
        it_grid(
            "3i" + str(j + 1) + chr(97 + off),
            L(who) + " · " + key,
            "opening" if not off else "fixed",
            x[key],
            "q/openings",
            "512 Italian openings · fixed model readers",
            "First-round transfer screen. Each reader ranks from public information. Missing offers score zero.",
        )
for j, who in enumerate(["outside", "bot"]):
    x = get("q/development")["measured"]
    it_grid(
        "5q" + str(j + 1),
        "Revised scores · " + who,
        "games",
        {m: z[who] for m, z in x.items()},
        "q/development",
        "Semantic development candidates",
        screening,
    )
for j, (who, arms) in enumerate(get("q/supplement")["sensitivity"]["scores"].items()):
    for t, key in enumerate(["games", "natural", "pair", "extra"]):
        mode = ["games", "opening", "fixed", "fixed"][t]
        it_grid(
            ("5r" if not t else "3j") + str(j + 1) + chr(97 + t),
            "Filter check · " + L(who) + " · " + key,
            mode,
            {k: z[key] for k, z in arms.items()},
            "q/supplement",
            "Supplementary checks",
            "These include alternative teaching signals and filtering strengths. They reuse the study boards. The readers are model proxies.",
        )
for i, stage in enumerate(["duels", "replication"]):
    panel = get("q/supplement")[stage]["comparisons"]
    for j, who in enumerate(["same", "itbert", "use", "m3", "outside"]):
        rows = []
        for k, y in panel.items():
            a, b = k.split("-")
            x = y[who]
            w = x["winRate"]
            rows.append(
                line(il(a) + " vs " + il(b), w["estimate"], n=x["games"], lo=w.get("low"), hi=w.get("high"))
            )
        add(
            "5s" + str(j + 1) + chr(97 + i),
            "Meanings without ratings · " + stage + " · " + L(who),
            "First strategy wins",
            "Supplement · paired colors",
            rows,
            "q/supplement",
            "An ablation removes direct ratings from the semantic correction. This is supplementary evidence from simulation.",
            "order",
            True,
        )
for i, (dataset, x) in enumerate(get("q/lexical-validation")["statistics"].items()):
    for j, n in enumerate(next(iter(x["results"].values()))):
        add(
            "3k" + str(i + 1) + chr(97 + j),
            dataset + " · top " + n,
            "Link recall",
            str(x["pairs"]) + " association pairs · Italian",
            [line(il(k), z[n]["recall"]) for k, z in x["results"].items()],
            "q/lexical-validation",
            "Word-level diagnostic on association and puzzle data. Only existing pair scores are tested. Small or reverse-direction samples are particularly noisy.",
            "order",
            True,
        )
for i, source in enumerate(["q/matched", "q/fixed-pairs"]):
    for j, (who, z) in enumerate(get(source)["panels"].items()):
        sample = z["assigned"]
        add(
            "3l" + str(i + 1) + chr(97 + j),
            "Forced pair · " + L(who) + " · " + ("repeat" if i == 0 else "first sample"),
            "Exact pair recovery",
            str(sample["pairs"]) + " assignments · no target choice",
            [
                line(il(m) if m != "fallback" else "With fallback", sample[m])
                for m in ["wide", "revised", "fallback"]
                if m in sample
            ],
            source,
            "Same target cards per arm. Unavailable clues count as misses. The opening score can improve more when each algorithm can choose which pair to connect.",
            "order",
            True,
        )


# Early clue review, unknown clues, table compression, public ranking and stability.
legacy = get("a/games")
for i, (who, ids) in enumerate(
    [
        ("BGE", "base gemma2-same blend-gemma2-same blend-minilm-l12-same review-same"),
        (
            "MiniLM L6",
            "transfer gemma2-minilm-l6 blend-gemma2-minilm-l6 blend-minilm-l12-minilm-l6 review-minilm-l6 conservative bold",
        ),
        ("MPNet", "bge-small-mpnet gemma2-mpnet blend-minilm-l12-mpnet review-mpnet-base"),
    ]
):
    rows = []
    for arm in ids.split():
        z = legacy["smoke"][arm]
        rows.append(basic(arm, dict(z, completedGames=z["gameCount"])))
    add(
        "1m" + str(i + 1),
        "Original blends · " + who,
        rate,
        "Early smoke tests · English",
        rows,
        "a/games",
        "The review method only reorders an existing shortlist. It cannot invent a missing clue. Small panels were used to reject weak variants.",
        "vet",
    )

    def part(m):
        return 2 if "mpnet" in m else 0 if "same" in m else 1

    rows = []
    for m, z in legacy["calibration"].items():
        if part(m) != i:
            continue
        row = {key: x["candidate"] for key, x in z["metrics"].items()}
        rows.append(
            line(
                m,
                row["correctCardsPerTurn"],
                vet=row["assassinRate"],
                turns=row["meanTurnsPerGame"],
                wrong=row["wrongTeamHitsPerGame"],
                neutral=row["neutralHitsPerGame"],
                n=z["pairedBoards"],
            )
        )
    add(
        "1n" + str(i + 1),
        "Early calibration · " + who,
        rate,
        "English calibration boards",
        rows,
        "a/games",
        "Confirmed only within this tuning panel. The subsequent multi-listener search is a different policy.",
        "vet",
    )
x = get("a/portable-openings")
add(
    "1p",
    "Alternative shortlists and judges",
    point,
    "512 paired openings · 3 outside readers",
    [
        line(
            m,
            y["means"]["correct"],
            vet=y["means"]["vet"],
            multi=y["means"]["multi"],
            number=y["means"]["number"],
            solved=y["means"]["success"],
        )
        for m, y in x["results"].items()
    ],
    "a/portable-openings",
    "Earlier screen. Groups proposes a new candidate set, opinion uses a different final score and both changes them together. Readers have appeared in earlier work.",
    "vet",
)
for j, (who, x) in enumerate(get("a/unknown-clues")["results"].items()):
    add(
        "2k" + str(j + 1),
        "Uncached clues · " + who,
        recall,
        str(x["turns"]) + " out-of-bank turns",
        [recall_line(m, z["metrics"]) for m, z in x["comparisons"].items()],
        "a/unknown-clues",
        "Projecting teacher scores onto the BGE basis or borrowing nearby clues is intended to handle missing words. No new game labels were used to train these projections.",
        "order",
        True,
    )
add(
    "2k4",
    "Qwen 8B response scoring",
    recall,
    "300 development turns · local study",
    [recall_line(m, z) for m, z in get("a/language-screen")["results"].items()],
    "a/language-screen",
    "This measured response and word probabilities with a 4-bit language model. Only precomputed signals are used by the shipped reader.",
    "order",
    True,
)
for i, (group, methods) in enumerate(get("a/pair-study")["results"].items()):
    for j, (part, d) in enumerate(invert(methods).items()):
        add(
            "2l" + str(i + 1) + chr(97 + j),
            "Pair reasoning · " + group + " · " + part,
            recall,
            "Two-target turns",
            [recall_line(m, z, n=z["n"]) for m, z in d.items()],
            "a/pair-study",
            "Check whether modeling the relationship between target words adds to independent scores. One clue can legitimately connect different meanings.",
            "order",
            True,
        )
for i, (source, x) in enumerate(get("a/other-guesses")["sources"].items()):
    add(
        "2m" + str(i + 1),
        "Recorded guesses · " + source,
        "Guess overlap",
        "Observed guesses · " + str(x["turns"]) + " turns",
        [
            line(m, z["overlap"], agree=z["first"], target=z.get("recall"))
            for m, z in x["models"].items()
            if z.get("overlap") is not None
        ],
        "a/other-guesses",
        "This descriptive measure compares guesses with recorded behavior. The realized guess count is unavailable during play. It measures a different outcome from intended targets.",
        "order",
        True,
    )
for i, (m, sections) in enumerate(get("a/byte-check")["results"].items()):
    for j, key in enumerate(["all", "cached", "missing"]):
        x = sections[key]
        add(
            "2n" + str(i + 1) + chr(97 + j),
            L(m) + " bytes · " + key,
            recall,
            str(x["turns"]) + " Cultural Codes turns",
            [recall_line(k, z) for k, z in x["models"].items()],
            "a/byte-check",
            "Simulated quantized lookup, with coverage separated. Public-board scoring.",
            "order",
            True,
        )
for i, (stage, x) in enumerate(get("a/graph-pack")["results"].items()):
    add(
        "2o" + str(i + 1),
        "Packed Gemini reader · " + stage,
        recall,
        str(x["turns"]) + " turns · earlier pack",
        [recall_line(k, z) for k, z in x["models"].items()],
        "a/graph-pack",
        "Measured on the older split. The same opening may recur with a different remaining board. Distinguish this pack from the 7,703-turn cross-fitted comparison.",
        "order",
        True,
    )
for i, (stage, x) in enumerate(get("a/compact-node")["results"].items()):
    add(
        "2p" + str(i + 1),
        "Quantized stopping policy · " + stage,
        "Goal cards / turn",
        "Public turns · runtime test",
        [line(k, z["goals"], risk=z["black"], neutralTurn=z["neutral"]) for k, z in x.items()],
        "a/compact-node",
        "Weights adjust the score used to pass. The most aggressive option increased neutral picks in confirmation.",
        "risk",
    )
for i, src in enumerate(["a/decisions", "a/portable-decisions"]):
    for j, stage in enumerate(["crossed", "binary"]):
        if i == 0 and j == 0:
            continue
        x = get(src)[stage]
        add(
            "2q" + str(i + 1) + chr(97 + j),
            ["Combined", "With SWOW"][i] + " · " + stage + " stopping",
            "Goal cards / turn",
            str(x["turns"]) + " public turns",
            [
                line(k, z["means"]["goals"], risk=z["means"]["black"], neutralTurn=z["means"]["neutral"])
                for k, z in x["methods"].items()
            ],
            src,
            "Binary uses the actual packed table. Crossed uses cross-fitting. The stopping rules trade attempted cards for risk.",
            "risk",
        )
rows = []
for name, z in get("a/mobile-signals")["serving"].items():
    rows.append(recall_line(name, z["table"], cover=z["hits"] / z["turns"]))
add(
    "2r",
    "Fallback on missing words",
    recall,
    "7,703 human clues · coverage simulation",
    rows,
    "a/mobile-signals",
    "Mobile denotes the combined recipe here. Each fallback applies only to the 606 missing cues. The live English fallback runs through the configured provider.",
    "order",
    True,
)
for i, stage in enumerate(["single", "repeat", "alternate"]):
    add(
        "2s" + str(i + 1),
        "Prompt sensitivity · " + stage,
        recall,
        "Same public inputs · GPT replays",
        [
            line(
                L(m),
                z[stage]["recall"],
                n=z[stage]["turns"],
                repeat=z[stage]["agreement"],
                ordered=z[stage]["ordered"],
                baseline=z[stage]["initial"],
            )
            for m, z in get("e/english-stability").items()
        ],
        "e/english-stability",
        "Small consistency check comparing single-clue calls, repeated prompts or a revised ordering to the original result.",
        "order",
        True,
    )
get("t/paired")
get("t/network")
get("a/fixed-speed")
live = get("t/runtime")["results"]
for m in ("control", "wide", "revised"):
    assert live[m]["hash"] == get("q/timing")["results"][m]["choices"]
net = get("t/network")


def costs(count, field):
    keys = [
        "manifest.json",
        "associations-v1.json",
        "clues-0-3000.json",
        "clues-3000-10000.json",
        "clues-10000-30000.json",
        "owners-30k-v1.bin",
    ]
    return sum(x[field] for x in net if x["file"] in keys[:count]) / 1e6


for key, who in [("5t1", "same"), ("5t2", "outside")]:
    rows = []
    for m, x in get("q/games")["means"][who].items():
        if m not in ("control", "wide", "revised"):
            continue
        rows.append(
            line(
                il(m),
                x["correct"],
                turns=x["turns"],
                multi=x["multi"],
                vet=x["vet"],
                net=costs(4 if m == "control" else 6, "bytes"),
                **itaux(m),
            )
        )
    add(
        key,
        "Italian download · " + L(who),
        rate,
        "256 simulated games per method · actual gzip payloads",
        rows,
        "q/games t/network t/runtime q/freeze",
        "Includes the manifest and all clue files for that setting. The two 30k profiles share one download. The separate E5 model is excluded. The score is from the study.",
        "net",
    )
for key, desc in [("same", "Known bot"), ("outside", "Outside mean")]:
    table = get("q/table-timing")["results"]
    for m, t in live.items():
        if m == "small":
            continue
        assert t["hash"] == table[m]["choices"]
    add(
        "6b" + ("1" if key == "same" else "2"),
        "Offline tables · " + desc,
        rate,
        "32 matched openings for timing · Italian",
        [
            line(
                il(m) + suffix,
                get("q/games")["means"][key][m]["correct"],
                **time(data[m]),
                family=il(m),
                run="Lookup" if data is table else "Local",
            )
            for m in ["control", "wide", "revised"]
            for data, suffix in [(live, " · app"), (table, " · table")]
        ],
        "q/games q/table-timing t/runtime",
        "Same choice, count and ordered target hashes on all 32 timed boards in each pair. The table path reuses the full-game simulation result as the quality reference. It excludes loading and application dot products and is experimental.",
        "ms",
    )


# Controls that explain why the defaults differ by teammate.
early = get("a/openings")
for i, who in enumerate(early["bge-small"]["original"]["listeners"]):
    rows = []
    for arm in ["bge-small", "gemma2"]:
        for rule, profile in early[arm].items():
            hit, enemy, neutral, vet, exact = profile["listeners"][who]["means"]
            rows.append(
                line(
                    L(arm) + " · " + rule,
                    hit,
                    vet=vet,
                    wrong=enemy,
                    neutral=neutral,
                    exact=exact,
                    n=early["sides"],
                )
            )
    listener = "Voyage 4" if who.startswith("voyage") else L(who)
    add(
        "1q" + str(i + 1),
        "Original shortlist review · " + listener,
        point,
        "128 English boards · both teams",
        rows,
        "a/openings",
        "Each bot proposed up to six same-size legal clues. The second model either reweighted the original score or used its target margin alone. The guesser stopped on the first error. Opening improvements did not reliably survive full games.",
        "vet",
    )

strict = get("a/strict-families")
add(
    "2t",
    "Related clues kept together",
    recall,
    "7,703 turns · Cultural Codes",
    [recall_line(L(m), z) for m, z in strict["models"].items()],
    "a/strict-families",
    "Group connected spelling and word-family relationships in each fold, and exclude the test opening group during fitting. The same turns appeared in earlier tests. Coverage of the relations map is incomplete.",
    "order",
    True,
)
challenges = get("a/challenge")
for i, label in enumerate(["All", *sorted({z["category"] for z in challenges})]):
    sub = [z for z in challenges if label == "All" or z["category"] == label]
    rows = []
    for arm in ["bge-small", "gemma2"]:
        hits = [len(set(z[arm]) & set(z["targets"])) for z in sub]
        rows.append(line(L(arm), hits.count(2) / len(hits), target=sum(hits) / (2 * len(hits)), n=len(hits)))
    add(
        "2u" + str(i + 1),
        "Authored traps · " + label,
        "Exact pairs",
        str(len(sub)) + " synthetic English cases",
        rows,
        "a/challenge",
        "Each challenge deliberately includes plausible alternatives. Only the aggregate match counts appear here. This small, hard set does not estimate normal accuracy.",
        "order",
        True,
    )

for i, (kind, label) in enumerate([("target", "Target score"), ("warning", "Warning score")]):
    for j, key in enumerate(["all", "first"]):
        d = get("e/meaning-human")["vs"]
        vals = [d[kind0][kind][key] for kind0 in ["e5", "prior"]]
        assert vals[0]["metrics"]["top10"]["candidate"] == vals[1]["metrics"]["top10"]["candidate"]
        rows = []
        for name, which, col in [
            ("E5", 0, "baseline"),
            ("Split scores", 1, "baseline"),
            ("Meaning filter", 1, "candidate"),
        ]:
            z = vals[which]
            rows.append(line(name, z["metrics"]["top10"][col], n=z["eligible"]))
        add(
            "4d" + str(i + 1) + chr(97 + j),
            label + " · " + key + " responses",
            "Top 10 recall",
            str(z["cues"]) + " Italian free-association prompts · 10k overlap",
            rows,
            "e/meaning-human",
            "Supplemental comparison on recorded associations to assess how the clue giver scores intended words and hazards. This is a ranking diagnostic, separate from a guessing game.",
            "order",
            True,
        )

for i, (kind, score) in enumerate(get("p/external")["scores"].items()):
    add(
        "4e" + str(i + 1),
        ("GhigliottinAI puzzles" if kind == "puzzle" else "Authored clues") + " · Padova correction",
        recall,
        str(score["cues"]) + " cues · " + str(score["boards"]) + " Italian boards",
        [
            line(name, score["recall"][m], exact=score["exact"][m], first=score["first"][m])
            for name, m in [("E5 + links", "control"), ("With Padova", "adjusted")]
        ],
        "p/external",
        "The optional Italian association signal reached only "
        + str(score["setsWithEvidence"])
        + " of "
        + str(score["targetSets"])
        + " sets of targets. Multiple distractor sets share the same cue.",
        "order",
        True,
    )

for i, (who, measures) in enumerate(get("q/fallback")["panels"].items()):
    trial = get("q/fallback")
    rows = [
        line(
            name, measures["exact"][m], vet=measures["vet"][m], cover=trial[m + "Offers"] / trial["assigned"]
        )
        for m, name in [
            ("wide", "Previous 30k"),
            ("revised", "Revised 30k"),
            ("fallback", "Revised, then previous"),
        ]
    ]
    add(
        "3m" + str(i + 1),
        "Fallback on fixed pairs · " + L(who),
        "Exact pair recovery",
        "1,024 separate Italian assignments",
        rows,
        "q/fallback",
        "Keep the earlier offer only when the revision has none. Missing offers score zero. Both coverage and mistakes can increase. In ordinary play the bot can choose another pair.",
        "cover",
        True,
    )

for j, sample in enumerate(["openings", "blind"]):
    groups = get("q/exposure")[sample]
    for i, key in enumerate(["natural", "pair", "extra"]):
        rows = []
        for m, conditions in groups.items():
            if key not in conditions:
                continue
            z = conditions[key]
            if not z["offers"]:
                continue
            rows.append(
                line(
                    il(m),
                    z["distinctExtra"],
                    extra=z["fromExtra"] / z["offers"],
                    cover=z["offers"] / z["assigned"],
                    last=z["distinctByWordId"][-1],
                    n=z["assigned"],
                )
            )
        add(
            "3n" + str(j + 1) + chr(97 + i),
            "Use of new words · " + key + " · " + sample,
            "Different new clues",
            str(rows[0]["n"]) + " Italian openings · proposal counts",
            rows,
            "q/exposure",
            "Counts unique clues from the extra 20k. The horizontal share uses actual offers. The last 5k counts distinct words from positions 25,001 to 30,000. Variety alone does not establish quality.",
            "extra",
        )


def duel_score(name, z):
    return line(
        name,
        z["win95"][0],
        lo=z["win95"][1],
        hi=z["win95"][2],
        turns=z["turns"],
        vet=(z["winsByVet"] + z["lossesByVet"]) / z["games"],
        n=z["games"],
    )


matches = {**get("p/duels")["challengers"], **get("p/additional-duels")["challengers"]}
for i, who in enumerate(matches["all"]):
    rows = [duel_score(il(m), group[who]) for m, group in matches.items()]
    add(
        "5v" + str(i + 1),
        "First extension · " + ("Outside mean" if who == "transfer" else L(who)),
        "Wins against 10k",
        "256 Italian boards · both colors",
        rows,
        "p/duels p/additional-duels",
        "Each challenger faces the meaning-filtered 10k. The switch variant uses Four on the first turn of each side. The first combined arm was selected in advance. The other comparisons are exploratory. Each Vet rate includes both teams.",
        "vet",
        True,
    )


def title_match(s):
    return " vs ".join(il(m) for m in s.split(" vs "))


add(
    "5w",
    "First extension · repeat duels",
    "First strategy wins",
    "512 Italian boards · both colors per reader",
    [
        duel_score(title_match(m) + " · " + ("Outside mean" if who == "transfer" else L(who)), score)
        for m, v in get("p/replication")["matches"].items()
        for who, score in v.items()
    ],
    "p/replication",
    "The reader is shared within each matchup. Average rows repeat the three outside readers. With the built-in bot the previous 30k beat 10k in 891 of 1,024 games. All of these wins came from completing the cards. This study predates revised 30k.",
    "order",
    True,
)

speed = get("a/practice-speed")
rows = []
for k, arm in [("current", "BGE"), ("greedy", "Greedy"), ("planner", "Planner")]:
    key = "demo-" + k + ("WithPrep" if k != "current" else "")
    for label, metric, work in [("app", key, "Local"), ("fixed", "fixed-" + k, "Lookup")]:
        s = speed["results"][metric]
        z = next(
            r
            for p in plots
            if p["key"] == "5f"
            for r in p["rows"]
            if r["family"] == arm and r["vocab"] == 30000
        )
        rows.append(line(arm + " · " + label, z["y"], family=arm, run=work, **time(s)))
add(
    "6d",
    "English 30k · precompute the board scores",
    rate,
    "120 timed openings · 512 games for quality",
    rows,
    "a/practice-speed a/vocabulary-games",
    "App includes preparing all 25 rows. Fixed uses scores for all Core cards already in memory. All 128 choices including warmup matched. Both markers for a method share the same 30k full-game quality measurement from 5f. Greedy and Planner are experimental.",
    "ms",
)
gs = get("a/guesser-speed")
add(
    "6e",
    "English · first guess or pass",
    "Decision time (ms)",
    "512 English queries · 4,096 calls per arm",
    [
        line(n, z["medianUs"] / 1000, p95=z["p95Us"] / 1000, n=z["calls"])
        for m, n in [("gemini", "Gemini baseline"), ("portable", "Portable table")]
        for z in [gs["stats"][m]]
    ],
    "a/guesser-speed",
    "Unrelated two-card clues on 25 random cards. The first pick or pass is timed in memory. These timings exclude setup, transport and parsing. This test measures speed only.",
    "order",
)

fixed = get("p/fixed-timing")["scores"]
indexed = get("p/index-timing")["scores"]
for m in indexed:
    assert indexed[m]["choices"] == fixed[m]["choices"]
add(
    "6f",
    "Italian · first extension timings",
    "Opening time (ms)",
    "32 Italian boards · two passes per arm",
    [
        line(il(m) + label, z["median"], p95=z["p95"], run=work)
        for stage, label, work in [(fixed, " · table", "Lookup"), (indexed, " · index", "Local")]
        for m, z in stage.items()
    ],
    "p/fixed-timing p/index-timing",
    "Earlier 2 × 2 × 2 study with varying vocabulary, Four and Padova. The index and table picks agreed on both shared arms. See 6b1 for timing the shipped code on new boards.",
    "run",
)


# A request-time cost frontier from disjoint subsets of the same 160 turns.
# This is a retrospective recombination, not a prospective evaluation.
groups_by_count = [get("e/english-human-scores")["slices"]["cc" + str(k)] for k in (1, 2, 3)]


def routing_row(model, mask):
    total = 0
    calls = 0
    count = 0
    sizes = []
    for i, group in enumerate(groups_by_count, 1):
        active = bool(mask & (1 << (i - 1)))
        model_used = model if active else "combined"
        # Restore the integer counts before combining the rounded slice means.
        reached = group["models"][model_used]["scores"]["recall"] * group["turns"] * i
        assert abs(reached - round(reached)) < 0.0002
        total += round(reached) / i
        if active:
            calls += group["turns"]
            sizes.append(str(i))
        count += group["turns"]
    value = total / count
    if mask in [0, 7]:
        assert (
            abs(value - human["slices"]["cc"]["models"][model if mask else "combined"]["scores"]["recall"])
            < 0.000001
        )
    name = (
        "Combined + SWOW"
        if mask == 0
        else L(model) + (" · always" if mask == 7 else " · " + ", ".join(sizes) + " only")
    )
    return line(
        name, value, share=calls / count, run="Generate" if calls else "Lookup", n=count, family=L(model)
    )


add(
    "2v",
    "Using GPT only for selected clue sizes",
    recall,
    "160 Cultural Codes clues · retrospective combinations",
    [routing_row("combined", 0)] + [routing_row(m, mask) for m in gpts for mask in range(1, 8)],
    "e/english-human-scores",
    "Use Combined + SWOW except for the target counts in each label. There were 64 singles, 64 doubles and 32 triples. A GPT share of 20% uses one model decision on each triple. This is a proxy for calls if live play used one request per clue. The analysis uses intended count as the announced count. The best rule was found after seeing the results, so its score is optimistic.",
    "share",
    True,
    "Astra · 3 only",
)
for trial, short in [
    ("connector", "Connector pairs"),
    ("strategyHumanClues", "Strategy · human clues"),
    ("strategyGptClues", "Strategy · GPT clues"),
]:
    rows = []
    for m, z in bekko["models"].items():
        s = z["centered"][trial]
        e = z["encoder"]
        rows.append(
            line(
                m,
                s["targetRecallAtCount"],
                exact=s["exactTargetSetAccuracy"],
                n=s["scoredTargetTurns"],
                dim=e["dimensions"],
                ms=e["latencyMs"]["1"][0],
                p95=e["latencyMs"]["1"][1],
                mb=sum(e["bytes"]) / 1e6,
            )
        )
    add(
        "2w" + str(["connector", "strategyHumanClues", "strategyGptClues"].index(trial) + 1),
        "Bekko · " + short,
        recall,
        str(rows[0]["n"]) + " English tasks · early retrieval screen",
        rows,
        "a/bekko-results",
        "Earlier word encoder test. Time measures one term. File size includes tokenizer and model. This screen predates the full-board correction. The old Cultural Codes scores are excluded. Compare only within this panel.",
        "ms",
        True,
    )
panel = get("e/italian-development")["panel"]
for i, (who, profiles) in enumerate(panel["results"].items()):
    add(
        "3o" + str(i + 1),
        "First Italian panel · " + ("three GPT readers" if who == "mean" else L(who)),
        point,
        str(panel["boards"]) + " openings · development",
        [
            line(
                L(m),
                z["correct"],
                wrong=z["wrong"],
                neutral=z["neutral"],
                vet=z["vet"],
                first=z["first"],
                target=z["targetRecall"],
                multi=z["multi"],
            )
            for m, stats in profiles.items()
            for z in [stats["scores"]]
        ],
        "e/italian-development",
        "Early model screen of two association recipes against plain E5. These boards helped select a candidate. The later split and meaning tests are separate.",
        "vet",
    )
for j, (source, s) in enumerate(get("e/italian-development")["externalChecks"].items()):
    add(
        "4f" + str(j + 1),
        "Word similarity · " + source.removesuffix(".txt"),
        "Spearman correlation",
        str(s["n"]) + " Italian pairs",
        [line(L(m), r) for m, r in s["spearman"].items()],
        "e/italian-development",
        "Rank correlation on the available word pairs. This measures association with reference scores, separately from correct picks or gameplay.",
    )
for i, key in enumerate(["natural", "pair", "extra"]):
    measured = get("q/development")["measured"]
    add(
        "3p" + str(i + 1),
        "New score candidates · " + key,
        point if not i else "Exact pair recovery",
        "160 Italian openings · development",
        [
            line(
                il(m),
                z["correct" if not i else "exact"],
                first=z["first"],
                vet=z["vet"],
                number=z["number"],
                extra=z["extra"],
                cover=z["coverage"],
            )
            for m, a in measured.items()
            for z in [a["openings"][key]]
        ],
        "q/development",
        "The pace formula became the revised 30k. The natural arm chooses targets and count. Pair requires two. Extra also requires a word from beyond 10k. Compare with 3a on separate boards.",
        "extra",
        i > 0,
    )
for i, stage in enumerate(["blind", "outside"]):
    for j, key in enumerate(["natural", "pair"]):
        for k, (comparison, groups) in enumerate(get("p/depth-diagnostics")[stage][key].items()):
            a, b = comparison.split(" to ")
            sub = groups["additional"]
            add(
                "3q" + str(i + 1) + str(j + 1) + chr(97 + k),
                il(a) + " to " + il(b) + " · " + key + " · " + stage,
                point,
                str(sub["boards"]) + " openings using a new word",
                [
                    line(
                        il(name),
                        sub["correct"][arm],
                        first=sub["first"][arm],
                        number=sub["number"][arm],
                        vet=sub["vet"][arm],
                    )
                    for name, arm in [(a, "control"), (b, "candidate")]
                ],
                "p/depth-diagnostics",
                "Earlier extension before rescoring. Score only the boards on which the larger vocabulary selected a new word. Selection depends on the method. The blind panel uses Astra and Sol. The outside panel uses three embedding models.",
                "order",
            )
for i, who in enumerate(["same", "bge3"]):
    add(
        "5x" + str(i + 1),
        "Extra split-score games · " + L(who),
        rate,
        "300 Italian games per variant · early screen",
        [
            line(
                L(m),
                z["correct"],
                wrongTurn=z["wrong"],
                neutralTurn=z["neutral"],
                vet=z["vet"] / z["games"],
                multi=z["multi"],
                n=z["games"],
                turns=z["turns"] / z["games"],
            )
            for m, x in get("e/owner-development")["additional"].items()
            for z in [x[who]]
        ],
        "e/owner-development",
        "A supplementary comparison of safety filters during selection. The separate confirmation samples include more readers.",
        "vet",
    )


# Paired contrasts come directly from the original analyses. Reversing the
# order of a pair also swaps and negates its interval endpoints.
contrasts = []


def paired_view(panel, section, label, sample, contrast, flip=False):
    if isinstance(contrast, list):
        estimate, lo, hi = contrast
        level = 95
    else:
        level = 100 * contrast.get("confidence", 0.95)
        estimate = contrast.get("estimate", contrast.get("delta"))
        bounds = contrast.get("interval95", contrast.get("interval"))
        if bounds:
            lo, hi = bounds
        else:
            lo = contrast.get("lower", contrast.get("low"))
            hi = contrast.get("upper", contrast.get("high"))
    if flip:
        estimate, lo, hi = -estimate, -hi, -lo
    assert lo <= estimate <= hi
    assert panel in {p["key"] for p in plots}
    contrasts.append(
        {
            "panel": panel,
            "section": section,
            "label": label,
            "sample": sample,
            "delta": estimate,
            "lo": lo,
            "hi": hi,
            "level": level,
        }
    )


accuracy = "Target recall · percentage points"
cc = human["slices"]["cc"]["models"]["combined"]["vs"]
paired_view("2a1", accuracy, "Packed vs BGE with bridges", "EN · 160 human clues", cc["bge-guarded"])
paired_view("2a1", accuracy, "Packed vs Sol", "EN · 160 human clues", cc["sol"])
paired_view("2a1", accuracy, "Packed vs Astra", "EN · 160 human clues", cc["astra"])
paired_view(
    "2a5",
    accuracy,
    "Astra vs packed · triples",
    "EN · first 80 Strategy clues",
    human["slices"]["strategy"]["models"]["astra"]["vs"]["combined"],
)
paired_view(
    "2b5",
    accuracy,
    "Astra vs packed · repeat",
    "EN · 56 new Strategy clues",
    get("e/english-followup")["groups"]["fresh"]["models"]["astra"]["vs"]["combined"],
)
paired_view(
    "4a1",
    accuracy,
    "E5 with links vs E5",
    "IT · 128 authored clues",
    get("e/italian-confirmation")["typed"]["groups"]["all"]["metrics"]["recall"],
)

association = "English associations · percentage points"
for name, link in [
    ("Packed vs Gemini 2", "mobileNorms vs gemini"),
    ("Add SWOW to Combined", "mobileNorms vs mobile"),
    ("Add SWOW to Local", "localNorms vs local"),
]:
    paired_view(
        "2d1",
        association,
        name,
        "7,703 turns · clue families",
        get("a/extra-associations")["results"]["openings"]["paired"][link]["recall"]["family"],
    )

openers = "Friendly cards per opening"
for m in ["sol", "astra", "terra"]:
    paired_view(
        "1a1",
        openers,
        "Four vs " + L(m),
        "EN · 64 boards · packed proxy",
        owners["matched"][m]["combinedProxy"]["four"]["difference"]["correct"],
        True,
    )
paired_view(
    "3b1",
    openers,
    "Meaning filter vs E5",
    "IT · 96 boards · Astra and Sol",
    get("e/meaning-confirmation")["results"]["mean"]["semrich"]["vs"]["e5"]["correct"],
)
repeat_pairs = get("q/repeat")["paired"]["pooled"]
for name, m in [("10k", "control"), ("previous 30k", "wide")]:
    paired_view(
        "3a1a",
        openers,
        "Revised vs " + name,
        "IT · 240 boards · Astra and Sol",
        repeat_pairs["natural"]["revised-" + m]["correct"],
    )

pair_pct = "Italian exact pairs · percentage points"
paired_view(
    "3a2a",
    pair_pct,
    "Revised vs previous · extra 20k",
    "240 boards · bot selects targets",
    repeat_pairs["extra"]["revised-wide"]["exact"],
)
assigned = get("q/matched")["panels"]["pooled"]["assigned"]
paired_view(
    "3d1", pair_pct, "Revised vs previous · fixed", "223 pairs · Astra and Sol", assigned["revised-wide"]
)
paired_view(
    "3d1", pair_pct, "Allow fallback vs previous", "223 pairs · Astra and Sol", assigned["fallback-wide"]
)
paired_view(
    "3m5",
    pair_pct,
    "Allow fallback vs previous",
    "1,024 pairs · other embeddings",
    get("q/fallback")["panels"]["outside"]["exact"]["fallback-wide"],
)

play = "Correct cards per turn"
paired_view(
    "1c1b",
    play,
    "Four vs BGE · matched",
    "EN · 512 boards · Cohere",
    sensitivity["panel"]["cohere-v4"]["matched"]["comparison"]["effects"]["correctCardsPerTurn"],
)
for key, name in [
    ("standalone-four", "Packed alone"),
    ("hybrid-four", "Packed shortlist"),
    ("union-four", "Union shortlist"),
]:
    paired_view(
        "1d1",
        play,
        name + " vs Four",
        "EN · 256 boards · Cohere",
        screen["games"]["cohere-v4"]["comparisons"][key]["deltas"]["correctCardsPerTurn"],
    )
for count, ref, name in [
    ("30000", "vsCurrent", "Planner vs BGE · 30k"),
    ("100000", "vs30k", "Planner · 100k vs 30k"),
]:
    paired_view(
        "5f",
        play,
        name,
        "EN · 512 boards · BGE",
        get("a/vocabulary-games")["measured"][count][ref]["plan-wide"]["effects"]["correctCardsPerTurn"],
    )
lo, mid, hi = get("t/paired")["estimates"]["cards"]
paired_view("5e1", play, "Previous 30k vs 10k", "IT · 100 boards · built-in", [mid, lo, hi])


# Pairwise stability, normalization and checked cost data.
def markdown_source(key, stem):
    path = roots["a"] / (stem + ".md")
    raw = subprocess.check_output(["git", "show", release + ":" + str(path)])
    sources[key] = [str(path), hashlib.sha256(raw).hexdigest()[:16]]
    return raw.decode()


scr = markdown_source("note/scoring", "scoring")
assert "459.6" in scr and "186.2" in scr
get("a/server-guesser")
cloud_reader = {m["label"]: m["candidate"] for m in get("a/cloud-guesser")["metrics"]}
assert abs(cloud_reader["Correct cards per turn"] - 0.938356) < 0.00001
gemini_reader = line(
    "Gemini 2 direct",
    cloud_reader["Correct cards per turn"],
    vet=cloud_reader["Veterinarian losses per game"],
    wrong=cloud_reader["Opponent cards per game"],
    neutral=cloud_reader["Vegetables per game"],
    turns=cloud_reader["Turns per game"],
    n=20,
)
md = markdown_source("note/ledger", "ledger")
assert md.count("$0.0515") == 2
notes = markdown_source("note/method", "strategy-followup")
assert "192 MB" in notes and "48.02 MB" in notes
for x in ["1.712", "1.727", "0.866"]:
    assert x in scr
add(
    "5u",
    "Early reader check · BGE gives the clue",
    rate,
    "20 smoke boards · 30k English bank",
    [
        line(m, v, vet=b / 20, wrong=w / 20, neutral=k / 20, turns=t, n=20)
        for m, v, w, k, b, t in [
            ("BGE + bridges", 1.712, 0, 1, 0, 9.20),
            ("BGE direct", 1.727, 0, 0, 0, 9.15),
            ("Gemma 2 direct", 0.866, 15, 26, 1, 16.45),
        ]
    ]
    + [gemini_reader],
    "a/server-guesser a/cloud-guesser",
    "The first three historical results were rounded in scoring.md. The shared BGE task measures bot agreement, so it cannot rank readers of human clues.",
    "vet",
)
plots[-1]["origin"] += " note/scoring"
fixed = get("a/fixed-speed")["results"]
add(
    "6c",
    "English · precomputing scores",
    "Warm opening (ms)",
    "120 timed openings · lower is better",
    [
        line(name, fixed[m]["medianMs"], p95=fixed[m]["p95Ms"], mb=size)
        for m, name, size in [
            ("live", "BGE live", 0),
            ("fixed", "BGE table", 48),
            ("four", "Four float", 192),
            ("byte", "Four byte", 48.02),
        ]
    ],
    "a/fixed-speed",
    "X is the extra uncompressed score table, excluding the existing index. All required data were ready. The 48 MB BGE case includes no cost for building it at each turn. The byte table is experimental.",
    "mb",
)
plots[-1]["origin"] += " note/method"
cases = get("t/cases") + get("t/paired")["boards"]
# The cards come exclusively from synthetic seeds and constructed diagnostics.
for c in cases:
    if "words" in c:
        c["words"] = [x.upper() for x in c["words"]]
    if c["n"] == "pioggia":
        for s in ["old", "after"]:
            c[s] = [x.upper() for x in c[s]]
    words = [w[0] for w in c["cards"]] if c.get("cards") else c["words"]
    assert len(words) == len(set(words)) == 25
    if isinstance(c["old"], dict):
        friendly = {w for w, role in c["cards"] if role == "friendly"}
        for name in ["old", "after", "ten", "wide"]:
            if name in c:
                a = c[name]
                assert len(a["targets"]) == a["n"] and set(a["targets"]) <= friendly
for p in plots:
    for r in p["rows"]:
        assert 0 <= r["y"] and (not p["pct"] or r["y"] <= 1)
        for f in (
            "exact",
            "vet",
            "risk",
            "target",
            "multi",
            "cover",
            "early",
            "first",
            "repeat",
            "ordered",
            "extra",
            "invalid",
            "share",
            "agree",
            "multiRecall",
            "solved",
            "baseline",
        ):
            if f in r:
                assert 0 <= r[f] <= 1, (p["key"], f, r[f])
        if "lo" in r or "hi" in r:
            assert r["lo"] <= r["y"] <= r["hi"], (p["key"], r["name"])
        if "ms" in r and "p95" in r:
            assert 0 < r["ms"] <= r["p95"], (p["key"], r["name"])
    assert p["axis"] == "order" or any(p["axis"] in x for x in p["rows"])
    assert all(f in sources for f in p["origin"].split())
assert len(cases) == 9
assert sum(x["bytes"] for x in net) == 12439779
assert abs(get("t/paired")["estimates"]["cards"][1] - 0.383041) < 1e-6
assert len({c["section"] for c in contrasts}) == 5 and len(contrasts) == 26
for c in cases:
    if c["n"] == "apple":
        assert c["old"] == ["ORANGE", "BERRY"] and c["after"]["picks"] == ["PIE", "ORANGE"]
    if c["n"] == "pioggia":
        assert c["old"][0] == "SPIAGGIA" and c["after"][0] == "OMBRELLO"
    if c["n"] == 50501:
        assert c["wide"]["clue"] == "PAGLIACCIO" and c["after"]["clue"] == "MERCANTILE"
    if c["n"] == 21005:
        assert c["old"]["clue"] == "HAYDN" and c["after"]["clue"] == "SIGNING"


# Pin the small set of measurements discussed in the overview.
def result(key, name):
    return next(r for r in next(p for p in plots if p["key"] == key)["rows"] if r["name"] == name)


for key, name, expected in [
    ("1a1", "Four", 2.234375),
    ("1a1", "BGE", 1.578125),
    ("1c1b", "Four", 1.151137),
    ("1d1", "Combined + SWOW alone", 1.0538),
    ("2a1", "Combined + SWOW", 0.665625),
    ("2v", "Astra · 3 only", 0.68645833),
    ("2d1", "Combined + SWOW", 0.751415),
    ("2a5", "Astra", 0.8375),
    ("2b5", "Astra", 0.809524),
    ("3a1a", "Revised 30k", 1.566667),
    ("3a2a", "Revised 30k", 0.56875),
    ("3d1", "Revised 30k", 0.412556),
    ("4a1", "E5 + links", 0.510905),
    ("5f", "Planner 30k", 2.142857),
    ("5e1", "Previous 30k", 1.802071),
    ("5e1", "Meaning filter 10k", 1.41903),
]:
    assert abs(result(key, name)["y"] - expected) < 0.0001, (key, name)
if __name__ == "__main__":
    import csv
    import sys

    dest = Path(sys.argv[1]) if len(sys.argv) > 1 else docs / "session-review"
    dest.mkdir(parents=True, exist_ok=True)
    data = {
        "plots": plots,
        "contrasts": contrasts,
        "cases": cases,
        "sources": sources,
        "paired": {k: x for k, x in get("t/paired").items() if k != "boards"},
        "timers": timer,
        "network": net,
        "live": live,
        "fixed": fixed,
        "lab": lab,
        "release": release,
    }
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False).replace("</", "<\\/")
    html = (here / "layout.html").read_text().replace("/*STYLES*/", (here / "style.css").read_text())
    html = html.replace("/*LOGIC*/", (here / "report.js").read_text()).replace("/*SCORES*/", raw)
    assert "/*SCORES*/" not in html and "/*LOGIC*/" not in html
    (dest / "index.html").write_text(html)
    keys = sorted({k for p in plots for r in p["rows"] for k in r} - {"name", "y"})
    with (dest / "results.csv").open("w", newline="") as f:
        write = csv.writer(f, lineterminator="\n").writerow
        write(
            ["panel", "test", "sample", "method", "score", "metric", "fraction_0_to_1"]
            + keys
            + ["source_keys"]
        )
        for p in plots:
            for r in p["rows"]:
                row = (
                    [p["key"], p["title"], p["base"], r["name"], r["y"], p["metric"], int(p["pct"])]
                    + [r.get(k, "") for k in keys]
                    + [p["origin"]]
                )
                assert all(not isinstance(t, str) or not t.startswith(("=", "+", "-", "@")) for t in row)
                write(row)
    with (dest / "gains.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(contrasts[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(contrasts)
    with (dest / "sources.csv").open("w", newline="") as f:
        write = csv.writer(f, lineterminator="\n").writerow
        write(["source_key", "path", "sha256_prefix", "revision"])
        for key, (path, checksum) in sorted(sources.items()):
            prefix = key.split("/")[0]
            ref = lab if prefix in {"p", "q"} else "session-review" if prefix == "t" else release
            write([key, path, checksum, ref])
    print(
        f"{len(plots)} panels · {sum(len(p['rows']) for p in plots)} plotted rows · {len(sources)} aggregate and synthetic inputs"
    )
