"""Generate features on public word pairs. No board role or example label is an input."""
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy import sparse
from scipy.special import logsumexp

from association_graph import pair_features
from public_board import ROOT, Study, TERMS, DATA, digest, vectors

N = 30000
MODELS = {"gemini": "gemini2", "gemma": "gemma2", "bge": "bge-small",
          "mini": "minilm-l12", "voyage": "voyage-4-large-1024-expanded"}


def public_pairs(p):
    flat = np.broadcast_to(p.clues[:, None], p.mask.shape)[p.mask] * len(TERMS) + p.cards[p.mask]
    unique, expand = np.unique(flat, return_inverse=True)
    return unique // len(TERMS), unique % len(TERMS), expand


def paired(a, b):
    out = np.empty(len(a), dtype="f")
    for start in range(0, len(out), 2048):
        s = slice(start, start+2048)
        out[s] = np.einsum("nd,nd->n", a[s], b[s])
    return out


def geometry(v, clues, cards):
    """Estimate competing associations using the fixed 30k reference bank only."""
    indices, lookup = np.unique(np.r_[cards, clues], return_inverse=True)
    row, col = lookup.reshape(2, -1)
    direct = paired(v[clues], v[cards])
    largest = np.empty((len(indices), 50), int)
    nearest = np.empty(largest.shape, "f")
    spread, logmass = np.zeros((2, len(indices)), "f")
    rank = np.zeros(len(clues), "f")
    by_card = np.argsort(row)
    starts = np.searchsorted(row[by_card], np.arange(len(indices)+1))
    for offset in range(0, len(indices), 128):
        sl = slice(offset, offset+128)
        bank = v[indices[sl]] @ v[:N].T
        local = np.flatnonzero(indices[sl] < N)
        bank[local, indices[sl][local]] = 0
        spread[sl] = np.std(bank, axis=1)
        logmass[sl] = logsumexp(bank*30, axis=1) / 30
        top = np.argpartition(-bank, 49, axis=1)[:, :50]
        largest[sl] = top
        nearest[sl] = np.take_along_axis(bank, top, axis=1)
        for i in range(len(bank)):
            j = i + offset
            pairs = by_card[starts[j]:starts[j+1]]
            if len(pairs):
                # Count the bank entries strictly above the query. A small
                # allowance avoids counting the query twice after float rounding.
                rank[pairs] = N - np.searchsorted(np.sort(bank[i]), direct[pairs]+1e-6, side="right")
    knn = sparse.csr_matrix((np.ones(largest.size, "f"), (np.arange(len(indices)).repeat(50),
                                                          largest.ravel())), shape=(len(indices), N))
    common = knn[row].multiply(knn[col]).sum(axis=1).A1
    features = {"cos": direct, "rms": direct/spread[row], "inverse": -np.log(1+rank),
                "smooth": -np.log(20+rank), "density": nearest[row].mean(1),
                "mass": logmass[row], "shared": np.sqrt(common/50)}
    # Nonlinear, single-intermediate links. The candidate must be close to the
    # clue and also to the card. Do not allow a self edge to stand in for a bridge.
    bridge = np.zeros(len(clues), "f")
    for offset in range(0, len(indices), 128):
        nearest_cards = indices[offset:offset+128]
        involved = np.flatnonzero((row >= offset) & (row < offset+len(nearest_cards)))
        if not len(involved):
            continue
        lookup = v[nearest_cards] @ v[:N].T
        anchors = largest[col[involved]]
        links = lookup[(row[involved]-offset)[:, None], anchors]
        links[anchors == cards[involved, None]] = -1
        bridge[involved] = np.minimum(links, nearest[col[involved]]).max(1)
    features["bridge"] = bridge
    eigen, axes = np.linalg.eigh((v[:N].T @ v[:N]).astype(float)/N)
    for alpha in (-.5, -.25, .25, .5):
        w = (v @ axes.astype("f")) * np.maximum(eigen, 1e-8).astype("f")**(alpha/2)
        w /= np.linalg.norm(w, axis=1, keepdims=True)
        features[f"spectral{alpha}"] = paired(w[clues], w[cards])
    return features


def build(p):
    clues, cards, expand = public_pairs(p)
    features = pair_features(clues, cards)
    hashes = {}
    for key, name in MODELS.items():
        v = vectors(name)
        hashes[name] = hashlib.sha256(v).hexdigest()
        if key in ("gemini", "gemma"):
            values = geometry(v, clues, cards)
        else:
            values = {"cos": paired(v[clues], v[cards])}
        features.update({key+"_"+k: val for k, val in values.items()})
        print(name, len(features), flush=True)
    for key, value in features.items():
        assert value.shape == clues.shape and np.isfinite(value).all()
    return features, hashes


def expand_features(p, features):
    _, _, indices = public_pairs(p)
    out = {}
    for name in features:
        values = np.zeros(p.mask.shape, "f")
        values[p.mask] = features[name][indices]
        out[name] = values
    return out


def signature(p):
    return hashlib.sha256(p.clues.tobytes() + p.cards.tobytes() + p.mask.tobytes()).hexdigest()


def read_features(p):
    meta = json.loads((ROOT / "features.json").read_text())
    assert meta["public"] == signature(p) and meta["terms"] == DATA["inputHash"]
    assert meta["code"] == digest(__file__) and meta["graph"] == digest(Path(__file__).with_name("association_graph.py"))
    assert meta["sha256"] == digest(ROOT / "features.npz")
    with np.load(ROOT / "features.npz") as archive:
        return expand_features(p, archive)


if __name__ == "__main__":
    public = Study().public
    result, hashes = build(public)
    np.savez(ROOT / "features.npz", **result)
    meta = {"public": signature(public), "terms": DATA["inputHash"], "vectors": hashes,
            "code": digest(__file__), "graph": digest(Path(__file__).with_name("association_graph.py")),
            "sha256": digest(ROOT / "features.npz")}
    (ROOT / "features.json").write_text(json.dumps(meta))
