"""Explore the cost of defaulting to singles on later boards. No test readers."""
import argparse
from batch import execute, READERS
from calibrate import score

CANDIDATES = {
    # All settings preserve the veto and the equal-score vocabulary prefix.
    "advance": dict(scale=1.08, policy=dict(pairBonus=.68)),
    "press": dict(scale=1.15, policy=dict(pairBonus=1)),
    "familiar": dict(scale=1.13, policy=dict(pairBonus=.70, familiar=.40)),
    "recognize": dict(scale=1.13, check=.45, policy=dict(pairBonus=.82, familiar=.40)),
    "meaning": dict(scale=1.10, meaning=.38, check=.55, policy=dict(pairBonus=.82, familiar=.40)),
    "ground": dict(scale=1.08, meaning=.52, check=.55, policy=dict(pairBonus=1.1, familiar=.50, support=True)),
}
MODELS = {key + suffix: dict(four=True, depth=size, **config)
          for key,config in CANDIDATES.items() for size,suffix in [(10000,""), (30000,"30")]}


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("part",choices=["open","games","report"])
    p.add_argument("--workers",type=int,default=2)
    a = p.parse_args()
    if a.part == "report":
        score(MODELS,"pace")
    else:
        tasks = ["open"] if a.part=="open" else READERS[:2]+["same"]
        interval = "developmentOpenings" if a.part=="open" else "developmentGames"
        execute("pace",MODELS,[(interval,k,k,t) for t in tasks for k in MODELS],a.workers)
