"""Private, sparse graph features for the English public-board study."""
import gzip
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from scipy import sparse
from vectors import DATA, TERMS

ROOT = Path(".cache/strategy-study")
GRAPH_HASH = "accd65fe94038584295574ddc26e1500c1919c8c4532bf771811cafd0948af7e"
EAT_HASH = "ad1d948d0547724a7a3687c1d1fa6e681d903110dc5f8cccfb2825258f78653e"
USF_HASH = "bb4f1823167c4e586766543a1bc316712d806875d94ced3a526674857157611f"
INDEX = {t.replace(" ", "_"): i for i, t in enumerate(TERMS)}


def digest(file):
    with open(file, "rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def conceptnet(file):
    """Treat antonyms as associations. Ignore self-edges and negative assertions."""
    with gzip.open(file, "rb") as fh:
        for line in fh:
            if line.count(b"\t/c/en/") != 2:
                continue
            _, rel, a, b, metadata = line.split(b"\t", 4)
            if rel.startswith(b"/r/Not") or rel in (b"/r/ExternalURL", b"/r/dbpedia/field"):
                continue
            left, right = (v[6:].split(b"/", 1)[0].decode("utf8") for v in (a, b))
            if left == right or (left not in INDEX and right not in INDEX):
                continue
            weight = float(json.loads(metadata)["weight"])
            if weight > 0:
                yield left, right, min(weight, 20.0)


def edinburgh(file):
    for cue, associations in json.loads(file.read_text()).items():
        for row in associations:
            for word, count in row.items():
                yield cue.lower().replace(" ", "_"), word.lower().replace(" ", "_"), float(count)


def florida(file):
    with file.open(encoding="latin-1") as fh:
        assert next(fh).startswith("CUE, TARGET, NORMED?, #G, #P, FSG")
        for line in fh:
            cue, word, _, _, _, strength, *_ = line.split(",")
            if cue == "CUE" and strength.strip() == "FSG":
                continue
            yield (cue.strip().lower().replace(" ", "_"), word.strip().lower().replace(" ", "_"),
                   100 * float(strength))


def build(edges, symmetric):
    # Only the query row list depends on the evaluation terms. Neighbor columns
    # are external concepts, including concepts outside the game vocabulary.
    rows, cols, weights = [], [], []
    names = INDEX.copy()
    for a, b, w in edges:
        if a == b or w <= 0:
            continue
        if a in INDEX:
            rows.append(INDEX[a])
            cols.append(names.setdefault(b, len(names)))
            weights.append(w)
        if symmetric and b in INDEX:
            rows.append(INDEX[b])
            cols.append(names.setdefault(a, len(names)))
            weights.append(w)
    matrix = sparse.csr_matrix((np.array(weights, "f"), (rows, cols)), shape=(len(TERMS), len(names)))
    matrix.sum_duplicates()
    assert matrix.nnz and np.all(np.isfinite(matrix.data))
    return matrix


def compounds():
    """Extract multi-word lexical entries from the pinned English WordNet dictionary."""
    out = set()
    with ZipFile(".cache/nltk_data/corpora/wordnet.zip") as archive:
        for pos in ("noun", "verb", "adj", "adv"):
            for line in archive.read("wordnet/index." + pos).decode("utf8").splitlines():
                if not line.startswith(" "):
                    out.add(line.split(" ", 1)[0])
    return out


def pair_features(clues, cards):
    """Use only the two words. Fit neighbor frequency penalties on the static 30k rows."""
    features = {}
    meta = json.loads((ROOT / "graph.json").read_text())
    assert meta["vocabulary"] == DATA["inputHash"]
    assert meta["conceptnet"] == GRAPH_HASH and meta["edinburgh"] == EAT_HASH
    assert meta["florida"] == USF_HASH
    for name in ("conceptnet", "edinburgh", "florida"):
        matrix = sparse.load_npz(ROOT / f"{name}.npz")
        x = matrix[clues, cards].A1
        features[name] = np.log1p(x)
        if name != "conceptnet":
            features["reverse" if name == "edinburgh" else "floridaReverse"] = np.log1p(matrix[cards, clues].A1)
        # Shared rare neighbors carry more weight than generic ones.
        df = matrix[:30000].getnnz(axis=0)
        matrix.data = np.log1p(matrix.data) / (1.0 + df[matrix.indices]) ** .25
        norms = np.sqrt(matrix.power(2).sum(axis=1).A1)
        products = np.empty(len(clues), dtype="f")
        for start in range(0, len(clues), 4096):
            sub = slice(start, start + 4096)
            a, b = clues[sub], cards[sub]
            products[sub] = matrix[a].multiply(matrix[b]).sum(axis=1).A1
        features[name + "Shared"] = np.sqrt(products / np.maximum(norms[clues]*norms[cards], 1e-8))
    lexicon = compounds().union(TERMS[:30000])
    def related(c, w):
        a, b = TERMS[c], TERMS[w]
        return any(v in lexicon for v in (a+b, b+a, a+"_"+b, b+"_"+a))
    features["compound"] = np.fromiter((related(c, w) for c, w in zip(clues, cards)), dtype="f")
    return features


if __name__ == "__main__":
    meta = {"vocabulary": DATA["inputHash"]}
    for name, file, loader, expected in (
        ("florida", ROOT / "usf.txt", florida, USF_HASH),
        ("edinburgh", ROOT / "edinburgh.json", edinburgh, EAT_HASH),
        ("conceptnet", ROOT / "conceptnet.gz", conceptnet, GRAPH_HASH),
    ):
        if digest(file) != expected:
            raise ValueError(f"{name} source hash does not match the pinned release")
        matrix = build(loader(file), name == "conceptnet")
        sparse.save_npz(ROOT / f"{name}.npz", matrix)
        meta[name] = expected
        print(name, matrix.shape, matrix.nnz, flush=True)
    (ROOT / "graph.json").write_text(json.dumps(meta))
