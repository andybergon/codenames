"""Recompute paired board intervals for the exact release and its former default."""

import json
import random
import subprocess
from pathlib import Path

src = "scripts/generated/italian-play-policy-benchmark.json"
prev = "2bf27f3606de3a5f3b7b694be0d8ac422bb8518a"
old = json.loads(subprocess.check_output(["git", "show", prev + ":" + src]))["policies"]["hybrid"]
release = "86fb433b34d57ec177ddecd0d61c4b5f7484bbdd"
new = json.loads(subprocess.check_output(["git", "show", release + ":" + src]))["policies"]["hybrid"]
assert len(old["gameResults"]) == len(new["gameResults"]) == 100
pairs = list(zip(old["gameResults"], new["gameResults"]))
assert len(pairs) == 100 and all(
    a["seed"] == b["seed"] and not (a["stalled"] or b["stalled"]) for a, b in pairs
)


def fields(pair):
    return [
        v
        for a in pair
        for v in (a["correctGuesses"], a["turns"], sum(n for k, n in a["clues"].items() if int(k) > 1))
    ]


rows = [fields(pair) for pair in pairs]


def delta(sample):
    x, n, u, y, m, v = map(sum, zip(*sample))
    return y / m - x / n, (m - n) / len(sample), v / m - u / n


def desc(lo, x, hi):
    return [round(v, 6) for v in [lo, x, hi]]


rnd = random.Random(301222)
draws = list(zip(*(delta(rnd.choices(rows, k=len(rows))) for i in range(10000))))
names = ["cards", "turns", "multi"]
out = {"n": len(pairs), "seed": 301222, "iterations": 10000, "estimates": {}}
for name, values, estimate in zip(names, draws, delta(rows)):
    a = sorted(values)
    out["estimates"][name] = desc(a[249], estimate, a[9749])
out["finish"] = [
    sum((b["turns"] > a["turns"]) - (b["turns"] < a["turns"]) == k for a, b in pairs) for k in [-1, 0, 1]
]
print(out)


def parse(z, num):
    t = z["calibrationTurns"][0]
    assert t["turn"] == 1 and z["board"] == num
    return [[w["word"].upper(), w["team"]] for w in t["words"]], {
        "clue": t["clue"].upper(),
        "n": t["number"],
        "targets": [w["word"].upper() for w in t["words"] if w["layoutId"] in t["intendedLayoutIds"]],
        "turns": z["turns"],
    }


cases = []
for num in (63, 84):
    a, b = pairs[num - 1]

    cards, before = parse(a, num)
    again, after = parse(b, num)
    assert cards == again and len(cards) == 25
    cases.append({"n": num, "language": "it", "cards": cards, "old": before, "after": after})
out["boards"] = cases
Path(__file__).with_name("paired.json").write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n")
