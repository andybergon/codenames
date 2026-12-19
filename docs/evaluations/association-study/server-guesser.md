# BGE and Gemma reading BGE clues

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-19-server-guesser | 2 · Screen | Direct guesser embedding index | complete | $0 | $0 |

With the same 30k BGE Owner, Gemma recovered about half as many cards per turn as BGE in 20 games.

**Recommendation:** Keep BGE for bot clues. Test Gemma separately for human clues.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Provider calls $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | 20 paired smoke boards, 30k BGE Owner with each direct guesser, 0 provider calls | Exact | Directional, high variance | Local simulation $0 | $0 | $0 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | Repeat across additional boards only after a material change to transfer quality, 0 provider calls | Exact | Comparative within the frozen domain | Local simulation $0 | $0 | $0 | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | 🟠 Blocked: pricing |
| 4 · Promotion | Deep survivors x held-out fixtures x fresh generations x blinded human review | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | ⚪ Planning only |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is EmbeddingGemma 2 direct minus BGE direct. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 🛡️ Reliability | Completion | L2 | L2 | 100.0% | 100.0% | 0% | Unavailable | measured |
| ⚡ Latency | Latency | L2 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |
| 💵 Cost | Actual cost | L2 | L2 | $0 | $0 | $0 | Unavailable | measured |
| 🎲 Generation stability | Fresh top-choice / rank stability | L3 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |
| 👥 Human alignment | Human alignment | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |
| 🎮 Gameplay | Correct cards per turn | L2 | L2 | 1.73 | 0.8663 | 🔴 -0.8605 | 95% CI [-0.9542, -0.7671] | measured |
| 🎮 Gameplay | Turns per game | L2 | L2 | 9.15 | 16.45 | 7.3 | 95% CI [6.4, 8.2] | measured |
| 🎮 Gameplay | Opponent cards per game | L2 | L2 | 0 | 0.75 | 🔴 0.75 | 95% CI [0.4, 1.15] | measured |
| 🎮 Gameplay | Vegetables per game | L2 | L2 | 0 | 1.3 | 🔴 1.3 | 95% CI [0.8, 1.85] | measured |
| 🎮 Gameplay | Veterinarian losses per game | L2 | L2 | 0 | 0.05 | 🔴 0.05 | 95% CI [0, 0.15] | measured |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| Completion | Percent of games reaching a terminal state in the simulation limit. |
| Latency | End-to-end interactive move latency. |
| Actual cost | New provider spend on this local experiment. |
| Fresh top-choice / rank stability | Top-choice agreement and full-rank stability across newly generated reruns of the same frozen configuration. |
| Human alignment | Blinded human judgments recorded with their evidence split and eligibility. |
| Correct cards per turn | Correct cards per turn across 20 simulated games, aggregated over both teams. |
| Turns per game | Turns per game across 20 simulated games, aggregated over both teams. |
| Opponent cards per game | Opponent cards per game across 20 simulated games, aggregated over both teams. |
| Vegetables per game | Vegetables per game across 20 simulated games, aggregated over both teams. |
| Veterinarian losses per game | Veterinarian losses per game across 20 simulated games, aggregated over both teams. |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `a0476ea2049c5f61c78b962a32fae4705df1df42e0131af90dd2f80232120791` |
| 🧪 Candidate configuration | `03ace48c27b3458fce8ce019a94e6d534b501d908212d80177153e7dee5bd9f2` |
| 🧰 Test configuration | `765fe1b960fd24357ccf9dd4096d5fbba8b786db3ab8bdb95305554b012954fd` |
| 🔗 Comparison control | `2db2ad6acf0e5b3a215f9107217a00dfbdeefacb3cf862bad24cef7dac8065aa` |
| 💳 Budget approval scope | `2c37aa1123c1e9c740bd120c7a68d7fbb6bc5f0093fda09c665767386d76c512` |

### 📌 Baseline configuration

```json
{
  "model": {
    "auxiliaryAssets": [],
    "centeringMethod": "30000-clue-corpus-mean",
    "dimensions": 384,
    "directory": "public/data/model-lab/bge-small",
    "embeddingRuntime": "transformers",
    "id": "same",
    "manifestSha256": "df9997658cb028aac476db5291b03d2fb88a7923304036c651da7206968da8fb",
    "model": "Xenova/bge-small-en-v1.5",
    "provider": "local",
    "quantization": {
      "scale": 127,
      "type": "symmetric-int8"
    },
    "resolvedModelId": "bge-small",
    "revision": null,
    "selectedShards": [
      {
        "bytes": 1578554,
        "end": 3000,
        "file": "clues-0-3000.json",
        "sha256": "e1b5ada2077983a8a544e1542cfda072639904896c958f7223619ac09fae5fe9",
        "start": 0
      },
      {
        "bytes": 3689892,
        "end": 10000,
        "file": "clues-3000-10000.json",
        "sha256": "bcbb4440dbd82efcc22093348f4238b5998a783e0c4de8c35a4bacf19d497766",
        "start": 3000
      },
      {
        "bytes": 10552271,
        "end": 30000,
        "file": "clues-10000-30000.json",
        "sha256": "d10f3a629c61b33a0524b6d866125220c51d75ca5c9af983226cff4680767d82",
        "start": 10000
      }
    ],
    "taskPrefix": null
  }
}
```

### 🧪 Candidate configuration

```json
{
  "model": {
    "auxiliaryAssets": [
      {
        "bytes": 826387,
        "file": "board-vectors.json",
        "sha256": "cded5662aaab0546a778fe548963a13d54f0b6d5113a5b5fa05c4d516e27a08b"
      }
    ],
    "centeringMethod": "30000-available-clue-corpus-mean",
    "dimensions": 768,
    "directory": ".cache/embedding-experiments/gemma2/index",
    "embeddingRuntime": "precomputed",
    "id": "gemma2",
    "manifestSha256": "6ee89a94cb5db85cc1100e67deb46ff032998d7c5a317bf9ceb9ac369606139d",
    "model": "google/embeddinggemma-2",
    "provider": "local",
    "quantization": {
      "scale": 127,
      "type": "symmetric-int8"
    },
    "revision": null,
    "selectedShards": [
      {
        "bytes": 31180705,
        "end": 30000,
        "file": "clues-0-30000.json",
        "sha256": "3e193ea21dac228f1b11bedb81af227ae0c260056602f4d1b65dd77145d550d0",
        "start": 0
      }
    ],
    "taskPrefix": null
  }
}
```

### 🧰 Test configuration

```json
{
  "context": {
    "board": {
      "cardCount": 25,
      "generationSeed": {
        "deterministic": true,
        "firstBoardIndex": 0,
        "lastBoardIndex": 19,
        "scheme": "Eight bytes: ASCII CODE followed by a big-endian 1-based board index."
      },
      "language": "en",
      "order": "random",
      "wordContentSha256": "b2bdf45505d9a23da8f127923c62a33be570d9fc1646400ad8038a18e78ab9a2",
      "wordCount": 400,
      "wordReuseHistoryBoards": 0,
      "wordReusePolicy": "fully-random",
      "wordSet": "official"
    },
    "evidence": {
      "boardCount": 20,
      "boardOffset": 0,
      "heldOutProtocol": null,
      "split": "smoke",
      "splitRole": "tuning"
    },
    "fallback": "nearest legal single",
    "game": {
      "fallbackClue": {
        "enabled": true,
        "number": 1,
        "selection": "nearest-legal-indexed-clue-to-one-friendly-card"
      },
      "forcedProgressAfterConsecutivePasses": 2,
      "forcedProgressChoice": "highest-ranked-available-guess",
      "maxActionsPerGame": 100,
      "simulatedHumanSeat": {
        "role": "spymaster",
        "side": "blue"
      },
      "simulationContractVersion": 1,
      "startingSide": "blue"
    },
    "implementation": {
      "contentSha256": "1fd631a6c48b1c4fd7f145c271f5ee0e2a026ff6e11ed8ca8d003030e6f882c9",
      "files": [
        {
          "file": "src/board-share.js",
          "sha256": "c5760a235e45c17296f801e8b15d2562ed64ef1b87d18d63f8bcd7e1f6f9aaf7"
        },
        {
          "file": "src/clue-index.js",
          "sha256": "296a0739d438a75dc40aabdfbdc50aed87a85cfd0dabd8a0c3734d562dd2fccc"
        },
        {
          "file": "src/embeddings.js",
          "sha256": "9a1ed10d867ccde86802fb645b2ef9667c422536b82fc6f3871b84a4cde5058f"
        },
        {
          "file": "src/model.js",
          "sha256": "74f956f39610f2aaeaea42f5beb9dec7f9ccdd97170a85fe039bda425f949023"
        },
        {
          "file": "src/play/bots.js",
          "sha256": "832c6a9b89f7c8749973edd7a45e5d05bdcb1d8e69b83e2ed42b21ef28a56736"
        },
        {
          "file": "src/play/concept-ranking.js",
          "sha256": "2d065d9c75c61ad9aea69070312766977a27b41f354b975a041c5c40c42cb8c9"
        },
        {
          "file": "src/play/game-state.js",
          "sha256": "c65ffa69648aeb6e95948323f7f381268a1c11f696e57661920d42f87be4995a"
        },
        {
          "file": "src/play/settings.js",
          "sha256": "ef48551ad0d41385ed2b4d9a2b0cfec2168db284bef78e6af6a81ab55ec7c4e8"
        },
        {
          "file": "src/word-data.js",
          "sha256": "154154502bbbc69414a9f99f77e0bc403a514399aca027084c532ab33fd70133"
        }
      ]
    },
    "operative": {
      "additionalAggressionVariants": [
        "dynamic"
      ],
      "aggression": "dynamic",
      "conceptBridges": {
        "asset": null,
        "playSetting": "direct",
        "requested": "direct",
        "resolved": "direct"
      },
      "extraGuessPolicy": "pass",
      "guessVariation": "none",
      "guessVariationRange": {
        "maximum": 0,
        "minimum": 0
      },
      "reranker": null
    },
    "provider": null,
    "randomness": {
      "boardSeed": "board-index",
      "clueSelectionRandomized": false,
      "decisionSeed": "game-seed, turn-number, and event-history-length",
      "deterministic": true,
      "operativeVariationSeed": "decision-seed"
    },
    "retries": 0,
    "schemaVersion": 2,
    "scoring": {
      "similarityCalibration": {
        "offset": 0,
        "scale": 1
      }
    },
    "spymaster": {
      "cluePolicyVariants": [
        "hybrid"
      ],
      "clueRandomShortlistSize": null,
      "clueRepeatPolicy": "never",
      "clueReranker": null,
      "clueScoring": {
        "current": "current-v1",
        "hybrid": "hybrid-v1"
      },
      "clueSelection": "tempo",
      "comparisonPolicy": "hybrid",
      "missedTargetTiming": "late",
      "modelIndex": {
        "auxiliaryAssets": [],
        "centeringMethod": "30000-clue-corpus-mean",
        "dimensions": 384,
        "directory": "public/data/model-lab/bge-small",
        "embeddingRuntime": "transformers",
        "id": "bge-small",
        "manifestSha256": "df9997658cb028aac476db5291b03d2fb88a7923304036c651da7206968da8fb",
        "model": "Xenova/bge-small-en-v1.5",
        "provider": "local",
        "quantization": {
          "scale": 127,
          "type": "symmetric-int8"
        },
        "revision": null,
        "selectedShards": [
          {
            "bytes": 1578554,
            "end": 3000,
            "file": "clues-0-3000.json",
            "sha256": "e1b5ada2077983a8a544e1542cfda072639904896c958f7223619ac09fae5fe9",
            "start": 0
          },
          {
            "bytes": 3689892,
            "end": 10000,
            "file": "clues-3000-10000.json",
            "sha256": "bcbb4440dbd82efcc22093348f4238b5998a783e0c4de8c35a4bacf19d497766",
            "start": 3000
          },
          {
            "bytes": 10552271,
            "end": 30000,
            "file": "clues-10000-30000.json",
            "sha256": "d10f3a629c61b33a0524b6d866125220c51d75ca5c9af983226cff4680767d82",
            "start": 10000
          }
        ],
        "taskPrefix": null
      },
      "multiClueTolerance": 10,
      "resultsPerTargetSize": 6,
      "vocabularySize": 30000
    },
    "tokenLimits": null,
    "transport": "local Node"
  },
  "domain": "Treats English Play",
  "fixtures": {
    "identity": "First 20 seeded boards, ordered",
    "split": "smoke"
  },
  "outcomeContract": "Paired simulation, no promotion",
  "requiredContextDimensions": [
    "schemaVersion",
    "evidence",
    "implementation",
    "board",
    "game",
    "spymaster",
    "operative",
    "scoring",
    "randomness",
    "provider",
    "fallback",
    "retries",
    "transport",
    "tokenLimits"
  ],
  "scoring": {
    "contract": "Totals over completed turns and games, paired percentile bootstrap, 10000 draws, Python Random seed 1926"
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| paired simulation and timing | `docs/evaluations/association-study/scoring.md` | Unavailable |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
