"""Force actual public card strings instead of scoring multiple-choice letters."""
from pathlib import Path
import argparse
import json
import time
import numpy as np
from public_board import Study, TERMS, ROOT, average, digest
from public_features import read_features, signature
from interpretation import load_lm, fit, combine, LINKS, LM, FLORIDA


def collect(p, rows, orders):
    from board_language import order, MODEL, REVISION, load
    from word_language import conditioned
    model, tokenizer = load(MODEL)
    values = np.zeros((orders, *p.mask.shape), "f")
    for run in range(orders):
        pairs = []
        for i in rows:
            clue = TERMS[p.clues[i]]
            words = [TERMS[j] for j in p.cards[i,p.mask[i]]]
            shuffled = ", ".join(words[j] for j in order(clue,words,run))
            query = (f"{clue}\nChoose the closest association from this list of cards only. "
                     "Consider phrases, famous names and wordplay.\n"
                     f"Cards: {shuffled}\nCue: {clue}")
            pairs += [(query, word) for word in words]
        start = time.monotonic()
        lp, _ = conditioned(model,tokenizer,pairs,32)
        row, col = np.where(p.mask[rows])
        values[run,rows[row],col] = lp
        print("Order",run,"boards",len(rows),"seconds",round(time.monotonic()-start,1),flush=True)
    return values, REVISION


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--phase", choices=["screen","development","all"],required=True)
    parser.add_argument("--orders",type=int,default=2)
    parser.add_argument("--read",action="store_true")
    args = parser.parse_args()
    s = Study()
    p = s.public
    dev = np.flatnonzero(s.splits["development"])
    np.random.default_rng(7461).shuffle(dev)
    rows = dict(screen=dev[:300],development=dev,all=np.arange(len(s.turns)))[args.phase]
    file = ROOT / f"context-{args.phase}.npz"
    contract = dict(public=signature(p),orders=args.orders,phase=args.phase, code=digest(__file__),
                    shared={k:digest(Path(__file__).with_name(k)) for k in ["board_language.py","word_language.py"]})
    if not args.read:
        x, revision = collect(p, rows, args.orders)
        np.savez(file, x=x)
        file.with_suffix(".json").write_text(json.dumps(dict(**contract,revision=revision,file=digest(file))))
    else:
        saved = json.loads(file.with_suffix(".json").read_text())
        assert all(saved[k]==v for k,v in contract.items()) and saved['file']==digest(file)
        x = np.load(file)["x"]
    assert np.isfinite(x).all()
    f = read_features(p)
    f.update(load_lm(p))
    train = s.splits["train"]
    f["context"] = x.mean(axis=0)
    def fitted(extra):
        return combine(f,fit(["gemini_cos",*LINKS,*extra],f,p.mask,train,s.targets))
    graph = fitted([])
    full = fitted([*FLORIDA,*LM])
    scores = {"raw":f["context"], "graph":graph, "prior":full,
              "graph+word":graph+.20*f["context"], "prior+word":full+.20*f["context"]}
    if args.phase == "all":
        scores["fitted"] = fitted([*FLORIDA,*LM,"context"])
    for name,value in scores.items():
        measures = s.measures(value)
        print(name,average(measures,rows) if args.phase != "all" else
            [average(measures,s.splits[k])["recall"] for k in ["development","confirmation","connector","strategy"]])


if __name__ == "__main__":
    main()
