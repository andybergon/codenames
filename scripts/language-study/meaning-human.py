"""Descriptive free-association check, kept separate from the decision gates."""
import json
import runpy
import subprocess
from meaning_study import HERE, LOCK, OUT, SAVE, locked, sha

survey = runpy.run_path(str(HERE/"italian-free.py"))


def main():
    name = locked()
    rows,cues,participants = survey["survey"]()
    scores = json.loads(subprocess.check_output(["node",str(HERE/"meaning-human.mjs")],
                        input=json.dumps(cues).encode()))
    kept = [cue for cue in cues if cue in scores]
    assert set(kept)==set(scores) and kept
    result=dict(selection=sha(LOCK.read_bytes()), arm=name, source=survey["plan"]["source"],
                input=survey["plan"]["sha256"], participants=participants, cues=len(cues), indexed=len(kept),
                scope="Supplementary ranking only. Stimuli present in the 10k clue bank. No fitting, changes "
                      "to the acceptance rule, new guesses, new participants or game observations.", vs={})
    for control in ("e5","prior"):
        result["vs"][control] = {}
        for field in ("target","warning"):
            ranks={cue:dict(covered=True,baseline=scores[cue][control][field],
                              candidate=scores[cue]["candidate"][field]) for cue in kept}
            outcome = {k:survey["compare"](rows,kept,ranks,first) for k,first in (("all",False),("first",True))}
            result["vs"][control][field] = outcome
            print(control,field,len(kept),outcome["all"]["eligible"],outcome["all"]["metrics"]["top10"])
    SAVE(OUT/"meaning-human.json",result)


if __name__=="__main__":
    main()
