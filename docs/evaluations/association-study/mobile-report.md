# Precomputed associations for a mobile guesser

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-19-treats-mobile | 3 · Deep | Interpretation pipeline | complete | $0 | $0 |

On 7,703 public-board replays, intended recall reached 74.71% with the combined method. Replacing missing rows with direct Gemini reduced it to 74.41%.

**Recommendation:** Try the local comparison privately. Keep passing separate and review source rights before distribution. The increment above the directional-only variant was inconclusive.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Provider calls $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | Verify prefix-cached inference and compare directional and overlap features on recorded clues., 0 provider calls | Exact | Directional, high variance | Local computation $0 | $0 | $0 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | Hold out both opening and clue partitions, replay 7,474 covered queries in Node and verify the packed card order., 0 provider calls | Exact | Comparative within the frozen domain | Local computation $0 | $0 | $0 | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | ✅ Complete |
| 4 · Promotion | Prospective blinded human play would require an independently reviewed protocol. No new human responses or publishing permission. | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | 🟠 Blocked: pricing |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is Two embedding models, links and Qwen minus Centered Gemini 768. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 💵 Cost | New paid inference | L2 | L3 | $0 | $0 | $0 | Unavailable | measured |
| 🎯 Task quality | Target recall | L2 | L3 | 0.7025 | 0.7471 | 🟢 0.0446 | 95% CI [0.0351, 0.0548] | measured |
| 🎯 Task quality | Multi-target recall | L2 | L3 | 0.6226 | 0.6599 | 🟢 0.0373 | 95% CI [0.0259, 0.0493] | measured |
| 🎯 Task quality | First guess agreement | L2 | L3 | 0.6487 | 0.6929 | 🟢 0.0442 | 95% CI [0.0345, 0.0543] | measured |
| 🎯 Task quality | Black card exposure | L2 | L3 | 0.0548 | 0.047 | 🟢 -0.0078 | 95% CI [-0.0123, -0.0037] | measured |
| 🎯 Task quality | With uncached fallback | L2 | L3 | 0.7025 | 0.7441 | 🟢 0.0416 | 95% CI [0.0321, 0.0516] | measured |
| 🛡️ Reliability | Full clue support | L2 | L3 | 0.9213 | 0.9213 | 0 | Unavailable | measured |
| 🎲 Generation stability | Rank replay | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| ⚡ Latency | medianUs | L2 | L3 | 3.5 µs | 3.5 µs | 0 µs | Unavailable | measured |
| ⚡ Latency | p95Us | L2 | L3 | 5.58 µs | 5.04 µs | 🟢 -0.541 µs | Unavailable | measured |
| 👥 Human alignment | Human alignment | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| New paid inference | No paid requests in this stage. Previously cached artifacts retain their original costs. |
| Target recall | Mean intended fraction at target count. |
| Multi-target recall | Same fraction on 1,491 turns with at least two targets. |
| First guess agreement | First predicted word matches the recorded first pick on 7,625 turns with a pick. |
| Black card exposure | At least one black card among the first N. No stopping. |
| With uncached fallback | Use direct Gemini on 606 missing rows and table-equivalent ordering on cached clues, across 25 fits. |
| Full clue support | Fraction of English Core test turns with a row in the 30k vocabulary before fallback. |
| Rank replay | Ordered top-N matches in the reader on 7,474 covered Core and Strategy queries. Both board orders matched. |
| medianUs | Warmed in-memory Node lookup only. Excludes parsing, network, decompression and rendering. |
| p95Us | Warmed in-memory Node lookup only. Excludes parsing, network, decompression and rendering. |
| Human alignment | Blinded human judgments recorded with their evidence split and eligibility. |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `71ae4a5503b39e14c2ae5330bf8373669e4797d2db2696314afdfab230eb9e86` |
| 🧪 Candidate configuration | `5a800aaa6ae99d2d81a2e3ce1540f1516c204e49b21f1946c3e836eb47b2528b` |
| 🧰 Test configuration | `b9489de52d0995b3dd2a20923c7f4b0f0968d4d4f406c9e0b85b0f7addd80085` |
| 🔗 Comparison control | `c5f0b2979da06a41e236db1d9b1396fb2a1fa569ce62909fe5cfae5e2ca6e64e` |
| 💳 Budget approval scope | `b52173e1c20ee7c4bc005bfd7eedb553dbbcb22acdb83430dcf83b8943ee0506` |

### 📌 Baseline configuration

```json
{
  "model": {
    "centering": 30000,
    "id": "gemini"
  }
}
```

### 🧪 Candidate configuration

```json
{
  "model": {
    "id": "mobile",
    "model": [
      [
        "gemini_cos",
        "gemma_cos",
        "conceptnet",
        "conceptnetShared",
        "edinburgh",
        "reverse",
        "edinburghShared",
        "compound",
        "florida",
        "floridaReverse",
        "floridaShared",
        "freeForward",
        "freePrior",
        "freeReverse",
        "linkForward",
        "linkPrior",
        "linkReverse",
        "freeOverlap",
        "linkOverlap"
      ],
      "gemini"
    ],
    "residual": 16,
    "step": 0.05
  }
}
```

### 🧰 Test configuration

```json
{
  "context": {
    "code": {
      "association-tokens.py": "866979501e9ba2edb21eda3caaebe13afe4e61479f51aedb1ad6c1cf4c6cfc00",
      "interpretation.py": "526c50ab23a811f8a65b93584a141efa51dc9b713cb7717f7c7da21c5bc8f89b",
      "mobile_associations.py": "86c63d095782c2315646a8ef8af6793ce527bd9f2146e5a5902b8966c8ecce44",
      "public_features.py": "9f6e4a71dde2d6da5a5ef586f951842715e54dcb084719e562671a9045a38d6b",
      "residual.py": "c9030b2ba4c2191ae7a5a88c740a11fccd6dafcbe3b71cdbe5b4799e72a6328b"
    },
    "crossfit": "crossed initial board and family holdout in 25 fits. Reused research turns. Table on the original split.",
    "format": "one 9-bit permutation per English Core clue",
    "hypotheses": {
      "fullWords": [
        [
          "gemini_cos",
          "conceptnet",
          "conceptnetShared",
          "edinburgh",
          "reverse",
          "edinburghShared",
          "compound",
          "florida",
          "floridaReverse",
          "floridaShared",
          "lmForward",
          "lmReverse",
          "lmPrior",
          "lmNormalized",
          "lmReverseNormalized"
        ],
        "gemini"
      ],
      "links16": [
        [
          "gemini_cos",
          "conceptnet",
          "conceptnetShared",
          "edinburgh",
          "reverse",
          "edinburghShared",
          "compound"
        ],
        "gemini"
      ],
      "local": [
        [
          "gemma_cos",
          "conceptnet",
          "conceptnetShared",
          "edinburgh",
          "reverse",
          "edinburghShared",
          "compound",
          "florida",
          "floridaReverse",
          "floridaShared",
          "freeForward",
          "freePrior",
          "freeReverse",
          "linkForward",
          "linkPrior",
          "linkReverse",
          "freeOverlap",
          "linkOverlap"
        ],
        "gemma"
      ],
      "localLinks16": [
        [
          "gemma_cos",
          "conceptnet",
          "conceptnetShared",
          "edinburgh",
          "reverse",
          "edinburghShared",
          "compound"
        ],
        "gemma"
      ],
      "mobile": [
        [
          "gemini_cos",
          "gemma_cos",
          "conceptnet",
          "conceptnetShared",
          "edinburgh",
          "reverse",
          "edinburghShared",
          "compound",
          "florida",
          "floridaReverse",
          "floridaShared",
          "freeForward",
          "freePrior",
          "freeReverse",
          "linkForward",
          "linkPrior",
          "linkReverse",
          "freeOverlap",
          "linkOverlap"
        ],
        "gemini"
      ],
      "nextToken": [
        [
          "gemini_cos",
          "gemma_cos",
          "conceptnet",
          "conceptnetShared",
          "edinburgh",
          "reverse",
          "edinburghShared",
          "compound",
          "florida",
          "floridaReverse",
          "floridaShared",
          "freeForward",
          "freePrior",
          "freeReverse",
          "linkForward",
          "linkPrior",
          "linkReverse"
        ],
        "gemini"
      ],
      "tokenOnly": [
        [
          "conceptnet",
          "conceptnetShared",
          "edinburgh",
          "reverse",
          "edinburghShared",
          "compound",
          "florida",
          "floridaReverse",
          "floridaShared",
          "freeForward",
          "freePrior",
          "freeReverse",
          "linkForward",
          "linkPrior",
          "linkReverse",
          "freeOverlap",
          "linkOverlap"
        ],
        null
      ],
      "twoModels": [
        [
          "gemini_cos",
          "gemma_cos",
          "conceptnet",
          "conceptnetShared",
          "edinburgh",
          "reverse",
          "edinburghShared",
          "compound",
          "florida",
          "floridaReverse",
          "floridaShared"
        ],
        "gemini"
      ]
    },
    "input": "024a60e98f3128c315e32d9511ca3c083cf64a3cc8b3f917befe175fa22577d6",
    "locale": "en",
    "models": "Gemini Embedding 2 and EmbeddingGemma 2, both 768, Qwen3 8B MLX 4-bit",
    "noise": "none",
    "prompts": {
      "free": {
        "answer": "Associated word:",
        "batch": 96,
        "cardCount": 738,
        "checkpoint": "545dc4251c05440727734bcd94334791f6ab0192",
        "code": "866979501e9ba2edb21eda3caaebe13afe4e61479f51aedb1ad6c1cf4c6cfc00",
        "common": 42,
        "cueCount": 30475,
        "hash": "2e3f74c0f4d364d252e68edb0a2b73c004b74049941ba29c383a1621cb4cfa4e",
        "inputs": "024a60e98f3128c315e32d9511ca3c083cf64a3cc8b3f917befe175fa22577d6",
        "maxProbeError": null,
        "peakGB": 6.185,
        "question": "Play a free association game. I give you a cue. Respond with the first single English word that comes to mind. Consider familiar phrases, objects and cultural associations. Use lowercase.\nCue: ",
        "seconds": 278.914,
        "singleTokenVocabulary": 16554,
        "topK": 256
      },
      "link": {
        "answer": "Target:",
        "batch": 96,
        "cardCount": 738,
        "checkpoint": "545dc4251c05440727734bcd94334791f6ab0192",
        "code": "866979501e9ba2edb21eda3caaebe13afe4e61479f51aedb1ad6c1cf4c6cfc00",
        "common": 46,
        "cueCount": 30475,
        "hash": "056fb7d05e9645c6d614b637e3ab1d570bb1f97119d125597433d28429d39f89",
        "inputs": "024a60e98f3128c315e32d9511ca3c083cf64a3cc8b3f917befe175fa22577d6",
        "maxProbeError": null,
        "peakGB": 6.221,
        "question": "In a word guessing game, a teammate gave the following clue. Name a likely target noun. Think of idioms, compounds, cultural references, and everyday contexts. Give just the one lowercase word.\nClue: ",
        "seconds": 262.904,
        "singleTokenVocabulary": 16554,
        "topK": 256
      }
    },
    "provider": null,
    "retries": 0,
    "roles": [
      "public clues",
      "Pet"
    ],
    "table": {
      "direct": {
        "hash": "413546eb3977a30d1df1d12741928aaec0d5a325c904bec16e3b85ead5ebae5c",
        "otherRankChanges": 0,
        "prefixesCompared": 7474,
        "size": 13500000
      },
      "local": {
        "hash": "3fe00390f8d6d964e9f07d7edc6a5868013a7113c3873f55f77c2a42d38fdc98",
        "otherRankChanges": 0,
        "prefixesCompared": 7474,
        "size": 13500000
      },
      "lookup": {
        "hash": "095397db3efba4b107963edaa14d5593f2b4388fedf71eaf1741eb52cf4ac41b",
        "size": 317936
      },
      "mobile": {
        "hash": "f8a0f69598bce6e1c9576980c8fbf29320d72da9464fce542c4348752734036f",
        "otherRankChanges": 0,
        "prefixesCompared": 7474,
        "size": 13500000
      }
    },
    "tokenLimits": null,
    "transport": "Local file replay"
  },
  "domain": "Treats English research",
  "fixtures": {
    "identity": "024a60e98f3128c315e32d9511ca3c083cf64a3cc8b3f917befe175fa22577d6",
    "split": "crossed-confirmation",
    "turns": 7703,
    "visible": "All remaining words. Lexical ties."
  },
  "outcomeContract": "Local replay and simulation only. No human promotion evidence.",
  "requiredContextDimensions": [
    "transport",
    "roles",
    "models",
    "input",
    "hypotheses",
    "code",
    "table",
    "prompts",
    "format",
    "crossfit",
    "retries",
    "provider",
    "tokenLimits",
    "locale",
    "noise"
  ],
  "scoring": {
    "contract": "Mean target fraction at intended count. Clue-family bootstrap with 5000 draws. First guess excludes missing choices. Binary support and timing use a separate fixed model."
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| Crossed comparisons | `docs/evaluations/association-study/mobile-signals.json` | Unavailable |
| Orders and truncation checks | `docs/evaluations/association-study/mobile-pack.json` | Unavailable |
| In-memory decoding | `docs/evaluations/association-study/mobile-node.json` | Unavailable |
| Independent BGE projection controls | `docs/evaluations/association-study/unknown-clues.json` | Unavailable |
| Stopped grade experiment | `docs/evaluations/association-study/grade-screen.json` | Unavailable |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
