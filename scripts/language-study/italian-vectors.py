"""Rebuild private Italian condition matrices from the frozen 10k bank."""
import hashlib
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import torch
from sentence_transformers import SentenceTransformer

DIR = Path(".cache/treats-language/it")
INDEX = Path("public/data/model-lab/it/multilingual-e5-small")
MODELS = {
    "gemma": ("google/embeddinggemma-2", "f9972ac22e696a105c482202646979e33e4b5a1e", "task: sentence similarity | query: "),
    "qwen": ("Qwen/Qwen3-Embedding-0.6B", "97b0c614be4d77ee51c0cef4e5f07c00f9eb65b3", "Instruct: Retrieve words with the same or related meaning.\nQuery: "),
    "mpnet": ("sentence-transformers/paraphrase-multilingual-mpnet-base-v2", "4328cf26390c98c5e3c738b4460a05b95f4911f5", ""),
    "labse": ("sentence-transformers/LaBSE", "836121a0533e5664b21c7aacc5d22951f2b8b25b", ""),
    "bge3": ("BAAI/bge-m3", "5617a9f61b028005a4858fdac845db406aefb181", ""),
    "use": ("sentence-transformers/distiluse-base-multilingual-cased-v2", "bfe45d0732ca50787611c0fe107ba278c7f3f889", ""),
    "itbert": ("nickprock/sentence-bert-base-italian-xxl-uncased", "57f063ec6956120742337470a0d279b8ebf8fd2a", ""),
}


def corpus():
    m = json.loads((INDEX / "manifest.json").read_text())
    words = [w for s in m["shards"] if s["end"] <= 10000
             for w in json.loads((INDEX / s["file"]).read_text())["clues"]]
    assert len(set(words)) == len(words) == 10000
    return words


def main(name):
    DIR.mkdir(exist_ok=True, parents=True)
    pivot = name.endswith("-en")
    associated = name.endswith("-assoc")
    extension = name.endswith("-extra")
    key = name.removesuffix("-en").removesuffix("-extra").removesuffix("-assoc")
    model, rev, prefix = MODELS[key]
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    torch.set_num_threads(3)
    kwargs = {"config_kwargs": {"vision_config": None, "audio_config": None}} if key == "gemma" else {}
    encoder = SentenceTransformer(model, revision=rev, device=device, **kwargs)
    if key == "gemma":
        assert encoder.prompts["SentenceSimilarity"] == prefix
    print(name, rev, device, flush=True)

    def embed(texts):
        x = encoder.encode(texts, prompt=prefix, batch_size=96, normalize_embeddings=True,
                           show_progress_bar=False).astype("<f4")
        n = np.linalg.norm(x, axis=1, keepdims=True)
        assert np.isfinite(x).all() and np.allclose(n, 1, atol=.01)
        return x / n
    a, b, c, d = embed(["cane", "gatto", "elicottero", "cane"])
    print("Preflight", a @ b, a @ c, a @ d)
    assert a @ d > .999 and a @ b > a @ c
    words = corpus()
    if extension:
        extended = json.loads(Path(".cache/italian/vocabulary.json").read_text())
        assert extended[:len(words)] == words and len(extended) == 30_000 and len(set(extended)) == len(extended)
        words = extended[len(words):]
    sha = lambda data: hashlib.sha256(data).hexdigest()
    vocab = sha("\n".join(words).encode())
    if pivot or associated:
        source = "associates.json" if associated else "translation.json"
        translations = json.loads((DIR / source).read_text())
        assert translations["terms"] == vocab
        rows = translations["pivot"]
        words = [", ".join(row) or word for word, row in zip(words, rows, strict=True)] if associated else rows
    start = time.monotonic()
    x = embed(words)
    duration = time.monotonic() - start
    assert len(x) == len(words)
    meta = dict(model=model, revision=rev, prompt=prefix, dimensions=x.shape[1], terms=len(words),
                seconds=duration, corpus=vocab, vectors=sha(x.tobytes()))
    if pivot or associated:
        meta["pivot"] = sha("\n".join(words).encode())
    tmp = DIR / f"{name}.part"
    x.tofile(tmp)
    os.replace(tmp, DIR / f"{name}.f32")
    (DIR / f"{name}.json").write_text(json.dumps(meta, indent=2))
    if key in ("bge3", "use", "itbert"):
        from italian_evidence import matrix
        matrix(key).astype("<f4").tofile(DIR / f"matrix-{key}.bin")
    print(meta)


if __name__ == "__main__":
    main(sys.argv[1])
