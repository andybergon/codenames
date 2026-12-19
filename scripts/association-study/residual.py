"""Low-rank contrastive correction learned only from the public-board training fold."""
import json
import numpy as np
from scipy.special import softmax

from public_board import Study, ROOT, average, score, vectors
from public_features import read_features
from interpretation import combine, fit


def projection(s, x, scores, target, keep=16):
    p = s.public
    idx = np.flatnonzero(s.splits["train"] & (target.sum(axis=1)>0))
    labels = target[idx]/target[idx].sum(1, keepdims=True)
    predicted = softmax(np.where(p.mask[idx], scores[idx], -np.inf), axis=1)
    # First gradient step of a bilinear correction. Rank truncation and
    # a fixed step length limit the capacity to memorize board vocabulary.
    residuals = labels-predicted
    pieces = []
    for sl in np.array_split(np.arange(len(idx)), 40):
        pieces.append(np.einsum("nk,nkd->nd", residuals[sl], x[p.cards[idx[sl]]]))
    delta = x[p.clues[idx]].T @ np.concatenate(pieces, axis=0)
    left, strength, right = np.linalg.svd(delta, full_matrices=False)
    lower = left[:, :keep]*strength[:keep]
    cov = np.cov(x[:30000].T)
    normalization = np.trace((lower.T @ cov @ lower) @ (right[:keep] @ cov @ right[:keep].T))
    return lower / np.sqrt(normalization), right[:keep].T


def residual(s, x, scores, target, keep=16):
    p = s.public
    left, right = projection(s, x, scores, target, keep)
    transformed = x @ left
    lookup = x @ right
    return np.einsum("nd,nkd->nk", transformed[p.clues], lookup[p.cards])


if __name__ == "__main__":
    s = Study()
    f = read_features(s.public)
    x = vectors("gemini2")
    numbers = {}
    params = json.loads((ROOT / "screen.json").read_text())["params"]
    for b in ["gemini", "Cloud links"]:
        for name, labels in (("targets", s.targets), ("guesses", s.first)):
            model = fit(list(params[b]), f, s.public.mask, s.splits["train"], labels)
            start = combine(f, model)
            update = residual(s, x, start, labels)
            for weight in [0, .05, .2, .5]:
                result = average(s.measures(start+weight*update),s.splits["development"])
                print(b, name, weight, result["recall"], result["firstAgreement"])
                numbers[f"{b} / {name} / {weight}"] = result
    (ROOT / "residual.json").write_text(json.dumps(numbers, indent=2)+"\n")
