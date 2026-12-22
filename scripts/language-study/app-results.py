"""Normal-passing controls. Use the same board seeds with both vocabulary sizes."""
import json
import subprocess
import numpy as np
from meaning_study import ROOT, OUT, LOAD, SAVE, RESULT, PRIOR, LOCK, sha

PREVIOUS = "868d2ef46498193d4c933bf21590bcaa0edb26ff"
TEN_K = "2bf27f3606de3a5f3b7b694be0d8ac422bb8518a"
TABLES = {"e5":None,PRIOR:LOAD(OUT/"owner-selection.json"),LOAD(LOCK)["name"]:LOAD(LOCK)}
PARTNERS = {"same":"policy","minilm-l6":"minilm-transfer"}
FIELDS = ("completedGames","stalledGames","clueCount","correctCardsPerTurn","meanTurnsPerGame",
          "multiClueRate","wrongTeamHits","neutralHits","assassinHits","passesPerGame",
          "fallbackClues","forcedProgressGuesses")


def report(arm, depth, partner):
    if depth==3000:
        data = (ROOT/f"app-3k/{arm}/{partner}.json").read_bytes()
    elif arm=="e5":
        data = (ROOT/f"base-{partner}.json").read_bytes()
    else:
        path = f"scripts/generated/italian-play-{PARTNERS[partner]}-benchmark.json"
        # The current benchmark tracks 30k. Pin both historical 10k controls.
        revision = PREVIOUS if arm==PRIOR else TEN_K
        data = subprocess.check_output(["git","show",revision+":"+path])
    raw = json.loads(data)
    m = raw["methodology"]
    assert m["language"]=="it" and m["wordSet"]=="extended"
    assert m["boardCount"]==100 and m["boardOffset"]==0 and m["candidateCount"]==depth
    assert m["operativeModelId"]==partner and raw["configuration"]["operative"]["aggression"]=="dynamic"
    artifacts = raw["configuration"]["spymaster"]["modelIndex"]
    links = [f for f in artifacts["auxiliaryAssets"] if f["file"]=="associations-v1.json"]
    table = TABLES[arm]
    assert (not links if not table else len(links)==1 and links[0]["sha256"]==table["sha256"])
    assert artifacts["manifestSha256"]==sha((ROOT/f"app-3k/{arm}/manifest.json").read_bytes())
    summary = raw["policies"]["hybrid"]
    out = {k:summary[k] for k in FIELDS}
    out.update(fun=summary["fun"]["score"],fingerprint=raw["configurationFingerprint"],source=sha(data))
    games = summary.get("gameResults")
    if partner=="same":
        assert [r["board"] for r in games]==list(range(1,101))
        assert round(sum(r["correctGuesses"] for r in games)/sum(r["turns"] for r in games),6)==out["correctCardsPerTurn"]
    return out,games


def difference(a,b):
    assert [r["seed"] for r in a]==[r["seed"] for r in b]
    draws = RESULT["draws"](len(a))
    def col(k):
        return [np.array([r[k] for r in rows]) for rows in (a,b)]
    return {k:RESULT["contrast"](*col(k),draws,col("turns") if k=="correctGuesses" else None)
            for k in ("correctGuesses","turns","neutralHits","wrongTeamHits","assassinHits")}


def main():
    active = LOAD(OUT/"meaning-confirmation.json")
    assert active["accepted"] and active["selection"]==sha(LOCK.read_bytes())
    latest = active["candidate"]
    data, games = {}, {}
    for arm in TABLES:
        data[arm] = {}
        for depth in (3000,10000):
            data[arm][str(depth)] = {}
            for partner in PARTNERS:
                result, rows = report(arm,depth,partner)
                data[arm][str(depth)][partner] = result
                if partner=="same":
                    games[arm,depth] = rows
                print(arm,depth,partner,*[result[k] for k in ("correctCardsPerTurn","meanTurnsPerGame",
                      "multiClueRate","wrongTeamHits","neutralHits","assassinHits","fallbackClues")])
    paired = {str(d):{ref:difference(games[ref,d],games[latest,d]) for ref in ("e5",PRIOR)}
              for d in (3000,10000)}
    sizes = {k:difference(games[k,3000],games[k,10000]) for k in TABLES}
    SAVE(OUT/"app-comparison.json",dict(candidate=latest,prior=PREVIOUS,
         method="Dynamic passing, hybrid clue policy on the same 100 standard boards. MiniLM-L6 is an "
         "English stress test. Compact reports do not retain its per-board outcomes. Bootstrap intervals "
         "are for self-play. Correct picks are per turn and all other differences are per game.",
         results=data,selfPlayChanges=paired,selfPlaySize=sizes))


if __name__=="__main__":
    main()
