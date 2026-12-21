"""Development-only ranking. Freeze one bank before any new test boards."""

import argparse

from jobs import ARMS, CHECKS, VERSUS, rows, run, schedule, specs, verify_inputs
from jury import MODELS, replay
from pack import discount_only
from quality_common import CACHE, DOC, HERE, PLAN, PREVIOUS, READERS, digest, load, save
from statistics_it import GAME, KINDS, OPEN, games, opening, point

CONFIG = load(DOC / "method.json")["selection"]
CANDIDATES = CONFIG["candidates"]
DEV = READERS[:2]
CONTROLS = ["control", "wide", "uniform", "ratings", "gloss"]
assert CONFIG["controls"] == CONTROLS and DEV == ["itbert", "use"]


def arm(tag):
    return tag if tag in ["control", "wide"] else tag.capitalize()


def pool():
    model = specs()
    for tag in [*CONTROLS[2:], *CANDIDATES]:
        model[arm(tag)] = specs(tag)["revised"]
    return model


def grade_open(data, readers):
    return {k: point(opening(data, readers, k), OPEN) for k in KINDS}


def grade_games(name, readers):
    return point(games([rows("dev", "developmentGames", name, p) for p in readers]), GAME)


def components(measured):
    return 0.50 * measured["extra"]["exact"] + 0.12 * measured["natural"]["correct"] + 0.10 * measured["pair"]["exact"]


def develop(tag, pace):
    name = arm(tag)
    measured = grade_open(rows("dev", "developmentOpenings", name), DEV)
    game = grade_games(name, DEV)
    same = grade_games(name, ["same"])
    adjusted = 0.04 * (game["correct"] + same["correct"]) - 0.25 * (
        game["opponent"] + game["neutral"] + 4 * game["vetPerTurn"]
    )
    eligible = [
        measured["extra"]["coverage"] >= 0.95,
        measured["natural"]["extra"] >= 0.15,
        same["correct"] >= pace - 0.04,
    ]
    return {
        "name": name,
        "openings": measured,
        "outside": game,
        "bot": same,
        "checks": eligible,
        "eligible": sum(eligible),
        "gameTerm": adjusted,
        "proxyTerm": components(measured),
        "score": components(measured) + adjusted,
    }


def order(candidates, data, key="score"):
    return sorted(candidates, key=lambda k: (-data[k]["eligible"], -data[k][key], k))


def screen():
    verify_inputs("dev")
    pace = grade_games("control", ["same"])["correct"]
    data = {name: develop(name, pace) for name in CONTROLS + CANDIDATES}
    ranking = order(CANDIDATES, data)
    names = [arm(name) for name in ranking[:3]]
    result = {
        "method": digest(DOC / "method.json"),
        "measured": data,
        "ranking": ranking,
        "finalists": ranking[:3],
        "screen": names,
        "policies": {k: pool()[k] for k in names},
    }
    save(CACHE / "shortlist.json", result)
    for k in CONTROLS + ranking:
        item = data[k]
        m = item["openings"]
        print(
            k,
            item["eligible"],
            *(
                round(v, 4)
                for v in [
                    item["score"],
                    m["extra"]["exact"],
                    m["natural"]["correct"],
                    m["natural"]["extra"],
                    item["outside"]["correct"],
                    item["bot"]["correct"],
                ]
            ),
        )
    return result


def freeze():
    result = screen()
    pilot, calls = replay("dev")
    data = result["measured"]
    for tag in result["finalists"]:
        item = data[tag]
        item["pilot"] = grade_open(pilot[arm(tag)], MODELS)
        item["combined"] = 0.5 * (item["proxyTerm"] + components(item["pilot"])) + item["gameTerm"]
        print("Pilot", tag, item["pilot"]["extra"]["exact"], item["pilot"]["natural"]["correct"], item["combined"])
    final = order(result["finalists"], data, "combined")
    tag = final[0]
    result.update(pilotEvidence=calls, finalOrder=final)
    save(DOC / "development.json", result)
    discount_only(tag)
    variants = specs(tag)
    assert set(variants) == set(ARMS)
    files = [
        "quality_common.py",
        "uniform.py",
        "lexicon.py",
        "lexical_cli.py",
        "encode.mjs",
        "evidence.py",
        "scoring.py",
        "pack.py",
        "sparse.mjs",
        "prepare.mjs",
        "binding.mjs",
        "tables.mjs",
        "simulate.mjs",
        "run.mjs",
        "jobs.py",
        "jury.py",
        "statistics_it.py",
        "selection.py",
        "validation.py",
        "summarize.py",
        "parity.mjs",
        "counterbalance.py",
        "timing.mjs",
        "splits.mjs",
        "verify.py",
    ]
    inputs = {k: digest(HERE / k) for k in files}
    needed = sorted({v["bank"] for v in variants.values()} - {"original"})
    tables = {
        key + "/" + file: digest(CACHE / "tables" / key / file)
        for key in needed
        for file in ("owner.u16", "spec.json", "ready.json", "support.f32", "warning.f32")
    }
    for k in needed:
        ready = load(CACHE / "tables" / k / "ready.json")
        assert ready["generator"] == inputs["sparse.mjs"]
        assert all(tables[k + "/" + t + ".f32"] == ready[t] for t in ["support", "warning"])
        assert tables[k + "/owner.u16"] == ready["owner"]
    splits = load(CACHE / "splits.json")
    assert splits["unique"] == sum(b - a + 1 for a, b in PLAN["boards"].values()) and splits["overlaps"] == 0
    save(
        DOC / "freeze.json",
        {
            "rules": digest(DOC / "protocol.json"),
            "method": digest(DOC / "method.json"),
            "splits": splits,
            "prior": digest(PREVIOUS / "selection.json"),
            "development": digest(DOC / "development.json"),
            "scripts": inputs,
            "tables": tables,
            "bank": tag,
            "policies": variants,
            "duels": VERSUS,
            "replication": CHECKS,
            "negativeControl": "Unmodified Four never consumes the clue tables.",
            "heldOut": "M3 withheld from all selection outcomes. Astra and Sol used on disjoint development boards.",
        },
    )
    print("Selected", tag, digest(DOC / "freeze.json"))


def execute(mode, workers):
    dev = pool()
    names = [arm(k) for k in CONTROLS + CANDIDATES]
    if mode == "screen":
        for task in ("open", "games"):
            run("dev", dev, schedule("dev", dev, task, names), workers)
        shortlist = screen()
        run("dev", dev, schedule("dev", dev, "blind", shortlist["screen"]), workers)
    elif mode == "inspect":
        screen()
    elif mode == "freeze":
        freeze()


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("step", choices=["screen", "inspect", "freeze"])
    p.add_argument("--workers", type=int, default=2)
    a = p.parse_args()
    execute(a.step, a.workers)
