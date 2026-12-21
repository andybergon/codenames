"""Record the four primary comparisons in the existing evidence ledger."""
import argparse
from pathlib import Path
from types import SimpleNamespace
import record as history
from record import metric
from batch import CACHE, DOC, PLAN, load
from geometry import sha


LABELS = {
    "four": ("it-four","Italian Four at 10k"),
    "wide": ("it-wide","Italian meaning filter extended to 30k"),
    "human": ("it-padova","Italian meaning filter with Padova evidence at 10k"),
    "all": ("it-combined","Italian Four with Padova evidence at 30k"),
}


def reports(skill):
    history.args = SimpleNamespace(skill=skill)
    history.OUT,history.CACHE = DOC,CACHE
    read = history.read
    frozen = read("selection")
    openings,blind,games = (read(k) for k in ("openings","blind","games"))
    duels = read("duels")["challengers"] | read("additional-duels")["challengers"]
    fixed = read("fixed-timing")["scores"]
    digest = sha((DOC/"selection.json").read_bytes())
    for item in (openings,blind,games,read("duels"),read("additional-duels"),read("fixed-timing"),read("index-timing")):
        assert item["selection"]==digest
    calls = sum(m["calls"] for m in blind["requests"]["execution"].values())
    assert blind["requests"]["meteredUsd"]==0 and calls<=2*PLAN["blind"]["maxCallsPerSelector"]
    for arm,(key,label) in LABELS.items():
        rows=[]
        contrast="control to "+arm
        def add(series,family,name,field,definition,n,unit="fraction",direction="higher"):
            vals = series["scores"]
            ci = series["paired95"][contrast][field]
            rows.append(metric(family,name,definition,vals["control"][field],vals[arm][field],
                               unit,direction,ci=ci[1:],n=n))
        adjusted = openings["natural"]["paired95"][contrast]["primary9875"]
        add(openings["natural"],"task_quality","Outside opening score","correct",
            f"Mean friendly cards before a mistake with three external guessers. The table shows an ordinary 95% "
            f"interval. The primary 98.75% paired interval for the change is [{adjusted[1]:+.4f}, {adjusted[2]:+.4f}].",
            openings["boards"],"cards/opening")
        add(blind["natural"],"task_quality","Astra and Sol opening score","correct",
            "Two blinded model readers on the same board. Count correct cards until the first miss.",blind["boards"],"cards/opening")
        for panel,name in [(openings,"Outside"),(blind,"Astra and Sol")]:
            assert panel["commonPairs"]==panel["boards"]
            add(panel["pair"],"task_quality",name+" exact pair","exact",
                "Both intended cards in the first two guesses with the number fixed at two.",panel["boards"])
            add(panel["pair"],"task_quality",name+" two friendly cards","completeTwo",
                "Any two friendly cards in two picks on exactly the same boards.",panel["boards"])
            add(panel["natural"],"task_quality",name+" conditional second pick","second",
                "Second pick correct given the first one was correct and the chosen number was two. Eligibility varies.",panel["boards"])
        for group,name in [("transfer","Outside"),("same","Deployed")]:
            data = games[group]
            for field,title,unit,direction in [
                ("correct","friendly cards","cards/turn","higher"),("turns","game length","turns/game","neutral"),
                ("multi","multi-card clues","fraction of turns","neutral"),("wrong","opponent picks","cards/turn","lower"),
                ("neutral","neutral picks","cards/turn","lower"),("vet","Vet endings","fraction of games","lower"),
                ("second","conditional second pick","fraction","higher"),("early","early passes","fraction of turns","neutral")]:
                add(data,"gameplay",name+" "+title,field,
                    "Both teams used the strategy shown. Outside bots play through the clue until an error. "
                    "The deployed bot retains normal passing. Keep these conditions separate.",256,unit,direction)
            match = duels[arm][group]
            rate,lo,hi=match["win95"]
            rows.append(metric("gameplay",name+" duel win share",
                f"Each team played both colors. The candidate won {match['wins']} of {match['games']} games. "
                "These are opposing win shares in the same matches. The interval is for their difference, "
                "equal to twice the candidate share minus one. Only the combined comparison was selected before the first duels.",
                1-rate,rate,"fraction","higher",[round(2*lo-1,6),round(2*hi-1,6)],256))
        rows.append(metric("reliability","Invalid opening clues","Engine checks legality and target identities before each offer.",
            1-openings["natural"]["scores"]["control"]["coverage"],1-openings["natural"]["scores"][arm]["coverage"],
            "fraction","lower",n=512))
        for field,title in [("median","Median search"),("p95","95th percentile search"),("agreement","Repeat agreement")]:
            stability = field=="agreement"
            rows.append(metric("generation_stability" if stability else "latency",title,
                "Precomputed tables in a warm Node process on an Apple M5 Pro. Two passes in opposite order. "
                "Excludes model startup and table loading.",fixed["control"][field],fixed[arm][field],
                "fraction" if stability else "ms","higher" if stability else "lower",n=32))
        if arm=="wide":
            idx = read("index-timing")["scores"]
            rows.append(metric("latency","Warm search with dot products",
                "Desktop Node with board vectors and shards already loaded. No mobile measurement.",
                idx["control"]["median"],idx["wide"]["median"],"ms","lower",n=32))
        if arm=="human":
            for k,source in [("puzzle","La Ghigliottina"),("authored","Authored checks")]:
                ext = read("external")["scores"][k]
                r = ext["recall"]
                rows.append(metric("task_quality",source+" guesser recall","Separate guesser-only check on typed clues. "
                    "Resample solution cues together. These are unrelated to the generated opening scores.",
                    r["control"],r["adjusted"],"fraction","higher",r["delta95"][1:],ext["cues"]))
        context = dict(language="Italian",phase="Opening and complete game",boardPool="Italian extended, 800 cards",
            family="Shared eight-arm Italian comparison",selection=digest,configuration=frozen["policies"],
            evaluation=PLAN["endpoints"],sampling=PLAN["boards"],readers=PLAN["design"]["readers"],
            controlSide="Same guesser and board, colors swapped",newPlayers=0,
            transport="Node for the game, isolated CLI for the two blinded readers",
            blind=PLAN["blind"],batches=blind["requests"]["execution"],subscriptionRequests=calls,
            sharedWorkload="The same calls are reused in all four reports. Count them only once.",
            hardware=read("fixed-timing")["cpu"],runtime=read("fixed-timing")["node"])
        delta = rows[1]["delta"]
        description=(f"Correct cards per opening changed by {adjusted[0]:+.3f} with the outside embeddings "
                     f"and {delta:+.3f} with Astra and Sol. "
                     f"The candidate won {duels[arm]['same']['win95'][0]:.1%} of side-swapped games with the deployed guesser.")
        decision={
            "four":"Keep experimental. The external opening gain came with a drop in exact-pair recovery and slower games with the existing bot.",
            "wide":"Consider for bot pairs only. Before a release measure mobile cost and review the extra vocabulary. Outside guessers hit the Vet more often.",
            "human":"Keep private. The puzzle recall increase did not establish better clue generation or more exact pairs.",
            "all":"Keep experimental. The outside gain is partner-dependent. The deployed bot passes early. The study has no human gameplay trial."
        }[arm]
        contract=("Change the clue generator only. Score the three outside guessers on 512 paired openings, the two model "
                  "readers on 128 other boards, and games on 256 more boards per reader. Compare both colors on 256 separate boards. "
                  "The combined strategy is a joint test. A separate puzzle test changes only the guesser.")
        history.record(key,"Italian meaning filter at 10k",label,description,decision,contract,context,rows,
            ["selection","development","openings","blind","games","duels","additional-duels","index-timing","fixed-timing",
             "external","depth-diagnostics","extension-plan","extension-selection","extension","replication-plan",
             "replication","audit"])


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--skill",type=Path,default=Path.home()/".agents/skills/llm-benchmark")
    reports(p.parse_args().skill)
