"""Fresh inference on deliberately ambiguous, synthetic two-target cases."""
import json
from pathlib import Path
import numpy as np
from gemma import embed
from vectors import CACHE, load, norm

data = json.loads((CACHE/"challenge.json").read_text())
cases = data["cases"]
assert len(cases) == len(set(t["clue"] for t in cases)) == 36
terms = data["terms"]
for name,x in [("bge-small",np.array(data["vectors"])), ("gemma2",embed(terms))]:
    centered = norm(x - load(name)[:30000].mean(axis=0))
    vectors = dict(zip(terms,centered))
    for t in cases:
        cards = sorted(t["targets"]+t["others"])
        assert len(set(cards+[t["clue"]])) == 5
        t[name] = sorted(cards,key=lambda w: -float(vectors[w] @ vectors[t["clue"]]))[:2]
    print(name,sum(set(t["targets"]) == set(t[name]) for t in cases))
Path("docs/evaluations/association-study/challenge.json").write_text(json.dumps(cases,indent=2)+"\n")
