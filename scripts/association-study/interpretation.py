"""Fit and screen clue interpretation policies. Tuning never reads confirmation results."""
import argparse
import json

import numpy as np
from scipy.optimize import minimize
from scipy.special import logsumexp, softmax

from public_board import Study, CC, ROOT, average, digest
from public_features import read_features, expand_features, signature

LINKS = ["conceptnet", "conceptnetShared", "edinburgh", "reverse", "edinburghShared", "compound"]
FLORIDA = ["florida", "floridaReverse", "floridaShared"]
GOOGLE = ["gemini_cos", "gemma_cos"]
GEOMETRY = ["gemini_spectral-0.25", "gemini_rms", "gemini_density", "gemini_smooth", "gemini_bridge"]
LM = ["lmForward", "lmReverse", "lmPrior", "lmNormalized", "lmReverseNormalized"]


def fit(feature_list, features, mask, rows, labels, ridge=20):
    """Regularized listwise regression, one unit of weight per board.

    Multiple intended words share target probability. When modeling first picks,
    each valid observed choice contributes to the empirical distribution.
    """
    live = rows & (labels.sum(axis=1) > 0)
    y = labels[live].astype(float)
    y /= y.sum(1, keepdims=True)
    visible = mask[live]
    x = np.stack([features[name][live] for name in feature_list], axis=-1).astype(float)
    scale = np.maximum(1e-6, x[visible].std(0))
    x /= scale
    def loss(beta):
        logits = np.einsum("ijk,k->ij", x, beta)
        log_z = logsumexp(np.where(visible, logits, -np.inf), axis=1, keepdims=True)
        objective = (y*(log_z-logits)).sum()+.5*ridge*(beta @ beta)
        residual = np.where(visible, np.exp(np.minimum(0, logits-log_z)), 0) - y
        return objective, np.einsum("ij,ijk->k", residual, x) + ridge*beta
    result = minimize(loss, np.zeros(len(feature_list)), jac=True, method="L-BFGS-B", options={"maxiter":300})
    if not result.success:
        raise ValueError(result.message)
    return dict(zip(feature_list, (result.x/scale).tolist()))


def combine(f, params):
    return sum(f[name].astype(float)*weight for name, weight in params.items())


def load_lm(p):
    meta = json.loads((ROOT / "word-all.json").read_text())
    assert meta["inputs"] == signature(p) and meta["phase"] == "all"
    assert meta["file"] == digest(ROOT / "word-all.npz")
    with np.load(ROOT / "word-all.npz") as archive:
        return expand_features(p, archive)


def train(study, f, include_lm):
    p = study.public
    g, m = (f[k] for k in GOOGLE)
    training = study.splits["train"]
    configs = {
        "gemini": {"gemini_cos":1}, "gemma":{"gemma_cos":1}, "BGE":{"bge_cos":1},
        "Gemini + Gemma": {"gemini_cos":.5, "gemma_cos":.5},
        "Gemini + BGE": {"gemini_cos":.75, "bge_cos":.25},
        "Local RMS": {"gemma_rms":1},
        "RMS": {"gemini_rms":1}, "CSLS":{"gemini_cos":1, "gemini_density":-.5},
        "Inverse rank": {"gemini_cos":1, "gemini_smooth":.04},
        "Inverse mass": {"gemini_cos":1, "gemini_mass":-.5},
        "Shared neighbors": {"gemini_cos":1, "gemini_shared":.10},
        "Bottleneck": {"gemini_cos":1, "gemini_bridge":.30},
        "Diffuse": {"gemini_spectral0.25":1},
        "Whiten": {"gemini_spectral-0.25":1},
        "Strong whiten": {"gemini_spectral-0.5":1},
        "Compound": {"gemini_cos":1, "compound":.07},
    }
    groups = {
        "Single calibration": ["gemini_cos", *GEOMETRY],
        "Learned blend": GOOGLE,
        "Ensemble": [*GOOGLE, "bge_cos", "mini_cos", "voyage_cos"],
        "ConceptNet": ["gemini_cos", "conceptnet", "conceptnetShared"],
        "Edinburgh": ["gemini_cos", "edinburgh", "reverse", "edinburghShared"],
        "Local links": ["gemma_cos", *LINKS],
        "Cloud links": ["gemini_cos", *LINKS],
        "Florida": ["gemini_cos", *FLORIDA],
        "All links": ["gemini_cos", *LINKS, *FLORIDA],
        "Local all links": ["gemma_cos", *LINKS, *FLORIDA],
        "Associations": ["gemini_cos", "reverse", "floridaReverse", "compound"],
        "BGE links": ["bge_cos", *LINKS, *FLORIDA],
        "Single + links": ["gemini_cos", *GEOMETRY, *LINKS],
        "Blend + links": [*GOOGLE, *GEOMETRY, *LINKS],
        "All embeddings + links": [*GOOGLE, *GEOMETRY, "bge_cos", "mini_cos", "voyage_cos", *LINKS],
    }
    if include_lm:
        groups.update({"LM only":LM, "LM + Gemini":["gemini_cos", *LM],
                       "LM + links":["gemini_cos", *LINKS, *FLORIDA, *LM],
                       "LM + all":[*groups["All embeddings + links"], *LM]})
    for key, names in groups.items():
        configs[key] = fit(names, f, p.mask, training, study.targets)
    configs["Human choices"] = fit(groups["Blend + links"], f, p.mask, training, study.first)
    # Negative control with a separate permutation over each visible board.
    rng = np.random.default_rng(7461)
    shuffled = study.targets.copy()
    for i in np.flatnonzero(training):
        shuffled[i, p.mask[i]] = rng.permutation(shuffled[i, p.mask[i]])
    configs["Shuffled targets"] = fit(groups["Blend + links"], f, p.mask, training, shuffled)
    values = {k: combine(f, params) for k, params in configs.items()}
    for key, x in zip(GOOGLE, (g, m)):
        configs["temperature "+key] = fit([key], f, p.mask, training, study.first)
    values["Probability pool"] = sum(softmax(np.where(p.mask, combine(f, configs["temperature "+k]), -np.inf),axis=1) for k in GOOGLE)
    values["Rank fusion"] = sum(1/(3 + np.argsort(np.argsort(-np.where(p.mask, f[k], -np.inf), axis=1), axis=1)) for k in GOOGLE)
    return configs, values


def run(include_lm):
    study = Study()
    f = read_features(study.public)
    if include_lm:
        f.update(load_lm(study.public))
    configs, values = train(study, f, include_lm)
    split = study.splits["development"]
    records = {name: average(study.measures(v), split) for name, v in values.items()}
    for name in sorted(records, key=lambda k:-records[k]["recall"]):
        row = records[name]
        print(f"{name:28} {row['recall']:.4f}   {row['multi']:.4f}   {row['firstAgreement']:.4f}   {row['avoid']:.4f}")
    print({k:v for k,v in configs.items() if k.startswith("temperature")})
    (ROOT / ("screen-lm.json" if include_lm else "screen.json")).write_text(json.dumps(
        dict(development=records, params=configs, code=digest(__file__)), indent=2)+"\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--lm", action="store_true")
    run(parser.parse_args().lm)
