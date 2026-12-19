# 30,000 or 100,000 clues for BGE planning

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-19-treats-vocabulary | 3 · Deep | Candidate vocabulary | complete | $0 | $0 |

The larger bank added 0.048 correct cards per turn over 30k and reduced turns per game by 0.15. The full sweep used 7,680 simulated games.

**Recommendation:** Keep 30k. The extra 70k adds 36.97 MB of JSON shards and the decision rule has a much larger effect.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Provider calls $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | Preflight the selected vocabulary sizes on identical boards for all three algorithms., 0 provider calls | Exact | Directional, high variance | Local computation $0 | $0 | $0 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | Evaluate full games at five vocabulary sizes on 512 new boards with the same fresh BGE guesser. Report the frozen planner's 30k and 100k comparison., 0 provider calls | Exact | Comparative within the frozen domain | Local computation $0 | $0 | $0 | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | ✅ Complete |
| 4 · Promotion | Prospective blinded human play would require an independently reviewed protocol. No new human responses or publishing permission. | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | 🟠 Blocked: pricing |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is 100,000 candidates minus 30,000 candidates. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 💵 Cost | New paid inference | L2 | L3 | $0 | $0 | $0 | Unavailable | measured |
| ⚡ Latency | Fresh board medianMs | L2 | L3 | 138.3 ms | 461.2 ms | 🔴 322.9 ms | Unavailable | measured |
| ⚡ Latency | Fresh board p95Ms | L2 | L3 | 141.3 ms | 467.5 ms | 🔴 326.2 ms | Unavailable | measured |
| 🎲 Generation stability | Ordinary clue rate | L2 | L3 | 1 | 1 | 0 | Unavailable | measured |
| 🎮 Gameplay | Clue shard assets | L2 | L3 | 15820717.0 bytes | 52791589.0 bytes | 🔴 36970872.0 bytes | Unavailable | measured |
| 🎮 Gameplay | correctCardsPerTurn | L2 | L3 | 2.14 | 2.19 | 🟢 0.0477 | 95% CI [0.0364, 0.059] | measured |
| 🎮 Gameplay | meanTurnsPerGame | L2 | L3 | 7 | 6.85 | -0.1543 | 95% CI [-0.2031, -0.1094] | measured |
| 🎮 Gameplay | wrongTeamHitsPerGame | L2 | L3 | 0.0078 | 0.0098 | 🔴 0.002 | 95% CI [0, 0.0059] | measured |
| 🎮 Gameplay | neutralHitsPerGame | L2 | L3 | 0.0176 | 0.0137 | 🟢 -0.0039 | 95% CI [-0.0137, 0.0059] | measured |
| 🎮 Gameplay | assassinRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | stallRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | fallbackClueRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | Multi-card clues | L2 | L3 | 0.9311 | 0.9549 | 0.0238 | Unavailable | measured |
| 🎮 Gameplay | Fun Index | L2 | L3 | 91.04 | 88.71 | 🔴 -2.33 | Unavailable | measured |
| 🛡️ Reliability | Completed games | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| 👥 Human alignment | Human alignment | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| New paid inference | No paid requests in this stage. Previously cached artifacts retain their original costs. |
| Fresh board medianMs | Node with vectors ready. Each arm includes preparing all 25 rows on each fresh opening. |
| Fresh board p95Ms | Node with vectors ready. Each arm includes preparing all 25 rows on each fresh opening. |
| Ordinary clue rate | Share of turns on which the selector generated a clue without fallback. |
| Clue shard assets | Total uncompressed bytes in the selected public JSON shards. |
| correctCardsPerTurn | Ratio of summed friendly guesses to number of turns. |
| meanTurnsPerGame | Turns in a complete game. Early endings can reflect mistakes. |
| wrongTeamHitsPerGame | Opponent cards revealed per game. |
| neutralHitsPerGame | Neutral cards revealed per game. |
| assassinRate | Fraction of games lost on the Vet. |
| stallRate | Fraction of games without a valid ending. |
| fallbackClueRate | Fallback clues as a share of all clues. |
| Multi-card clues | Share of clues with number two or greater. |
| Fun Index | Existing project heuristic. An ideal game lasts 8 to 12 turns. No player ratings. |
| Completed games | Boards reaching an ending before the action limit. |
| Human alignment | Blinded human judgments recorded with their evidence split and eligibility. |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `059615e0705f76373d2ac25894329de72c9e55aa664b414144833a47c0e64ba4` |
| 🧪 Candidate configuration | `a2392c3eb9c500b9d1f9825a0fa230debd96ce7d65d13490d63d7aece426bd22` |
| 🧰 Test configuration | `7e2481e7780b1a9999f6f84e7541da849dca3018e3def9f8174e0ebd0065b063` |
| 🔗 Comparison control | `5b12ecd4173416b5932024a0496dc4d647b612b1aa5c1df51cdaadfb1c7f0929` |
| 💳 Budget approval scope | `564fb61b636bba2381da824d2d16b649a9dc804306728f965af23f0586c32a18` |

### 📌 Baseline configuration

```json
{
  "model": {
    "controlOptimizationAvailable": true,
    "id": "BGE-planner-30000",
    "manifest": "457cf14854cbb5769d7d62b32cc5a1dbd1b32fdbf28cf33eb246fdc2dd9ba56d",
    "shards": [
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
    ]
  }
}
```

### 🧪 Candidate configuration

```json
{
  "model": {
    "controlOptimizationAvailable": false,
    "id": "BGE-planner-100000",
    "manifest": "9c80d500e5bc79ee17a63c8bf68c249ba0a4f29c696cd58479fdb3eaf06176c8",
    "shards": [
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
      },
      {
        "bytes": 36970872,
        "end": 100000,
        "file": "clues-30000-100000.json",
        "sha256": "db5e94c2469c512500a742bd899893005f6044d692d66d9ca6c0f44af44e9beb",
        "start": 30000
      }
    ]
  }
}
```

### 🧰 Test configuration

```json
{
  "context": {
    "locale": "en",
    "mode": "fresh",
    "noise": "none",
    "partner": "same",
    "protocol": "aa1afc9668b0d305bfcd34cb54ffca9b760b6f8ad15b35e167914c35842d9ad2",
    "provider": null,
    "retries": 0,
    "roles": [
      "Owner",
      "Pet"
    ],
    "selection": "Both teams use the same frozen planner. The reference BGE acceleration flag does not affect either planner.",
    "simulator": {
      "board": {
        "cardCount": 25,
        "generationSeed": {
          "deterministic": true,
          "firstBoardIndex": 12200,
          "lastBoardIndex": 12711,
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
        "boardCount": 512,
        "boardOffset": 12200,
        "heldOutProtocol": null,
        "split": "custom",
        "splitRole": "unspecified"
      },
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
        "contentSha256": "0d60fd03326808f18dc791714ea72174c41de8158137181227f5c1b16d652faa",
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
            "sha256": "8a6a5e0085e51208add5a1f604e6db653d098c4b2f1e017fde5cad35816c6f0a"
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
            "sha256": "b2b8263fee9ed2778a2e5ac63f0471edb392d3e15c543ca2c2fe479e0f122e70"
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
          "asset": {
            "contentSha256": "d23c4a06d0dfb491b512349659e2a95bf05b9b8cb15a8a52bc648fbb45c77c01",
            "directory": "public/data/concepts",
            "fileCount": 258,
            "shardStrategy": {
              "algorithm": "fnv1a-32",
              "buckets": 256
            },
            "source": {
              "archiveSha256": "cbda5ea6eef7f36a97a43d4a75f85e07fccbb4f23657d27b4ccbc93e2646ab59",
              "license": "WordNet 3.0",
              "name": "Princeton WordNet 3.0"
            },
            "version": 2
          },
          "playSetting": "guarded",
          "requested": "concept",
          "resolved": "guarded-wordnet"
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
          "taskPrefix": null
        },
        "partnerPolicy": {
          "adapter": "235c749a11660bb8cd2023290275fa4cf40b7313260f744a74aa7f61dbb6b176",
          "mode": "fresh"
        },
        "reranker": null
      },
      "randomness": {
        "boardSeed": "board-index",
        "clueSelectionRandomized": false,
        "decisionSeed": "game-seed, turn-number, and event-history-length",
        "deterministic": true,
        "operativeVariationSeed": "decision-seed"
      },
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
        "clueReranker": {
          "adapter": "235c749a11660bb8cd2023290275fa4cf40b7313260f744a74aa7f61dbb6b176",
          "config": {
            "maxCount": 6,
            "models": [
              "bge"
            ],
            "plan": true,
            "separation": 0.02,
            "shortlist": 126,
            "slack": 0.015
          },
          "implementation": "6b07212ad7497c15e11dd0416fa491f50d07b60fe2f32e80c318a5cda37eb65f",
          "search": "known-partner-prefix-v1",
          "selector": "plan-wide",
          "side": "both",
          "transport": "local"
        },
        "clueScoring": {
          "current": "current-v1",
          "hybrid": "known-partner-prefix-v1"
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
          "taskPrefix": null
        },
        "multiClueTolerance": 10,
        "resultsPerTargetSize": 126
      }
    },
    "tokenLimits": null,
    "transport": "Node and precomputed local tables"
  },
  "domain": "Treats English research",
  "fixtures": {
    "identity": "CODE 12201 through 12712. Same boards and guesser in both arms.",
    "split": "custom-confirmation"
  },
  "outcomeContract": "Local replay and simulation only. No human promotion evidence.",
  "requiredContextDimensions": [
    "transport",
    "roles",
    "partner",
    "mode",
    "simulator",
    "protocol",
    "selection",
    "retries",
    "provider",
    "tokenLimits",
    "locale",
    "noise"
  ],
  "scoring": {
    "contract": "Correct guesses per turn is a ratio of totals. Paired whole-board resampling with 10000 draws and seed treats-20261219-owners. Both sides use one policy for each comparison."
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| Frozen sizes and cells | `docs/evaluations/association-study/vocabulary-protocol.json` | Unavailable |
| All 15 conditions and paired comparisons | `docs/evaluations/association-study/vocabulary-games.json` | Unavailable |
| Timing comparisons and replay | `docs/evaluations/association-study/vocabulary-speed.json` | Unavailable |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
