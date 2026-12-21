"""Use a familiar Four clue for each team's first turn(s), then return to semrich."""
from batch import READERS, execute, factorial
from pace import CANDIDATES
from calibrate import score

POLICIES = factorial(dict(four=True,**CANDIDATES["familiar"]), "native", .16)
SWITCH = {f"switch{n}_{d//1000}":dict(POLICIES["four" if d==10000 else "fourWide"],switchAfter=n)
          for n in (1,2) for d in (10000,30000)}
MODELS = {**POLICIES,**SWITCH}


if __name__=="__main__":
    # Repeat all eight final configurations on the development sample before
    # sealing their identities. The switching arms share their opening clues.
    execute("switch", MODELS, [("developmentOpenings",key,key,"open") for key in MODELS] +
            [("developmentGames",key,key,partner) for partner in READERS[:2]+["same"] for key in MODELS], 3)
    score(MODELS,"switch")
