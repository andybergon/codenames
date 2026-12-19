# BGE versus BGE and MiniLM-L12 with MiniLM-L6 guessing

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-19-treats-transfer | 2 · Screen | Owner embedding index with matched score calibration | complete | $0 | $0 |

On 48 calibration boards, the blend recovered 0.125 more cards per turn. The listener shares a model family with the blend.

**Recommendation:** Retain production BGE pending stronger evidence on rare losses and blinded human guesses.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Provider calls $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | 20 smoke boards followed by 48 calibration boards for transfer, this record covers calibration only, 0 provider calls | Exact | Directional, high variance | Local simulation $0 | $0 | $0 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | Repeat across additional disjoint boards with fresh local inference and timing, 0 provider calls | Exact | Comparative within the frozen domain | Local simulation $0 | $0 | $0 | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | 🟠 Blocked: pricing |
| 4 · Promotion | Deep survivors x held-out fixtures x fresh generations x blinded human review | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | ⚪ Planning only |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is Equal BGE and MiniLM-L12 minus BGE. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 🛡️ Reliability | Completion | L2 | L2 | 100.0% | 100.0% | 0% | Unavailable | measured |
| ⚡ Latency | Latency | L2 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |
| 💵 Cost | Actual cost | L2 | L2 | $0 | $0 | $0 | Unavailable | measured |
| 🎲 Generation stability | Fresh top-choice / rank stability | L3 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |
| 👥 Human alignment | Human alignment | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |
| 🎮 Gameplay | correctCardsPerTurn | L2 | L2 | 1.04 | 1.17 | 🟢 0.1248 | 95% CI [0.0907, 0.162] | measured |
| 🎮 Gameplay | wrongTeamHitsPerGame | L2 | L2 | 0.3333 | 0.0625 | 🟢 -0.2708 | 95% CI [-0.4792, -0.0833] | measured |
| 🎮 Gameplay | neutralHitsPerGame | L2 | L2 | 0.6875 | 0.4167 | 🟢 -0.2708 | 95% CI [-0.5, -0.0208] | measured |
| 🎮 Gameplay | assassinRate | L2 | L2 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | fallbackClueRate | L2 | L2 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | stallRate | L2 | L2 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | meanTurnsPerGame | L2 | L2 | 14.08 | 13.04 | -1.04 | 95% CI [-1.52, -0.5625] | measured |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| Completion | Percent of games reaching a terminal state in the simulation limit. |
| Latency | End-to-end interactive move latency. |
| Actual cost | New provider spend on this local experiment. |
| Fresh top-choice / rank stability | Top-choice agreement and full-rank stability across newly generated reruns of the same frozen configuration. |
| Human alignment | Blinded human judgments recorded with their evidence split and eligibility. |
| correctCardsPerTurn | Friendly cards found per turn |
| wrongTeamHitsPerGame | Opponent cards revealed per game |
| neutralHitsPerGame | Vegetables revealed per game |
| assassinRate | Share of games ending with the Veterinarian |
| fallbackClueRate | Share of fallback clues |
| stallRate | Share of incomplete games |
| meanTurnsPerGame | Turns per game |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `c9fa9cbc54bea98111bf8630efb2db4883737741e5eedb59b7c337b8f4993b5a` |
| 🧪 Candidate configuration | `d9813ccfac669ea3098bf44807c900111042dd029902dc1aaf9cfe15429532d3` |
| 🧰 Test configuration | `2b7d1d3915d373b15486ca691b49b38c1f5f8333bdd167781d8a16d611e7d1c6` |
| 🔗 Comparison control | `ebb0e24db1416238b921ec6eb51882e0a0b569368145c626cbdd5bfbb7d900eb` |
| 💳 Budget approval scope | `9d473b27726ecd2ce4185b58c3d92dbd6072c67771b396c3c5cdc3663f881dfe` |

### 📌 Baseline configuration

```json
{
  "model": {
    "geometry": {
      "similarityCalibration": {
        "offset": 0,
        "scale": 1
      }
    },
    "id": "base",
    "index": {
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
    }
  }
}
```

### 🧪 Candidate configuration

```json
{
  "model": {
    "geometry": {
      "similarityCalibration": {
        "offset": -0.00071086,
        "scale": 1.20423616
      }
    },
    "id": "blend",
    "index": {
      "auxiliaryAssets": [
        {
          "bytes": 826387,
          "file": "board-vectors.json",
          "sha256": "8fea4a10ac3dab17fc82a18e1eac4bb72c8bdbb1d961646590184d444626e22f"
        }
      ],
      "centeringMethod": "30000-available-clue-corpus-mean",
      "dimensions": 768,
      "directory": ".cache/embedding-experiments/blend-minilm-l12/index",
      "embeddingRuntime": "precomputed",
      "id": "blend-minilm-l12",
      "manifestSha256": "d0e789ddaa13890648bb3e99b579913a33624ada0c64680081e9ce44b6d668ec",
      "model": "blend-minilm-l12",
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
          "sha256": "5d10e645a34f05fcaeba267b28fee8e4e55e9501faa64c8b438c00182e62c623",
          "start": 0
        }
      ],
      "taskPrefix": null
    }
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
        "firstBoardIndex": 20,
        "lastBoardIndex": 43,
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
      "boardCount": 48,
      "boardOffset": 20,
      "heldOutProtocol": null,
      "split": "calibration",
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
      "contentSha256": "8d8b95f5f718607fc668f4fb600f4eaf72a1a7b70968765277d477da243087fb",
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
          "sha256": "25acfdbcc43b572a8580ca6e1de78f61dfadb910f698b669fc6fec0c4a85af98"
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
          "sha256": "d2c5f92373008fef39c721248dda2db17d57bf976976062fed2d916d04922905"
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
        "playSetting": "guarded",
        "requested": "concept",
        "resolved": "direct"
      },
      "extraGuessPolicy": "pass",
      "guessVariation": "none",
      "guessVariationRange": {
        "maximum": 0,
        "minimum": 0
      },
      "modelIndex": {
        "auxiliaryAssets": [],
        "centeringMethod": "30000-clue-corpus-mean",
        "dimensions": 384,
        "directory": "public/data/model-lab/minilm-l6",
        "embeddingRuntime": "transformers",
        "id": "minilm-l6",
        "manifestSha256": "f647de4eff2b36e82cca94ee234a47ddc4520379b202d7ab1925875375eea5d7",
        "model": "Xenova/all-MiniLM-L6-v2",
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
            "sha256": "29a24c1a49abf3eaf1b7654d0492f16251cc496ca809d24417d245b759623094",
            "start": 0
          },
          {
            "bytes": 3689892,
            "end": 10000,
            "file": "clues-3000-10000.json",
            "sha256": "33cd53ef842f3833d78d74d6dfa023ee9bfd96279255a88cffb7fc33ee1c1617",
            "start": 3000
          },
          {
            "bytes": 10552271,
            "end": 30000,
            "file": "clues-10000-30000.json",
            "sha256": "d39768964ea122defba0e932a511eba1590f195241e06aaee908d559b42689a0",
            "start": 10000
          }
        ],
        "taskPrefix": null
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
      "multiClueTolerance": 10,
      "resultsPerTargetSize": 6,
      "vocabularySize": 30000
    },
    "tokenLimits": null,
    "transport": "local Node"
  },
  "domain": "Treats English Play",
  "fixtures": {
    "identity": "CODE 21-68, ordered, 48 boards",
    "split": "calibration"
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
    "randomness",
    "provider",
    "fallback",
    "retries",
    "transport",
    "tokenLimits"
  ],
  "scoring": {
    "contract": "Totals over completed turns and games, paired percentile bootstrap, 10000 draws, seed treats-48"
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| paired simulation | `docs/evaluations/association-study/games.json` | Unavailable |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
