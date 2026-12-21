"""Build the aggregate comparison records from the frozen source reports."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys

OUT = Path("docs/evaluations/language-study")
CACHE = Path(".cache/treats-language")
DAY = "2026-12-21"


def read(name):
    return json.loads((OUT/(name+".json")).read_text())


def sha(file):
    return hashlib.sha256(Path(file).read_bytes()).hexdigest()


def metric(family,label,definition,a=None,b=None,unit=None,direction="higher",ci=None,n=None):
    observed = a is not None and b is not None
    d = dict(family=family,label=label,definition=definition,benefitDirection=direction,
             requiredFromLevel=2 if observed else 4,measuredAtLevel=2 if observed else None,
             status="measured" if observed else "unavailable",baseline=a,candidate=b,
             delta=round(b-a,6) if observed else None,unit=unit)
    if ci is not None:
        d["interval95"]=ci
    if n is not None:
        d["sampleSize"]=n
    return d


def record(key,base,candidate,summary,decision,contract,context,metrics,files):
    data=json.loads((args.skill/"assets/run-record-template.json").read_text())
    title = candidate+" versus "+base
    data["run"]=dict(id=DAY+"-treats-"+key,title=title,measuredAt=DAY,evidenceLevel=2,status="complete",
                     summary=summary,recommendation=decision)
    data["comparison"].update(factor="Play decision engine",allowedDifferences=["model"],
                              baselineLabel=base,candidateLabel=candidate)
    sources=[OUT/"protocol.json",*(OUT/(name+".json") for name in files)]
    artifacts=[dict(kind="aggregate or protocol",path=str(p),sha256=sha(p)) for p in sources]
    context.update(tokenLimits=None, retryCount=0, automaticFallback=False, appBase=read("protocol")["base"])
    test=dict(domain="Treats",outcomeContract=contract,fixtures={p.name:sha(p) for p in sources},
              scoring=dict(method="10,000 paired resamples by board, or by clue for repeated typed tests",
                           agreement="Invalid model decisions score zero", combineSources=False),
              requiredContextDimensions=list(context),context=context)
    data["configuration"]=dict(baseline=dict(model=dict(id=base)),candidate=dict(model=dict(id=candidate)),test=test)
    data["budget"]["actualCostUsd"]=0
    plans=data["levelPlans"]
    for i,plan in enumerate(plans):
        plan["actionability"]="complete" if i<2 else "actionable" if i==2 else "planning-only"
        if i<2:
            plan.update(estimateKind="exact",stageTotalUsd=0,cumulativeWorstCaseUsd=0,
                        workloadCosts=[dict(label="Local computation and included subscription usage",estimatedCostUsd=0)],
                        providerCallCount=0)
        else:
            plan.update(estimateKind="unavailable",providerCallCount=None,runPlan=(
                "A new sample with different partners, stability and latency checks. No paid stage planned."
                if i==2 else "A blinded comparison with new human players before a human quality claim."))
    plans[1].update(runPlan=contract,providerCallCount=context.get("subscriptionRequests",0))
    data["metrics"]=[*metrics,metric("cost","New metered API spend",
        "No metered calls. Previous embedding costs are excluded. Subscription calls consume allowance.",
        0,0,"USD","lower"),metric("human_alignment","New player trials",
        "No new players evaluated generated clues or played the compared versions.")]
    data["artifacts"]=artifacts
    data["recommendations"]=[]
    out=CACHE/(key+"-record.json")
    out.write_text(json.dumps(data,indent=2,ensure_ascii=False,allow_nan=False)+"\n")
    prefix=OUT/(key+"-report")
    subprocess.run([sys.executable,str(args.skill/"scripts/benchmark_report.py"),"finalize","--input",str(out),
                    "--record-out",str(prefix)+".json","--ledger","docs/evaluations/association-study/ledger.md",
                    "--report-base",str(prefix),"--format","both"],check=True)
    html=prefix.with_suffix(".html")
    html.write_text("\n".join(line.rstrip() for line in html.read_text().splitlines())+"\n")


def english(model):
    run=read("execution")
    human,owners=read("english-human-scores"),read("english-owners-scores")
    name=run["models"][model]
    stats=run["stages"][model]
    refs=owners["matched"][model]
    items=[]
    for group,label in [("cc","Cultural Codes"),("strategy","Strategy and Structure"),("cc3","Cultural Codes triples")]:
        section=human["slices"][group]
        models=section["models"]
        value=lambda key:models[key]["scores"]["recall"]
        items.append(metric("task_quality",label,"Mean fraction of declared targets found per clue versus Combined + SWOW.",
            value("combined"),value(model),"fraction",ci=models[model]["vs"]["combined"][1:],n=section["turns"]))
    fresh=read("english-triples")
    extra=fresh["models"][model]
    items.append(metric("task_quality","Additional Strategy triples","Separate clue families and boards. Astra was the prespecified model.",
                        fresh["packed"],extra["recall"],"fraction",ci=extra["difference"][1:],n=fresh["n"]))
    for label,listener in [("Other GPT listeners","peers"),("Embedded Qwen","qwen"),("Local BGE","local"),
                           ("Combined with fallback proxy","combinedProxy"),("Qwen language model","qwenLM")]:
        s=refs[listener]["four"]
        items.append(metric("gameplay",label,"Correct friendly cards before a miss on the opening clue versus Four.",
                     s["control"]["correct"],s["scores"]["correct"],"cards",ci=s["difference"]["correct"][1:],n=64))
    timing=run["timing"]["warmP50P95Ms"]
    items.extend([metric("reliability","Invalid opening clues","Illegal clue or bad list of intended targets out of 64.",
                         0,sum(owners["invalid"][model].values()),"calls","lower",n=64),
                  metric("latency","Opening decision","Warm Four in Node versus wall time for one subscription CLI invocation.",
                         timing["four"][0],round(1000*stats["owner"]["callSecondsP50P95"][0],2),"ms","lower",n=64),
                  metric("generation_stability","Paired stability","The repeat check covers the GPT guessers only. "
                         "See english-stability.json for 32 fresh repeats and 32 reversals.")])
    cc,triples=items[0],items[1]
    result=(f"Target recall changed by {cc['delta']*100:+.1f} points on Cultural Codes and "
            f"{triples['delta']*100:+.1f} on the first Strategy triples. Listener choice affects the opening result.")
    decision="Keep Four and Combined + SWOW. The results do not justify a general replacement."
    contract=("Guess on 272 human clues with a separate extra triple sample. Supply one legal clue on each of "
              "64 openings. Exclude self-votes and compare identical listeners.")
    context=dict(roles=["guesser","clue giver"],language="en",transport=run["version"],effort="low",timeoutSeconds=100,
                 guessBatch=8,ownerBatch=1,peerModels=refs["peers"]["four"]["panel"],cases=human["inputs"],
                 offers=owners["offers"],pack=human["pack"],ownerVocabulary=30000,packFallback="Excluded on human clues. "
                 "Local EmbeddingGemma 2 proxy on 12 of 279 generated-clue questions.",
                 subscriptionRequests=stats["all"]["calls"]-stats["italian"]["calls"],
                 promptHash=sha("scripts/language-study/play_cli.py"),runContract=sha("scripts/language-study/english.py"))
    record("en-"+model,"Four and Combined + SWOW",name,result,decision,contract,context,items,
           ["english-human-scores","english-owners-scores","english-sensitivity","english-stability",
            "english-triples-plan","english-triples","execution"])


def italian():
    r=read("italian-confirmation")
    main=r["paired"]["bge3-10000"]
    items=[]
    for key,label,unit,direction in [
        ("correct","Correct cards","cards/turn","higher"),("wrong","Wrong team","cards/turn","lower"),
        ("neutral","Neutral","cards/turn","lower"),("vet","Vet losses","fraction of games","lower"),
        ("turns","Game length","turns/game","lower"),("multi","Multi-card clues","fraction of clues","neutral")]:
        t=main["metrics"][key]
        items.append(metric("gameplay",label,"Both sides combined with the held-out BGE-M3 listener.",
                            t["baseline"],t["candidate"],unit,direction,t["interval95"],main["boards"]))
    t=r["typed"]["groups"]["all"]["metrics"]["recall"]
    items.append(metric("task_quality","Entered clues","Target recall across 128 authored groups, eight boards each.",
                        t["baseline"],t["candidate"],"fraction",ci=t["interval95"],n=128))
    associations=read("italian-human")
    t=associations["all"]["metrics"]["top10"]
    items.append(metric("human_alignment","Free associations","Mean top-ten recovery over 62 Italian cues, "
                        "restricted to eligible deck words. No game outcomes.",
                        t["baseline"],t["candidate"],"fraction",ci=t["interval95"],n=62))
    items.append(metric("reliability","Forced guesses","Backup picks after two successive passes in self-play.",
                        *[r["paired"]["same-10000"][k]["forced"] for k in ("baseline","candidate")],"events","lower"))
    timings=read("italian-performance")
    items.extend([metric("latency","Warm Italian board","Paired runs on the same local Node process, 10k clues.",
                     *[timings[k]["p50"] for k in ("baseline","candidate")],"ms","lower",n=timings["boards"]),
                  metric("generation_stability","Deterministic reruns","Fraction of unchanged opening clue and number pairs.",
                         *[timings[k]["agreement"] for k in ("baseline","candidate")],"fraction",n=timings["boards"])])
    description=f"With BGE-M3, {items[0]['delta']:+.3f} correct cards per turn. The test used simulated partners."
    decision="Use the compact links in the Italian beta. Keep native-speaker review separate." if r["accepted"] else "Keep E5."
    context=dict(roles=["guesser","clue giver"],language="it",candidates=[10000,3000],indices=read("selection"),
                 primary="BGE-M3",extra=["LaBSE","Qwen3 Embedding 0.6B","self"],transport="Local matrices",
                 compulsory="Through declared count in transfer. Dynamic aggression in self-play.",
                 newPlayers=0,freeAssociationParticipants=associations["participants"],
                 subscriptionRequests=sum(stage["italian"]["calls"] for stage in read("execution")["stages"].values()))
    record("it-links","Italian E5","Italian E5 with associations",description,decision,
           "Paired complete games on 256 new boards with BGE-M3 and self-play, with 128 swapped duels and a separate typed diagnostic.",
           context,items,["selection","italian-confirmation","italian-performance","italian-development",
                          "italian-human-plan","italian-human","execution"])


def italian_owner():
    r=read("owner-confirmation")
    main=r["mean"]["10000"]
    items=[]
    for key,label,unit,direction in [
        ("correct","Correct cards","cards/turn","higher"),("wrong","Wrong team","cards/turn","lower"),
        ("neutral","Neutral","cards/turn","lower"),("vet","Vet losses","fraction of games","lower"),
        ("turns","Game length","turns/game","lower"),("multi","Multi-card clues","fraction of clues","neutral")]:
        t=main["metrics"][key]
        items.append(metric("gameplay",label,"Mean of Italian SBERT and DistilUSE rates on the same boards.",
                            t["baseline"],t["candidate"],unit,direction,t["interval95"],main["boards"]))
    for label,listener in [("Italian SBERT","itbert"),("DistilUSE","use"),("BGE-M3","bge3"),("Self","same")]:
        row=r["paired"][listener+"-10000"]
        for key,unit,direction in [("correct","cards/turn","higher"),("vet","fraction of games","lower")]:
            t=row["metrics"][key]
            items.append(metric("gameplay",label+" "+key,"Both sides combined with "+label+" as guesser.",
                                t["baseline"],t["candidate"],unit,direction,t["interval95"],row["boards"]))
    s=r["paired"]["same-10000"]
    items.append(metric("reliability","Forced guesses","Backup picks after two successive passes in self-play.",
                        s["baseline"]["forced"],s["candidate"]["forced"],"events","lower"))
    times=read("owner-performance")
    for family,key,label,unit,direction in [
        ("latency","p50","Warm search","ms","lower"),("latency","p95","Warm search p95","ms","lower"),
        ("generation_stability","agreement","Identical reruns","fraction","higher")]:
        items.append(metric(family,label,"Repeated 10k opening search with board vectors available.",
                         times["baseline"][key],times["candidate"][key],unit,direction,n=times["boards"]))
    t=read("italian-human")["all"]["metrics"]["top10"]
    items.append(metric("human_alignment","Free associations","Unchanged guesser from round one. "
                        "Mean top-ten recovery over 62 Italian cues. No game outcomes.",
                        t["baseline"],t["candidate"],"fraction",ci=t["interval95"],n=62))
    t=read("italian-confirmation")["typed"]["groups"]["all"]["metrics"]["recall"]
    items.append(metric("task_quality","Entered clues","Unchanged guesser from round one. "
                        "Target recall across 128 authored groups, eight boards each.",
                        t["baseline"],t["candidate"],"fraction",ci=t["interval95"],n=128))
    description=f"With two new simulated guessers, {items[0]['delta']:+.3f} correct cards per turn."
    decision="Use separate clue and guess scoring in the Italian beta." if r["accepted"] else "Keep E5."
    context=dict(roles=["guesser","clue giver"],language="it",candidates=[10000,3000],
                 primary=["Italian SBERT","DistilUSE"],extra=["BGE-M3","LaBSE","Qwen3 Embedding 0.6B","self"],
                 indices=read("owner-selection"),transport="Local matrices",newPlayers=0,
                 compulsory="Through declared count in transfer. Dynamic aggression in self-play.",
                 subscriptionRequests=0)
    record("it-owner","Italian E5","Italian E5 with separate clue and guess scoring",description,decision,
           "Paired complete games on 320 boards for each new guesser. Also test BGE-M3 and self-play, "
           "160 side-swapped pairs per transfer partner and the smaller 3k clue bank.",
           context,items,["owner-protocol","owner-development","owner-selection","owner-performance",
                          "owner-confirmation","italian-human","italian-confirmation"])


def italian_meaning():
    blind=read("meaning-confirmation")
    games=read("meaning-games")
    selected=read("meaning-selection")
    arm,prior=selected["name"],selected["prior"]
    assert blind["selection"]==games["selection"]==sha(OUT/"meaning-selection.json")
    assert blind["games"]==sha(OUT/"meaning-games.json")
    assert arm==games["candidate"]==blind["candidate"]
    evidence=games["vs"][prior]
    items=[]
    for m,label in [("mean","Mean"),("astra","Astra"),("sol","Sol")]:
        r=blind["results"][m][arm]["vs"][prior]
        for key,title,unit,direction in [
                ("correct","correct before miss","cards/opening","higher"),
                ("targetRecall","target recall","fraction","higher"),
                ("vet","Vet hit","fraction","lower")]:
            t=r[key]
            items.append(metric("task_quality",label+" "+title,"Public, shuffled openings. "
                    "Compulsory picks up to the number or the first miss for gameplay. "
                    "Recall uses the complete declared set. Average the two listeners within board.",
                    t["baseline"],t["candidate"],unit,direction,t["interval95"],blind["boards"]))
    for key,label,unit,direction in [
            ("correct","Correct cards","cards/turn","higher"),("wrong","Wrong team","cards/turn","lower"),
            ("neutral","Neutral","cards/turn","lower"),("vet","Vet losses","fraction of games","lower"),
            ("turns","Game length","turns/game","neutral"),("multi","Multi-card clues","fraction of clues","neutral")]:
        row=evidence["mean"]["10000"]
        t=row["metrics"][key]
        items.append(metric("gameplay",label,"Mean over five transfer listeners. Resample whole boards.",
                    t["baseline"],t["candidate"],unit,direction,t["interval95"],row["boards"]))
    for key in [*games["partners"],"same"]:
        row=evidence["paired"][key+"-10000"]
        t=row["metrics"]["correct"]
        items.append(metric("gameplay",key+" correct","Both sides combined with this guesser.",
                    t["baseline"],t["candidate"],"cards/turn","higher",t["interval95"],row["boards"]))
    items.append(metric("reliability","Emergency singles","All matched 3k and 10k games excluding duels.",
                *[sum(v for k,v in games["fallbacks"][a].items() if not k.startswith("duel-"))
                  for a in (prior,arm)],"clues","lower"))
    times=read("meaning-performance")
    for family,key,label,unit,direction in [
            ("latency","p50","Warm search","ms","lower"),("latency","p95","Warm search p95","ms","lower"),
            ("generation_stability","agreement","Identical reruns","fraction","higher")]:
        items.append(metric(family,label,"Repeated 10k opening search with board vectors available.",
                     times["prior"][key],times["candidate"][key],unit,direction,n=times["boards"]))
    description=f"Astra and Sol averaged {items[0]['delta']:+.3f} correct cards per opening. "
    description+=f"Five embedding guessers averaged {items[9]['delta']:+.3f} cards per turn."
    human=read("meaning-human")
    assert human["selection"]==blind["selection"]
    for role in ["target","warning"]:
        obs=human["vs"]["prior"][role]["all"]
        t=obs["metrics"]["top10"]
        items.append(metric("human_alignment","Association recovery by "+role+" score",
            "Mean top-ten recovery across the 44 in-bank cues with legal deck matches. "
            "Free word associations, separate from gameplay and policy selection.",
            t["baseline"],t["candidate"],"fraction",ci=t["interval95"],n=obs["cues"]))
    decision=("Use the filter in the Italian beta." if blind["accepted"] else "Keep separate scores without the filter.")
    context=dict(roles=["clue giver"],language="it",candidates=[10000,3000],indices=selected,
                 newPlayers=0,guesser=selected["guesser"],primary=blind["execution"],extra=games["partners"],
                 transport=blind["transport"],effort=blind["effort"],
                 subscriptionRequests=sum(x["calls"] for x in blind["execution"].values()))
    record("it-meaning","Italian split scoring","Italian split scoring with meaning filter",
           description,decision+" No people judged the new clues.",
           "96 blinded public openings and five paired transfer simulations on 256 boards. "
           "The acceptance rule also checks the improvement over the original E5 engine.",
           context,items,["owner-selection","meaning-protocol","meaning-development","meaning-selection",
                          "meaning-games","meaning-performance","meaning-confirmation","meaning-human"])


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--skill",type=Path,default=Path.home()/".agents/skills/llm-benchmark")
    p.add_argument("key",choices=["astra","sol","terra","italian","owner","meaning"])
    args=p.parse_args()
    if args.key=="meaning":
        italian_meaning()
    elif args.key=="owner":
        italian_owner()
    elif args.key=="italian":
        italian()
    else:
        english(args.key)
