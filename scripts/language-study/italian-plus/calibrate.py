"""Check whether Four's initial safety gain survives a less conservative number choice."""
import argparse
from batch import execute, load, CACHE, READERS
from metrics import result, ratios, measure_open, measure_games

CANDIDATES = {
    # Two depth-matched direct policies and two using the operative's signal.
    "raw": dict(scale=1.09, policy=dict(pairBonus=.35, support=True)),
    "flow": dict(scale=1.08, policy=dict(pairBonus=.35)),
    "checked": dict(scale=1.09, check=.55, policy=dict(pairBonus=.39)),
    "strong": dict(scale=1.10, check=.50, policy=dict(pairBonus=.40, support=True)),
    # Attenuate edges with little semantic support. Do not waive the Vet veto.
    "clear": dict(meaning=.35, scale=1.06, policy=dict(pairBonus=.39, support=True)),
    "focus": dict(meaning=.45, scale=1.03, check=.55, policy=dict(pairBonus=.45,support=True)),
    "joint": dict(meaning=.40, scale=1.12, check=.50, policy=dict(pairBonus=.40)),
}
MODELS = {key + suffix: dict(four=True, depth=size, **config)
          for key,config in CANDIDATES.items() for size,suffix in [(10000,""), (30000,"30")]}


def score(table, stage):
    for k in table:
        d = ratios(measure_open(result(stage,"developmentOpenings",k)["rows"],READERS[:2]))
        vals = [d[x] for x in ("correct","multi","first","second","wrong","neutral","vet","tail")]
        for partners in [READERS[:2], ["same"]]:
            try:
                g = ratios(measure_games(stage,"developmentGames",k,partners))
                vals += [g[x] for x in ("correct","turns","vet","wrong","neutral","multi")]
            except FileNotFoundError:
                break
        print(f"{k:<13}"," ".join(f"{n:.3f}" for n in vals))


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("part",choices=["open","games","report"])
    p.add_argument("--workers",type=int,default=2)
    a = p.parse_args()
    if a.part == "report":
        print("Opening correct multi first second wrong neutral Vet tail | games correct turns Vet wrong neutral multi (transfer, same)")
        score(["control","wide","human","four","all","guarded","supports","pairs","fast"],"dev")
        score(MODELS,"cal")
    else:
        tasks = ["open"] if a.part=="open" else READERS[:2]+["same"]
        interval = "developmentOpenings" if a.part=="open" else "developmentGames"
        execute("cal",MODELS,[(interval,k,k,t) for t in tasks for k in MODELS],a.workers)
