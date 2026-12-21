"""Post-screen checks on saved answers. No live model or paid service is invoked."""
from pathlib import Path
import json

import numpy as np
from english import Study, MODELS, DIR
from english_scores import read, saved, paired, average, filehash
from owner_scores import tally

OUT = Path("docs/evaluations/language-study")


def pair(candidate, reference):
    assert len(candidate) == len(reference) > 0
    return dict(boards=len(candidate), candidate=average(candidate), baseline=average(reference),
                delta95=paired(candidate,reference))


def owners():
    offers = read("offers")
    index = {(k,a):i for k,a,i in read("panel-keys")}
    cases = read("panel")
    packed = read("panel-lookup")
    assert packed["inputs"] == filehash("panel")
    choices = {k:saved("panel",k,cases) for k in MODELS}
    choices["pack"] = packed["results"]
    out = {}
    for model in MODELS:
        def check(listeners, complete=True, same_number=False):
            results = []
            for row in offers:
                arms = (model, "four")
                options = [row["options"][a] for a in arms]
                if any(c["error"] for c in options):
                    continue
                if same_number and options[0]["number"] != options[1]["number"]:
                    continue
                ix = [index[row["board"],a] for a in arms]
                if complete and not all(choices[m][i] for m in listeners for i in ix):
                    continue
                results.append([np.mean([tally(row["cards"],o,choices[m][i])["correct"]
                                         for m in listeners]) for o,i in zip(options,ix)])
            return pair(*zip(*results))
        peers = [m for m in MODELS if m != model]
        out[model] = dict(bothInPack=check(["pack"]), completePeers=check(peers),
                          sameNumberComplete=check(peers,same_number=True),
                          legalPeers=check(peers,complete=False))
        print(model,"complete listeners",out[model]["completePeers"],"covered",out[model]["bothInPack"])
    return out


def guesses():
    s = Study()
    cases = read("english")
    pack = read("english-lookup")
    assert pack["inputs"] == filehash("english")
    valid = [i for i,t in enumerate(cases) if t["slice"].startswith("cc")]
    out = {}
    def hits(i, answer):
        target = set(s.turns[cases[i]["index"]]["targets"])
        return len(set(answer)&target) / len(target)
    for model in MODELS:
        answers = saved("human",model,cases)
        played = [i for i in valid if answers[i]]
        baseline = {i:hits(i,pack["results"][i]) for i in valid}
        def compare(selected, rule):
            return pair([rule(i) for i in selected],[baseline[i] for i in selected])
        out[model] = dict(
            validOnly=compare(played,lambda i:hits(i,answers[i])),
            triplesOnlyRoute=compare(valid,lambda i:hits(i,answers[i]) if cases[i]["number"]==3 else baseline[i]),
            replacedOnInvalid=compare(valid,lambda i:hits(i,answers[i]) if answers[i] else baseline[i]),
        )
        print(model,"route triples",out[model]["triplesOnlyRoute"])
    return out


if __name__ == "__main__":
    report = dict(owners=owners(), guessers=guesses(), scope="Post hoc paired subsets. No promotion evidence.")
    (OUT/"english-sensitivity.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")
