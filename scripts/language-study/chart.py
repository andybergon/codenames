"""Build the offline charts from aggregate scores without reading any private data."""
from pathlib import Path
import argparse
import json

OUT=Path("docs/evaluations/language-study")
PAGE=OUT/"comparison.html"


def read(key):
    return json.loads((OUT/(key+".json")).read_bytes())


def charts():
    it=read("owner-confirmation")
    assert it["accepted"]
    # Merge only the two transfer partners held out of selection, never self-play.
    italian={}
    for depth in ["10000","3000"]:
        groups={"New partners":it["mean"][depth]}
        for key,label in [("itbert","Italian SBERT"),("use","DistilUSE"),("bge3","BGE-M3"),
                          ("qwen","Qwen3 Emb."),("labse","LaBSE"),("same","Self-play")]:
            row=it["paired"].get(key+"-"+depth)
            if row:
                groups[label]=row
        italian[depth]={label:dict(n=row["boards"],**{k:[m["baseline"],m["candidate"],*m["interval95"]]
                        for k,m in row["metrics"].items() if k!="forced"}) for label,row in groups.items()}
    typed=read("italian-confirmation")["typed"]["groups"]
    cues={name:dict(n=row["clues"],**row["metrics"]["recall"]) for name,row in typed.items()}
    human=read("italian-human")["all"]["metrics"]["top10"]
    cases=read("english-human-scores")["slices"]
    follow=read("english-triples")
    en={group:dict(n=row["turns"],values={k:m["scores"]["recall"] for k,m in row["models"].items()})
         for group,row in cases.items()}
    en["fresh"]=dict(n=follow["n"],values=dict(combined=follow["packed"],
                      **{k:m["recall"] for k,m in follow["models"].items()}))
    owners=read("english-owners-scores")
    openings={judge:{key:row[judge]["correct"] for key,row in owners["summary"].items()}
              for judge in ["combinedProxy","qwen","local","qwenLM","gemma2"]}
    peers={k:[a["peers"]["four"][b]["correct"] for b in ["control","scores"]]
           for k,a in owners["matched"].items()}
    return dict(italian=italian,cues=cues,human=human,english=en,openings=openings,peers=peers)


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
