"""Private, play-independent tables. Each row scores every one of the 30k clues."""
import hashlib
import json
from pathlib import Path
import subprocess

import numpy as np
from scipy import sparse
from association_graph import compounds
from public_board import ROOT, INDEX, TERMS, DATA, digest, vectors, Study
from public_features import read_features
from interpretation import fit, LINKS

N = 30000


def join_graph(cards, weights):
    """Apply the same English lexical features to every clue and playable card."""
    lexical = np.zeros((len(cards), N), dtype="f")
    for name in ("conceptnet", "edinburgh"):
        a = sparse.load_npz(ROOT / f"{name}.npz")
        x = a[:N, cards].T.toarray()
        lexical += np.log1p(x)*weights[name]
        if name == "edinburgh":
            lexical += np.log1p(a[cards, :N].toarray())*weights["reverse"]
        df = a[:N].getnnz(axis=0)
        a.data = np.log1p(a.data)/(1+df[a.indices])**.25
        norms = np.sqrt(a.power(2).sum(axis=1).A1)
        shared = (a[cards] @ a[:N].T).toarray()
        shared /= np.maximum(1e-8, norms[cards, None]*norms[None, :N])
        lexical += np.sqrt(shared)*weights[name+"Shared"]
    vocab = set(TERMS[:N]).union(compounds())
    for i, card in enumerate(cards):
        w = TERMS[card]
        hits = [j for j, c in enumerate(TERMS[:N]) if c+w in vocab or w+c in vocab
                or c+"_"+w in vocab or w+"_"+c in vocab]
        lexical[i, hits] += weights["compound"]
    return lexical


def main():
    words = json.loads(subprocess.check_output([
        "node", "--input-type=module", "-e",
        "import { OFFICIAL_WORDS as w } from './src/word-data.js'; console.log(JSON.stringify(w))"
    ]))
    cards = np.array([INDEX[w.lower()] for w in words])
    assert len(cards) == len(set(cards)) == 400
    root = ROOT / "owner"
    root.mkdir(exist_ok=True)
    s = Study()
    features = read_features(s.public)
    tables = {}
    def store(name, value, temperature, fingerprint):
        assert np.isfinite(value).all() and value.shape == (len(words), N)
        file = root / (name+".f32")
        value.astype("<f4").tofile(file)
        tables[name] = dict(sha256=digest(file), temperature=temperature, source=fingerprint)
    for key, name in (("gemini","gemini2"), ("gemma","gemma2"), ("bge","bge-small"), ("mini","minilm-l12")):
        m = vectors(name)
        feature = key+"_cos"
        temp = fit([feature], features, s.public.mask, s.splits["train"], s.first)[feature]
        store(key, m[cards] @ m[:N].T, temp, hashlib.sha256(m).hexdigest())
    # This bank estimates a human's first choice. No human data or fitted
    # arrays are copied to the client or published with the benchmark.
    names = ["gemini_cos", *LINKS]
    params = fit(names, features, s.public.mask, s.splits["train"], s.first)
    lexical = join_graph(cards, params)
    store("linked", vectors("gemini2")[cards] @ vectors("gemini2")[:N].T+
          lexical/params["gemini_cos"], params["gemini_cos"], digest(ROOT/"graph.json"))
    print({k:round(v["temperature"], 3) for k, v in tables.items()})
    (root/"manifest.json").write_text(json.dumps(dict(words=words, tables=tables, count=N,
        wordsHash=hashlib.sha256(json.dumps(TERMS[:N], separators=(",",":")).encode()).hexdigest(),
        inputs=DATA["inputHash"], code=digest(__file__), labels=digest(ROOT.parent/"treats-study/turns.json"))))


if __name__ == "__main__":
    main()
