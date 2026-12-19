"""Audit the two abandoned whole-board prompts on the same development sample."""
import json
from pathlib import Path
import numpy as np
from public_board import Study, ROOT, OUT, digest, average
from public_features import read_features, signature
from interpretation import load_lm, fit, combine, LINKS, LM, FLORIDA


def main():
    s = Study()
    p = s.public
    dev = np.flatnonzero(s.splits["development"])
    np.random.default_rng(7461).shuffle(dev)
    rows = dev[:300]
    mask = np.isin(np.arange(len(s.turns)), rows)
    f = read_features(p)
    f.update(load_lm(p))
    def fitted(extra):
        return combine(f, fit(["gemini_cos", *LINKS, *extra], f, p.mask, s.splits["train"], s.targets))
    prior = fitted([*FLORIDA, *LM])
    graph = fitted([])
    ctx = json.loads((ROOT / "context-screen.json").read_text())
    lm = json.loads((ROOT / "word-all.json").read_text())
    assert ctx["public"] == lm["inputs"] == signature(p)
    assert ctx["orders"] == 2 and ctx["phase"] == "screen"
    assert ctx["file"] == digest(ROOT / "context-screen.npz")
    assert ctx["revision"] == lm["revision"]
    assert ctx["code"] == digest(Path(__file__).with_name("context-words.py"))
    for name, value in ctx["shared"].items():
        assert value == digest(Path(__file__).with_name(name))
    letters = np.load(ROOT / "language-screen.npy")
    words = np.load(ROOT / "context-screen.npz")["x"]
    assert letters.shape == words.shape == (2, *p.mask.shape)
    # The letter run does not assign a finite value to unevaluated boards.
    letters = np.where(mask[None,:,None] & p.mask[None,:,:], letters, 0)
    assert np.isfinite(letters).all() and np.isfinite(words).all()
    scores = {"gemini": f["gemini_cos"], "letters": letters.mean(0), "words": words.mean(0),
              "graph": graph, "directionalWithLinks": prior, "lettersPlusGemini": letters.mean(0)+30*f["gemini_cos"],
              "graphPlusWords": graph+.2*words.mean(0), "directionalPlusWords": prior+.2*words.mean(0)}
    order = {}
    for name, raw in (("letters", letters), ("words", words)):
        top = np.argmax(np.where(p.mask[None,:,:],raw,-np.inf), axis=2)
        order[name] = dict(differentTop=int((top[0,rows]!=top[1,rows]).sum()),
                           singleOrderRecall=[average(s.measures(x),mask)["recall"] for x in raw])
    report = dict(sample="First 300 development turns in NumPy Generator(7461) shuffle. Two opposite public card orders.",
                  turns=len(rows), model=lm["model"], revision=lm["revision"], device="local MLX",
                  code=digest(__file__), prompts=ctx["shared"] | {"context-words.py":ctx["code"]},
                  hashes={"inputs":ctx["public"],"letterScores":digest(ROOT/"language-screen.npy"),
                          "wordScores":ctx["file"],"directionalScores":lm["file"]},
                  order=order, results={k:average(s.measures(x),mask) for k,x in scores.items()})
    print(order, {k:v["recall"] for k,v in report["results"].items()})
    (OUT / "language-screen.json").write_text(json.dumps(report,indent=2)+"\n")


if __name__ == "__main__":
    main()
