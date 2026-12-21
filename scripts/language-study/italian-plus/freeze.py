"""Pin the candidate tables and all decisions before exposing any test scores."""
import json
from geometry import CACHE, DOC, MODELS, sha, write
from batch import ARMS, PLAN, READERS, fingerprint, load
from metrics import result, ratios, measure_open, measure_games
from switch import POLICIES, SWITCH


def development():
    scores = {}
    for stage in ("dev","cal","pace","switch"):
        scores[stage] = {}
        for arm,spec in load(CACHE/stage/"policies.json").items():
            data = result(stage,"developmentOpenings",arm)
            record = dict(spec=spec, scorer=data["meta"]["scripts"], readings={})
            for label,readers in [("transfer",READERS[:2]),("same",["same"])]:
                fields = dict(opening=ratios(measure_open(data["rows"],readers)),
                              forcedPair=ratios(measure_open(data["rows"],readers,"pair")))
                if (CACHE/stage/f"developmentGames-{arm}-{arm}-{readers[0]}.json").exists():
                    fields["games"] = ratios(measure_games(stage,"developmentGames",arm,readers))
                record["readings"][label] = fields
            scores[stage][arm] = record
    return scores


def compact(data):
    if isinstance(data,dict):
        return {k:compact(v) for k,v in data.items()}
    if isinstance(data,float):
        return round(data,6)
    return data


def main():
    assert not (DOC/"selection.json").exists() and not (CACHE/"final").exists()
    assert not (DOC/"external.json").exists() and not (CACHE/"panel").exists()
    ranges = [set(range(a,b+1)) for k,v in PLAN["boards"].items() if isinstance(v,list) for a,b in [v]]
    assert sum(map(len,ranges))==len(set.union(*ranges))
    manifest = load(CACHE/"geometry.json")
    for tag in MODELS:
        assert manifest[tag]["grid"] == sha((CACHE/(tag+".f32mat")).read_bytes())
    scores = development()
    assert list(POLICIES)==ARMS
    for k in POLICIES:
        assert scores["switch"][k]["spec"]==POLICIES[k]
    for k,spec in SWITCH.items():
        ref = "fourWide" if spec["depth"]==30000 else "four"
        assert result("switch","developmentOpenings",k)["rows"] == result("switch","developmentOpenings",ref)["rows"]
    data = compact(scores)
    write(DOC/"development.json",(json.dumps(data,ensure_ascii=False,separators=(",",":"))+"\n").encode())
    lock = dict(inputs=fingerprint(), development=sha((DOC/"development.json").read_bytes()),
                geometry=manifest, source=load(CACHE/"human.json"), policies=POLICIES,
                switch={"switch1_10": SWITCH["switch1_10"]}, duel="all",
                reasons=[
        "The initial Four was conservative. Rewarding multiple cards and slightly favoring earlier words retained strong first guesses at both depths without semantic scores missing from the last 20k.",
        "Native responses in either direction at 0.16 improved the development pair measure without increasing opening Vet picks. Score missing links as zero adjustment. Use 0.12 only in the separate operative check.",
        "All three together had the highest transfer cards per turn among the eight final configurations on development. The prespecified duel compares this team with the published Owner.",
        "The additional hybrid uses Four 10k once per side. It retained the opening gain with the lowest development Vet rate among the four switches. Treat its duel as exploratory.",
        "Development used Italian SBERT and DistilUSE. M3 did not enter selection. Earlier studies used related model families. This tests fresh boards, not a population of players."],
        blindDetail="Both natural offers and forced twos on the same board enter a shared deduplicated batch. A missing legal pair counts as no offer. Report pair coverage and matched-board results.",
        operativeDetail="Use single-clue live E5 with the original pass policy. The arm-level analysis changes the Owner only. Run the operative correction separately in extra games and independent puzzle tests.")
    write(DOC/"selection.json",(json.dumps(lock,indent=2,ensure_ascii=False)+"\n").encode())
    print(sha((DOC/"selection.json").read_bytes()))


if __name__=="__main__":
    main()
