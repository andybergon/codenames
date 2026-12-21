"""Summarize paired Italian confirmation games without exporting individual boards."""
import json
from pathlib import Path
import runpy

import numpy as np
from italian_evidence import ROOT, sha

OUT = Path("docs/evaluations/language-study")
CHECK = runpy.run_path(str(Path(__file__).with_name("italian-check.py")))
SEED, DRAW_COUNT = 20261221, 10000
COUNTS = ("turns", "correct", "wrong", "neutral", "vet", "multi", "forced")


def read(path):
    return json.loads(path.read_bytes())


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n")


def draws(n):
    # Weights resample whole boards or clue groups, not individual decisions.
    samples = np.random.default_rng(SEED).integers(n, size=(DRAW_COUNT, n))
    return np.array([np.bincount(r, minlength=n) for r in samples], dtype=float)


def summarize(x):
    return round(float(x), 6)


def bounds(x):
    return [summarize(t) for t in np.quantile(x, [.025, .975])]


def contrast(base, test, weights, divisor=None):
    if divisor is None:
        divisor = np.ones_like(base), np.ones_like(test)
    a, b = divisor
    value = lambda x, y: np.sum(x) / np.sum(y)
    sample = lambda x, y: (weights @ x) / (weights @ y)
    old, new = value(base, a), value(test, b)
    return dict(baseline=summarize(old), candidate=summarize(new),
                delta=summarize(new-old), interval95=bounds(sample(test,b) - sample(base,a)))


def load(arm):
    manifest = ROOT / f"confirmation-{arm}.json"
    records = read(manifest)
    games = {}
    tasks = list(CHECK["jobs"](arm))
    for job, entry in zip(tasks, records, strict=True):
        assert tuple(entry["job"]) == job
        source = CHECK["file"](job)
        assert sha(source.read_bytes()) == entry["sha256"]
        rows = read(source)
        blue, red, partner, first, n, k = job
        assert [x["board"] for x in rows] == list(range(first, first+n))
        for row in rows:
            assert row["turns"] > 0 and row["vet"] == int(row["reason"] == "assassin")
            assert row["reason"] in ("agents", "assassin") and row["winner"] in ("blue", "red")
        label = f"{partner}-{k}" if blue == red else "duel-" + ("blue" if blue == arm else "red")
        games.setdefault(label, []).extend(rows)
    return games, sha(manifest.read_bytes())


def paired_games(base, test):
    ids = [row["board"] for row in base]
    assert ids == [row["board"] for row in test] and len(set(ids)) == len(ids)
    n = len(ids)
    weights = draws(n)
    def columns(rows):
        return {key: np.array([r[key] for r in rows]) for key in COUNTS}
    a, b = columns(base), columns(test)
    stats = {key: contrast(a[key], b[key], weights, (a["turns"],b["turns"])
                           if key in ("correct","multi","wrong","neutral") else None) for key in COUNTS}
    totals = lambda x: {key: int(col.sum()) for key,col in x.items()}
    return dict(first=ids[0], boards=n, metrics=stats, baseline=totals(a), candidate=totals(b))


def duel(blue, red):
    assert [r["board"] for r in blue] == [r["board"] for r in red]
    assert len({r["board"] for r in blue}) == len(blue)
    flags = np.array([[r["winner"] == color for color,r in zip(("blue","red"),rows)]
                      for rows in zip(blue,red,strict=True)])
    vet = np.array([[r["vet"] for r in rows] for rows in zip(blue,red)], dtype=bool)
    wins = flags.mean(1)
    return dict(boards=len(blue), games=int(flags.size), wins=int(flags.sum()),
                winRate=summarize(wins.mean()), interval95=bounds(draws(len(blue)) @ wins / len(blue)),
                winsAsBlue=int(flags[:,0].sum()), winsAsRed=int(flags[:,1].sum()),
                wonOnVet=int((flags & vet).sum()), lostOnVet=int((~flags & vet).sum()),
                wonOnCards=int((flags & ~vet).sum()), lostOnCards=int((~flags & ~vet).sum()))


def typed(arm):
    data = read(ROOT / "typed-final.json")
    assert data["input"] == sha(Path(__file__).with_name("italian-cues.tsv").read_bytes())
    original = ROOT / "typed.json"
    if original.is_file():
        for r, old in zip(data["results"],read(original)["results"],strict=True):
            assert {**r, "results": {"e5": r["results"]["e5"]}} == old
    groups = {}
    for key in ("all", "bank", "extra", "outside", "hard", "ordinary"):
        rows = [r for r in data["results"] if key in ("all", r["scope"], "hard" if r["hard"] else "ordinary")]
        ids = sorted({r["clue"] for r in rows})
        n = len(ids)
        assert n and len(rows) == n * (4 if key in ("hard","ordinary") else 8)
        weights = draws(n)
        def means(name, metric):
            return np.array([np.mean([r["results"][name][metric] for r in rows if r["clue"]==clue])
                             for clue in ids])
        groups[key] = dict(clues=n, boards=len(rows), metrics={metric: contrast(
            means("e5", metric), means(arm,metric),weights) for metric in ("recall","exact","first")})
    assert groups["all"]["clues"] == 128 and groups["outside"]["metrics"]["recall"]["delta"] == 0
    return dict(sha256=data["input"], groups=groups)


def main():
    selection = read(OUT / "selection.json")
    arm = selection["name"]
    assert sha((ROOT / f"{arm}.json").read_bytes()) == selection["sha256"]
    baseline, dig_a = load("e5")
    challenger, dig_b = load(arm)
    head = duel(challenger.pop("duel-blue"), challenger.pop("duel-red"))
    assert baseline.keys() == challenger.keys()
    games = {k:paired_games(rows,challenger[k]) for k,rows in baseline.items()}
    cues = typed(arm)
    primary = games["bge3-10000"]["metrics"]
    gates = dict(primary=primary["correct"]["interval95"][0]>0, vet=primary["vet"]["delta"]<0,
                 self=games["same-10000"]["metrics"]["correct"]["delta"]>=-.02,
                 typed=cues["groups"]["all"]["metrics"]["recall"]["delta"]>=0)
    out = dict(candidate=arm, manifestHashes=[dig_a,dig_b], seed=SEED, draws=DRAW_COUNT,
               rates="per turn for correct, wrong, neutral and multi. Per game for turns, Vet and forced.",
               paired=games, duel=head, typed=cues, gates=gates, accepted=all(gates.values()))
    save(OUT / "italian-confirmation.json", out)
    for k,item in games.items():
        print(k, item["metrics"]["correct"], "Vet",item["baseline"]["vet"],item["candidate"]["vet"])
    print("Duel",head)
    for k,v in cues["groups"].items():
        print("Typed",k,v["metrics"]["recall"])
    print("Acceptance",gates)


if __name__ == "__main__":
    main()
