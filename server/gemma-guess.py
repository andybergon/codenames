"""Private text-only EmbeddingGemma worker. Only public words and clues enter."""
import json
import sys
from pathlib import Path

import numpy as np
import torch
from sentence_transformers import SentenceTransformer

MODEL = "google/embeddinggemma-2"
REVISION = "f9972ac22e696a105c482202646979e33e4b5a1e"
root = Path(".cache/embedding-experiments/gemma2")
manifest = json.loads((root / "index/manifest.json").read_text())
metadata = json.loads((root / "vector-metadata.json").read_text())
mean = np.array(manifest["centering"]["mean"], dtype=np.float32)
if (manifest["model"] != MODEL or metadata["revision"] != REVISION or
        mean.shape != (768,) or not np.isfinite(mean).all()):
    raise ValueError("Incompatible Gemma center")

torch.set_num_threads(4)
encoder = SentenceTransformer(
    MODEL, revision=REVISION, local_files_only=True,
    device="mps" if torch.backends.mps.is_available() else "cpu",
    config_kwargs={"vision_config": None, "audio_config": None},
)


def vectors(words):
    rows = encoder.encode(
        [word.lower() for word in words], prompt_name="SentenceSimilarity",
        normalize_embeddings=True, show_progress_bar=False,
    ).astype(np.float32)
    rows /= np.linalg.norm(rows, axis=1, keepdims=True)
    rows -= mean
    return rows / np.linalg.norm(rows, axis=1, keepdims=True)


print(json.dumps("ready"), flush=True)
for line in sys.stdin:
    request = json.loads(line)
    cards = vectors(request["words"])
    clues = vectors(request["clues"])
    print(json.dumps((clues @ cards.T).tolist(), allow_nan=False), flush=True)
