# Data licenses and attribution

## Princeton WordNet concept data

The English operative concept bridge uses Princeton WordNet 3.0 sense definitions generated into `public/data/concepts/`. The checked data covers 56,118 of 100,000 selectable English clues and 792 of 800 English board terms, removes usage examples, and keeps at most six ordered definitions per lemma. Terms without an entry retain direct embedding ranking.

- **Source:** Princeton WordNet 3.0
- **Archive SHA-256:** `cbda5ea6eef7f36a97a43d4a75f85e07fccbb4f23657d27b4ccbc93e2646ab59`
- **License:** [WordNet 3.0](../public/data/concepts/LICENSE.md)
- **Refresh:** `WORDNET_ARCHIVE=<path>/wordnet.zip npm run generate:concepts`

The runtime lazily loads the board dictionary and one of 256 deterministic FNV-1a hash shards for the clue. It does not call a hosted knowledge graph or send clue and board data to a paid model.

## Operative reranker benchmark

The non-production local sweep uses pinned quantized artifacts that stay in local caches and are never loaded by Play:

- `Xenova/ms-marco-MiniLM-L-6-v2` at `a09144355adeed5f58c8ed011d209bf8ee5a1fec`, Apache-2.0 upstream.
- `mixedbread-ai/mxbai-rerank-xsmall-v1` at `b5c6e9da73abc3711f593f705371cdbe9e0fe422`, Apache-2.0.
- `Xenova/bge-reranker-base` at `280bcc27a84e0b898c251e06fddb25171bd9b101`, MIT upstream.
- `onnx-community/bge-reranker-v2-m3-ONNX` at `6f5ff65298512715a1e669753bc754d2bc8f367b`, Apache-2.0 upstream.
- `onnx-community/gte-multilingual-reranker-base` at `ee64367e35a2db0da46bb6497e13a18f8bd585cb`, Apache-2.0 upstream.

The fixed comparison also runs `jinaai/jina-reranker-v3-mlx` at `1d19fe38ae4e6658221479747c1152d6136dd6ab`. Its CC BY-NC 4.0 license blocks production use. The checked reports retain only aggregate human metrics, original project fixtures, model metadata, size, latency, memory, and capped hosted usage. Human dataset rows and model weights remain local.

## Italian Train and Play beta

### Board words

`it:extended-v1` is original project data authored in [`scripts/italian/extended-words.txt`](../scripts/italian/extended-words.txt). Its word selection is dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) and is not copied from, translated from, or aligned to an official Codenames list.

The generator validates 800 unique Unicode-letter words and records the source SHA-256 in [`src/generated/italian-word-data.js`](../src/generated/italian-word-data.js).

### Clue corpus

- **Source:** Leipzig Corpora Collection, Italian News 2024 100K
- **Provider:** Leipzig University, Department of Computer Science
- **Download:** `https://downloads.wortschatz-leipzig.de/corpora/ita_news_2024_100K.tar.gz`
- **Archive SHA-256:** `669acde110a865bbdcd974ccff6838461ed3aff9106a9a743bde22153e6b7a6c`
- **License:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- **Terms:** [Leipzig Corpora Collection usage terms](https://www.wortschatz.uni-leipzig.de/en/usage)

The project extracts lowercase single-word frequency rows, removes function words and invalid forms, prioritizes the original board pool as game-friendly clue seeds, and builds a 30,000-candidate centering corpus. The checked shards through 3,000, 10,000 and 30,000 clues contain transformed words, frequencies and quantized embeddings. The source archive is cached locally and is not checked into the repository.

### Embedding model

- **Model artifact:** `Xenova/multilingual-e5-small`
- **Revision:** `761b726dd34fb83930e26aab4e9ac3899aa1fa78`
- **q8 model SHA-256:** `f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193`
- **License:** MIT
- **Upstream model:** [intfloat/multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small)

Both clue candidates and board terms use the model's symmetric `query: ` task prefix. Model weights load from Hugging Face into the browser cache and are not checked into this repository.

### Italian associations

`associations-v1.json` uses the same attributed Leipzig corpus and original 800 cards. The generator keeps 30,000 filtered terms in index order and stores 24 quantized links per term for the guesser. It also stores 16 links per term for the Owner over the first 10,000 terms. [The Owner supplement](clue-engine.md#italian) covers the last 20,000 terms with 16 aggregate card scores for each of the two selected strategies. Only clue generation at 30k requests it.

The original scores combine E5, EmbeddingGemma 2 and the fixed guesser. The revised scores also combine evidence from translated words, generated associates, isolated model ratings and agreement with the original 10k. Only the resulting quantized links ship. The supplement contains no glosses, prompts, judgments, raw responses, fitted models, player records, Padova norms or English Small World of Words data.

Offline inputs include [EmbeddingGemma 2](https://huggingface.co/google/embeddinggemma-2/tree/f9972ac22e696a105c482202646979e33e4b5a1e), [multilingual MPNet](https://huggingface.co/sentence-transformers/paraphrase-multilingual-mpnet-base-v2/tree/4328cf26390c98c5e3c738b4460a05b95f4911f5) and [Qwen3 8B, MLX 4-bit](https://huggingface.co/mlx-community/Qwen3-8B-4bit/tree/545dc4251c05440727734bcd94334791f6ab0192). The model cards list Apache 2.0. The table contains terms and scores only. The study keeps model weights, intermediate outputs, English private packs, human response data and game records out of this asset. See the [evaluation and build instructions](evaluations/language-study/README.md).

### Italian evaluation data

The [offline strategy study](evaluations/language-study/italian-plus/README.md) uses the [Padova association norms](https://www.rivisteweb.it/doi/10.1421/1223) and [university workbooks](https://www.dpss.unipd.it/sites/dpss.unipd.it/files/associations.zip) for an experimental link table. It separately tests interpretation on [GhigliottinAI](https://huggingface.co/datasets/sapienzanlp/ghigliottinai). These sources do not enter the app or its downloadable data. Keep the original data, derived tables, fitted weights and individual responses in the ignored study cache. Public distribution of the experimental data has not been cleared.

The [extra-word study](../scripts/language-study/italian-quality/README.md) uses isolated model-generated glosses, Italian associates and ratings for offline comparisons. Its English ablation uses the existing private Small World of Words association file. Keep the lexical records, source tables and model outputs in the ignored research cache. The study left `associations-v1.json` and the 800 Italian cards unchanged. For the extra 20,000 clues, `owners-30k-v1.bin` ships only quantized aggregate links for the original and revised strategies. Neither uses the English Small World of Words data.

## Official Italian vocabulary

No official Italian Codenames word list is included. The preset remains unavailable until Cranio Creations or Czech Games Edition supplies the current list with written permission for public redistribution and generated embedding indexes.
