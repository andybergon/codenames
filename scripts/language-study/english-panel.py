"""Blinded public inputs, fixed order per board, one response per unique prompt."""
import json
import random

from english import DIR, MODELS, SEED, BATCH, write_json, projection

def prepare():
    rows = json.loads((DIR / "offers.json").read_text())
    assert len(rows) == 64
    seen, keys, cases = {}, [], []
    labels = ["four", "bge", *MODELS]
    order = []
    for row in rows:
        names = labels.copy()
        random.Random(SEED + row["board"]).shuffle(names)
        order.append(names)
    for position in range(len(labels)):
        for row, rotation in zip(rows, order):
            name = rotation[position]
            item = row["options"][name]
            if item["error"]:
                continue
            key = row["board"], item["clue"], item["number"]
            if key not in seen:
                words = sorted(c["word"].lower() for c in row["cards"])
                random.Random(SEED + 99 + row["board"]).shuffle(words)
                case = projection(dict(clue=item["clue"], number=item["number"], remaining=words), "guess")
                seen[key] = len(cases)
                cases.append(case)
            keys.append([row["board"], name, seen[key]])
    for start in range(0, len(cases), BATCH):
        batch = cases[start:start+BATCH]
        assert len({tuple(t["remaining"]) for t in batch}) == len(batch)
    print(len(keys), "legal options,", len(cases), "unique public questions")
    write_json(DIR / "panel.json", cases)
    write_json(DIR / "panel-keys.json", keys)

if __name__ == "__main__":
    prepare()
