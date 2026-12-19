"""Evaluate the frozen public rankers against real guesses on additional clue sources."""
import argparse
import json
from pathlib import Path

import numpy as np
from association_graph import pair_features
from public_board import (Study, ROOT, OUT, TERMS, SOURCE, observed, score,
                          digest, vectors, bootstrap, rank, family)
from public_features import public_pairs, expand_features, read_features, signature
from interpretation import fit, combine, load_lm, LINKS, FLORIDA, LM
from residual import projection

SOURCES = ("strategyHumanClues", "strategyGptClues", "cooccurrence")
FILE = ROOT / "extra-associations.npz"
META = FILE.with_suffix(".json")


def language(p):
    from board_language import MODEL, REVISION, load
    from word_language import collect
    model, tokenizer = load(MODEL)
    a, b, _ = public_pairs(p)
    pairs = [(TERMS[i], TERMS[j]) for i,j in zip(a,b,strict=True)]
    print("New evaluation pairs", len(pairs), flush=True)
    np.savez(FILE, **collect(model, tokenizer, pairs, 48))
    META.write_text(json.dumps(dict(model=REVISION, public=signature(p), file=digest(FILE),
                                    implementation=digest(Path(__file__).with_name("word_language.py")))))


def predict(p):
    s = Study()
    f = read_features(s.public)
    f.update(load_lm(s.public))
    a,b,_ = public_pairs(p)
    new = expand_features(p, pair_features(a,b))
    meta = json.loads(META.read_text())
    assert meta["public"] == signature(p) and meta["file"] == digest(FILE)
    assert meta["implementation"] == digest(Path(__file__).with_name("word_language.py"))
    with np.load(FILE) as archive:
        new.update(expand_features(p,archive))
    g = vectors("gemini2")
    for key, x in (("gemini_cos",g), ("gemma_cos",vectors("gemma2")), ("bge_cos",vectors("bge-small"))):
        new[key] = np.where(p.mask,score(p,x),0)
    def trained(names, labels=s.targets):
        return fit(names,f,s.public.mask,s.splits["train"],labels)
    params = trained(["gemini_cos", *LINKS])
    graph = combine(new,params)
    u,v = projection(s,g,combine(f,params),s.targets)
    delta = np.einsum("nd,nkd->nk",g[p.clues] @ u,(g @ v)[p.cards])
    return {"gemini":new["gemini_cos"], "gemma":new["gemma_cos"], "BGE":new["bge_cos"],
            "Cloud links":graph, "Rank 16":graph+.05*delta,
            "Local links":combine(new,trained(["gemma_cos",*LINKS])),
            "All links":combine(new,trained(["gemini_cos",*LINKS,*FLORIDA])),
            "LM + links":combine(new,trained(["gemini_cos",*LINKS,*FLORIDA,*LM])),
            "Listener fit":combine(new,trained(["gemini_cos",*LINKS],s.first))}


def metrics(t, words):
    # The prefix length is fixed before a response is seen. Missing guesses get no credit.
    n = t.get("number",len(t["targets"]))
    hits = set(words[:n])
    votes = t["guessSets"]
    overlap = np.mean([len(hits.intersection(v[:n])) / n for v in votes])
    result = {"overlap":overlap, "first":np.mean([bool(v) and v[0] == words[0] for v in votes])}
    if t["targets"]:
        result["recall"] = len(hits.intersection(t["targets"])) / n
    else:
        result["team"] = len(hits.intersection(t["good"])) / n
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--collect",action="store_true")
    args = parser.parse_args()
    turns = [t for name in SOURCES for t in SOURCE["datasets"][name]]
    p = observed([(t["clue"],t["remaining"]) for t in turns])
    if args.collect:
        language(p)
        return
    values = predict(p)
    orders = {name:rank(x,p.mask) for name,x in values.items()}
    report = dict(code=digest(__file__),language=json.loads(META.read_text()),
                  metric="Mean across boards and clues of the fraction of top-N cards also in each recorded first N, averaged over responses per clue.",
                  sources={})
    offset = 0
    for name in SOURCES:
        rows = SOURCE["datasets"][name]
        boards = np.array(["|".join(sorted(t["remaining"])) for t in rows])
        families = np.array([family(t["clue"]) for t in rows])
        assert all(t["guessSets"] for t in rows)
        out = report["sources"][name] = dict(metadata=SOURCE["metadata"][name],turns=len(rows),
                    boards=len(set(boards)), responses=sum(len(t["guessSets"]) for t in rows), models={})
        comparisons = {}
        for key,order in orders.items():
            series = [metrics(t,[TERMS[j] for j in p.cards[i,order[i,:int(p.mask[i].sum())]]])
                      for i,t in enumerate(rows,offset)]
            values = {k:np.array([r[k] for r in series]) for k in series[0]}
            comparisons[key] = values
            record = out["models"][key] = {k:round(float(v.mean()),6) for k,v in values.items()}
            if key not in ("gemini","gemma","BGE"):
                ref = "gemma" if key == "Local links" else "gemini"
                d = values["overlap"] - comparisons[ref]["overlap"]
                record.update(reference=ref, byBoard=bootstrap(d,boards),byFamily=bootstrap(d,families))
        print(name, {k:v["overlap"] for k,v in out["models"].items()})
        offset += len(rows)
    assert offset == len(turns)
    (OUT/"other-guesses.json").write_text(json.dumps(report,indent=2)+"\n")


if __name__ == "__main__":
    main()
