"""Write only aggregated development evidence and freeze the selected recipe before confirmation."""
import argparse
from datetime import datetime, timezone
from pathlib import Path
import json

from italian_evidence import ROOT, sha, read, associations, paired

OUT = Path("docs/evaluations/language-study")
FAMILIES = {
    "encoder blend":"gem24 mp24 mix8 mix24 mix48 mix96 shrink strong flat wide agree density",
    "bilingual":"native pivot bi bistrong bimild both bifast bifull bipure biwide bicool bidense",
    "completion likelihood":"llbase llsoft ll llhigh llnative llstrong llcal llfast ll12 llpmi llraw llsafe llpure llmatch",
    "scaling":"speed speed2 speed3 mini pace core easy light",
    "spelling":"shape verify strict meaning fluent ground tail cap min hinge spell literal moderated",
    "pair ratings":"moderate firm quiet steady equal",
    "generated associations":"exact forward related links lightlinks heavy soft swift sparse solo mutual vivid",
    "associations and ratings":"balanced judged clear spare text specific rated clean",
    "baseline":"e5",
}


def games(label):
    output = {}
    for partner in ["same","qwen","labse"]:
        source = ROOT / f"games-{label}-{label}-{partner}-10000-22001-64.json"
        if not source.exists():
            continue
        rows = json.loads(source.read_text())
        assert [x["board"] for x in rows] == list(range(22001,22065))
        total = lambda k: sum(x[k] for x in rows)
        rate = lambda k: round(total(k)/total("turns"),6)
        output[partner] = dict(correct=rate("correct"),multi=rate("multi"),turns=total("turns")/len(rows),
                              wrong=rate("wrong"),neutral=rate("neutral"),vet=total("vet"),forced=total("forced"))
    assert len(output) in (0,3)
    return output


def development():
    opening = json.loads((ROOT/"open-fusion-10000-22001-160.json").read_text())
    labels = {name:family for family,names in FAMILIES.items() for name in names.split()}
    assert set(labels)==set(opening["arms"]) and len(labels)==85
    output = dict(first=22001, openings=160, fullGamesPerPartner=64, decisions={},
                  caveat="Qwen and LaBSE informed selection. Their mean describes a development screen.")
    for key in sorted(labels):
        ratings = opening["results"]["independent"][key]
        item = dict(family=labels[key],opening=ratings["scores"])
        full = games(key)
        if full:
            item["games"] = full
        output["decisions"][key]=item
    output["gameArms"] = sum("games" in x for x in output["decisions"].values())
    output["externalChecks"] = {}
    for name in ["wordsim353-italian-rel.txt","wordsim353-italian.txt","simlex-italian.txt"]:
        rows = paired(name)
        output["externalChecks"][name]=dict(n=len(rows),sha256=sha((ROOT/name).read_bytes()),
            spearman={a:float(associations(read(a),rows)) for a in ["e5","speed2","clean"]})
    panel = json.loads((ROOT/"panel-scores.json").read_bytes())
    # Only public aggregate metrics. No player data or individual model completions.
    output["panel"] = panel
    with (OUT/"italian-development.json").open("x") as f:
        json.dump(output,f,indent=2,ensure_ascii=False,allow_nan=False)
        f.write("\n")
    print(output["gameArms"],"full-game methods. Pair associations",output["externalChecks"])


def freeze(recipe, explanation):
    table = ROOT / (recipe+"30.json")
    data = json.loads(table.read_text())
    first = json.loads((ROOT / (recipe+".json")).read_text())
    assert len(data["terms"]) == 30000 and data["terms"][:10000] == first["terms"]
    import base64
    assert base64.b64decode(data["data"]).startswith(base64.b64decode(first["data"]))
    settings = {k:data[k] for k in ("version","width","blend","tail","scale")}
    assert all(first[k]==v for k,v in settings.items())
    run = json.loads((OUT/"italian-development.json").read_bytes())
    assert recipe in run["panel"]["arms"] and recipe != "e5"
    sources = ["italian-links.py","italian-extend.py","italian-games.mjs","italian-runtime.mjs",
               "italian-check.py","italian-typed.mjs","italian-results.py","italian-cues.tsv"]
    frozen = dict(name=recipe+"30",sha256=sha(table.read_bytes()),recipe=recipe,reason=explanation,
                  frozenAt=datetime.now(timezone.utc).isoformat(),settings=settings,
                  development=sha((OUT/"italian-development.json").read_bytes()),
                  protocol=sha((OUT/"protocol.json").read_bytes()),
                  scripts={s:sha(Path(__file__).with_name(s).read_bytes()) for s in sources},
                  inputs={s:sha((ROOT/s).read_bytes()) for s in ["matrix-e5.bin","matrix-bge3.bin",
                      "matrix-qwen.bin","matrix-labse.bin","matrix-gemma.bin","matrix-mpnet.bin",
                      "matrix-gemma-en.bin","matrix-mpnet-en.bin","translation.json","associates.json",
                      "grade.npz"]})
    with (OUT/"selection.json").open("x") as f:
        json.dump(frozen,f,indent=2,ensure_ascii=False)
        f.write("\n")
    print(frozen["name"],frozen["sha256"])


if __name__ == "__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--freeze",choices=["speed2","clean"])
    p.add_argument("--reason")
    args=p.parse_args()
    if args.freeze:
        assert args.reason
        freeze(args.freeze,args.reason)
    else:
        development()
