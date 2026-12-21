"""Build the offline charts from aggregate scores without reading any private data."""
from pathlib import Path
import argparse
import json

OUT=Path("docs/evaluations/language-study")
PAGE=OUT/"comparison.html"


def read(key):
    return json.loads((OUT/(key+".json")).read_bytes())


def game_rows(it, aggregate):
    results={}
    for depth in ["10000","3000"]:
        groups={aggregate:it["mean"][depth]}
        for key,label in [("itbert","Italian SBERT"),("use","DistilUSE"),("bge3","BGE-M3"),
                          ("qwen","Qwen3 Emb."),("labse","LaBSE"),("same","Self-play")]:
            row=it["paired"].get(key+"-"+depth)
            if row:
                groups[label]=row
        results[depth]={name:dict(n=row["boards"],**{k:[m["baseline"],m["candidate"],*m["interval95"]]
                        for k,m in row["metrics"].items() if k!="forced"}) for name,row in groups.items()}
    return results


def charts():
    second=read("owner-confirmation")
    games=read("meaning-games")
    blind=read("meaning-confirmation")
    prior=second["candidate"]
    arm=games["candidate"]
    assert second["accepted"] and blind["candidate"]==arm
    italian=dict(second=game_rows(second,"New partners"),
                 latest=game_rows(games["vs"]["e5"],"Transfer mean"),
                 comparison=game_rows(games["vs"][prior],"Transfer mean"))
    interpretation={m:dict(rows=[by_arm[a]["scores"] for a in ("e5",prior,arm)],
                      delta=by_arm[arm]["vs"][prior]["correct"])
                    for m,by_arm in blind["results"].items()}
    sizes={key:[games["bySize"][a][key]["metrics"]["correct"] for a in ("e5",prior,arm)]
           for key in ("transfer","bge3","itbert","use","same")}
    app=read("app-comparison")
    assert app["candidate"]==arm
    for partner in ("same","minilm-l6"):
        sizes["app-"+partner]=[]
        for a in ("e5",prior,arm):
            small,large=[app["results"][a][depth][partner] for depth in ("3000","10000")]
            assert small["completedGames"]==large["completedGames"]==100
            x,y=[r["correctCardsPerTurn"] for r in (small,large)]
            change=app["selfPlaySize"][a]["correctGuesses"] if partner=="same" else {}
            sizes["app-"+partner].append(dict(baseline=x,candidate=y,delta=y-x,
                interval95=change.get("interval95"),vet=[small["assassinHits"],large["assassinHits"]]))
    execution=read("execution")
    latency=dict(node={k:v[0] for k,v in execution["timing"]["warmP50P95Ms"].items()},
                 cli={k:v["owner"]["callSecondsP50P95"][0] for k,v in execution["stages"].items()})
    typed=read("italian-confirmation")["typed"]["groups"]
    cues={name:dict(n=row["clues"],**row["metrics"]["recall"]) for name,row in typed.items()}
    human=read("italian-human")["all"]["metrics"]["top10"]
    cases=read("english-human-scores")["slices"]
    follow=read("english-followup")["groups"]
    en={group:dict(n=row["turns"],values={k:m["scores"]["recall"] for k,m in row["models"].items()})
         for group,row in cases.items()}
    en["fresh"]=dict(n=follow["fresh"]["n"],values={
        k:m["recall"] for k,m in follow["fresh"]["models"].items()})
    for key,group in follow.items():
        en[key]["vote"]=group["models"]["vote"]["vs"][group["anchor"]]
    owners=read("english-owners-scores")
    openings={judge:{key:row[judge]["correct"] for key,row in owners["summary"].items()}
              for judge in ["combinedProxy","qwen","local","qwenLM","gemma2"]}
    peers={k:[a["peers"]["four"][b]["correct"] for b in ["control","scores"]]
           for k,a in owners["matched"].items()}
    return dict(italian=italian,cues=cues,human=human,english=en,openings=openings,peers=peers,
                blind=interpretation,active=blind["accepted"],sizes=sizes,latency=latency)


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--check",action="store_true")
    args=p.parse_args()
    template=Path(__file__).with_name("chart.html").read_text()
    assert template.count("/*AGGREGATES*/")==1
    data=json.dumps(charts(),separators=(",",":"),allow_nan=False).replace("<",r"\u003c")
    html=template.replace("/*AGGREGATES*/",data)
    if args.check:
        assert PAGE.read_text()==html,"Regenerate comparison.html with chart.py"
    else:
        PAGE.write_text(html)
