"""Exploratory, side-swapped games for the six other configurations.

Run only after the locked comparison. The confirmatory duel was all versus
control. Use the same 256 seeds and do not repurpose these as a new holdout.
"""
import argparse
from batch import ARMS, READERS, DOC, fingerprint, load, execute
from compare import duel_entry, save


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers",type=int,default=2)
    args = parser.parse_args()
    lock = load(DOC/"selection.json")
    assert lock["inputs"]==fingerprint()
    variants = {**lock["policies"],**lock["switch"]}
    challengers = [k for k in ARMS if k not in ("control",lock["duel"])]
    tasks = [("duels",a,b,p) for p in ["same"]+READERS for k in challengers
             for a,b in [(k,"control"),("control",k)]]
    execute("final",variants,tasks,args.workers)
    save("additional-duels",dict(label="Exploratory follow-up on the same board seeds",
        challengers={k:{name:duel_entry(k,readers) for name,readers in
        [("transfer",READERS)]+[(r,[r]) for r in READERS+["same"]]} for k in challengers}))


if __name__=="__main__":
    main()
