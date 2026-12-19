"""Generate local, symmetric text vectors for the external candidate harness."""
import json
import time
from pathlib import Path

import numpy as np
import torch
from sentence_transformers import SentenceTransformer

ROOT = Path(".cache/embedding-experiments/gemma2")
MODEL = "google/embeddinggemma-2"
REVISION = "f9972ac22e696a105c482202646979e33e4b5a1e"
data = json.loads((ROOT / "terms.json").read_text())
device = "mps" if torch.backends.mps.is_available() else "cpu"
torch.set_num_threads(4)
encoder = SentenceTransformer(MODEL, revision=REVISION, device=device,
    config_kwargs={"vision_config": None, "audio_config": None})
assert encoder.prompts["SentenceSimilarity"] == "task: sentence similarity | query: "


def embed(terms):
    out = encoder.encode(terms, batch_size=128, prompt_name="SentenceSimilarity",
                         normalize_embeddings=True, show_progress_bar=False)
    assert out.shape == (len(terms), 768) and np.isfinite(out).all()
    out = out.astype("<f4")
    norms = np.linalg.norm(out, axis=1, keepdims=True)
    print("Norm range", norms.min(), norms.max(), flush=True)
    assert np.allclose(norms, 1, atol=.01)
    return out / norms


if __name__ == "__main__":
    a, b, c, d = embed(["piano", "music", "volcano", "piano"])
    assert a @ d > .999 and a @ b > a @ c
    print("Preflight", device, a @ b, a @ c, a @ d, flush=True)
    terms = data["terms"]
    start = time.monotonic()
    vectors = embed(terms)
    elapsed = time.monotonic() - start
    (ROOT / "vectors").mkdir(exist_ok=True)
    vectors.tofile(ROOT / "vectors" / f"0-{len(terms)}.f32")
    meta = dict(model=MODEL, revision=REVISION, provider="local", dimensions=768,
                runtime=f"sentence-transformers {device} SentenceSimilarity", cost=None,
                inputHash=data["inputHash"], seconds=elapsed, terms=len(terms))
    (ROOT / "vector-metadata.json").write_text(json.dumps(meta, indent=2))
    print(meta)
