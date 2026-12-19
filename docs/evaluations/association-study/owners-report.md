# Clue search over four predicted guessers

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-19-treats-owners | 3 · Deep | Owner decision algorithm | complete | $0 | $0 |

Fewer hazards and higher correct cards per turn with MPNet and Voyage, with fewer multi-card clues. BGE lost ground with its own bot partner.

**Recommendation:** Reserve for a blind human pilot. Keep the existing BGE-to-BGE policy.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Provider calls $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | Evaluate alternatives on disjoint 16, 32 and 96 board prefixes., 0 provider calls | Exact | Directional, high variance | Local computation $0 | $0 | $0 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | Pair 512 boards per partner, swap sides on 512 more and compare 128 independently recomputed openings., 0 provider calls | Exact | Comparative within the frozen domain | Local computation $0 | $0 | $0 | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | ✅ Complete |
| 4 · Promotion | Prospective blinded human play would require an independently reviewed protocol. No new human responses or publishing permission. | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | 🟠 Blocked: pricing |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is Four predicted guessers minus BGE hybrid. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 💵 Cost | New paid inference | L2 | L3 | $0 | $0 | $0 | Unavailable | measured |
| 🎮 Gameplay | mpnet-base · correctCardsPerTurn | L2 | L3 | 0.8487 | 1.02 | 🟢 0.1678 | 95% CI [0.1561, 0.1792] | measured |
| 🎮 Gameplay | mpnet-base · wrongTeamHitsPerGame | L2 | L3 | 0.8789 | 0.1426 | 🟢 -0.7363 | 95% CI [-0.8203, -0.6543] | measured |
| 🎮 Gameplay | mpnet-base · neutralHitsPerGame | L2 | L3 | 1.36 | 0.2656 | 🟢 -1.09 | 95% CI [-1.2, -0.9844] | measured |
| 🎮 Gameplay | mpnet-base · assassinRate | L2 | L3 | 0.0918 | 0.0195 | 🟢 -0.0723 | 95% CI [-0.0996, -0.0449] | measured |
| 🎮 Gameplay | mpnet-base · fallbackClueRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | mpnet-base · stallRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | mpnet-base · meanTurnsPerGame | L2 | L3 | 15.28 | 14.85 | -0.4297 | 95% CI [-0.7344, -0.1094] | measured |
| 🎮 Gameplay | mpnet-base · multi-card clues | L2 | L3 | 0.6687 | 0.4646 | -0.2041 | Unavailable | measured |
| 🎮 Gameplay | voyage-4-large · correctCardsPerTurn | L2 | L3 | 0.9327 | 1.14 | 🟢 0.2069 | 95% CI [0.1939, 0.2204] | measured |
| 🎮 Gameplay | voyage-4-large · wrongTeamHitsPerGame | L2 | L3 | 0.7441 | 0.0566 | 🟢 -0.6875 | 95% CI [-0.7617, -0.6113] | measured |
| 🎮 Gameplay | voyage-4-large · neutralHitsPerGame | L2 | L3 | 1.25 | 0.1836 | 🟢 -1.06 | 95% CI [-1.16, -0.9648] | measured |
| 🎮 Gameplay | voyage-4-large · assassinRate | L2 | L3 | 0.1387 | 0.0078 | 🟢 -0.1309 | 95% CI [-0.1621, -0.1016] | measured |
| 🎮 Gameplay | voyage-4-large · fallbackClueRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | voyage-4-large · stallRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | voyage-4-large · meanTurnsPerGame | L2 | L3 | 14.11 | 13.47 | -0.6348 | 95% CI [-0.9199, -0.3496] | measured |
| 🎮 Gameplay | voyage-4-large · multi-card clues | L2 | L3 | 0.6637 | 0.4502 | -0.2135 | Unavailable | measured |
| 🛡️ Reliability | Completion | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| 🎲 Generation stability | Opening replay | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| ⚡ Latency | medianMs | L2 | L3 | 175.4 ms | 19.43 ms | 🟢 -156.0 ms | Unavailable | measured |
| ⚡ Latency | p95Ms | L2 | L3 | 188.4 ms | 20.69 ms | 🟢 -167.7 ms | Unavailable | measured |
| 👥 Human alignment | Human alignment | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| New paid inference | No paid requests in this stage. Previously cached artifacts retain their original costs. |
| mpnet-base · correctCardsPerTurn | Friendly cards found per turn |
| mpnet-base · wrongTeamHitsPerGame | Opponent cards revealed per game |
| mpnet-base · neutralHitsPerGame | Neutral cards revealed per game |
| mpnet-base · assassinRate | Share of games ending with the Veterinarian |
| mpnet-base · fallbackClueRate | Share of fallback clues |
| mpnet-base · stallRate | Share of incomplete games |
| mpnet-base · meanTurnsPerGame | Turns per game |
| mpnet-base · multi-card clues | Proportion of clues with number two or higher. |
| voyage-4-large · correctCardsPerTurn | Friendly cards found per turn |
| voyage-4-large · wrongTeamHitsPerGame | Opponent cards revealed per game |
| voyage-4-large · neutralHitsPerGame | Neutral cards revealed per game |
| voyage-4-large · assassinRate | Share of games ending with the Veterinarian |
| voyage-4-large · fallbackClueRate | Share of fallback clues |
| voyage-4-large · stallRate | Share of incomplete games |
| voyage-4-large · meanTurnsPerGame | Turns per game |
| voyage-4-large · multi-card clues | Proportion of clues with number two or higher. |
| Completion | Every paired game reached an ending within the action limit. |
| Opening replay | Independent local rerun of 128 openings. Clue, count and ordered target IDs all matched. |
| medianMs | Warm end-to-end single-team opening selection over 30000 clues. Excludes table preparation and loading. |
| p95Ms | Warm end-to-end single-team opening selection over 30000 clues. Excludes table preparation and loading. |
| Human alignment | Blinded human judgments recorded with their evidence split and eligibility. |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `d77142767e4bea590f4e72367785140f10c5c37de4a651e2884922650572c171` |
| 🧪 Candidate configuration | `94618cdd64ddf2f94a554ab882fbfc28dbf4a7a30b9a36a639330c319c76e0d1` |
| 🧰 Test configuration | `0ce75beac7c8b75451fccd3e79a0c5e0ad984384ae4173bc93bfad26fdf31918` |
| 🔗 Comparison control | `24a15f7c81813ab4d2769bbac4504fc799b9fb3806197504860c641ec47c43e5` |
| 💳 Budget approval scope | `fa49fc55dda43c13bd453258f7ffa87bcb2d32f51fd0dfde4f331c9bd57fe2f6` |

### 📌 Baseline configuration

```json
{
  "model": {
    "clueReranker": null,
    "clueScoring": {
      "current": "current-v1",
      "hybrid": "hybrid-v1"
    },
    "id": "bge-small",
    "resultsPerTargetSize": 6
  }
}
```

### 🧪 Candidate configuration

```json
{
  "model": {
    "clueReranker": {
      "adapter": "549278ed0acb4e97908c4be2ff48eab44bfaaa600283121eac72143d061fd912",
      "config": {
        "gate": true,
        "hazardWeight": 5.5,
        "maxCount": 4,
        "models": [
          "bge",
          "gemini",
          "mini",
          "gemma"
        ],
        "risk": 0.35,
        "sharpness": 1.65,
        "shortlist": 64
      },
      "implementation": "a421bef8efb378cfc8b27484595ece57500713e0303bca69a528bc2c5ae0a06f",
      "manifest": "6b1eadfd693dea37870c7e57fa65eb064da32c3e17aa580378db66f04dcfd2f9",
      "search": "expected-friendly-prefix-v1",
      "selector": "four",
      "side": "both",
      "transport": "local"
    },
    "clueScoring": {
      "current": "current-v1",
      "hybrid": "expected-friendly-prefix-v1"
    },
    "id": "four",
    "resultsPerTargetSize": 64
  }
}
```

### 🧰 Test configuration

```json
{
  "context": {
    "fallback": "nearest legal single",
    "locale": "en",
    "noise": "none",
    "panels": {
      "mpnet-base": {
        "board": {
          "cardCount": 25,
          "generationSeed": {
            "deterministic": true,
            "firstBoardIndex": 6200,
            "lastBoardIndex": 6711,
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
          "boardOffset": 6200,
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
          "contentSha256": "e7409065880ddabee5e20b6153c7d91c2fec4b1a607f9840ea716e7d994af185",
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
            "dimensions": 768,
            "directory": "public/data/model-lab/mpnet-base",
            "embeddingRuntime": "transformers",
            "id": "mpnet-base",
            "manifestSha256": "f2bc903b32885da591bc7c2ad02ee538567d92cbbc9eebd49d4b284c3fe692a0",
            "model": "Xenova/all-mpnet-base-v2",
            "provider": "local",
            "quantization": {
              "scale": 127,
              "type": "symmetric-int8"
            },
            "revision": null,
            "selectedShards": [
              {
                "bytes": 3114554,
                "end": 3000,
                "file": "clues-0-3000.json",
                "sha256": "b62c828fb81ef818d1a3964c950c35280f55dd79dc585b9b947bb94ab1bab45c",
                "start": 0
              },
              {
                "bytes": 7273892,
                "end": 10000,
                "file": "clues-3000-10000.json",
                "sha256": "f641f963ae30a978f71a69354b35f7092d01ec35447cb18ed9311f1f54b65894",
                "start": 3000
              },
              {
                "bytes": 20792271,
                "end": 30000,
                "file": "clues-10000-30000.json",
                "sha256": "45d187ff6beb14ac6f9e07b80b6d52ab6280b4288df32cd6043d74f3a57ed65d",
                "start": 10000
              }
            ],
            "taskPrefix": null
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
          "vocabularySize": 30000
        }
      },
      "voyage-4-large": {
        "board": {
          "cardCount": 25,
          "generationSeed": {
            "deterministic": true,
            "firstBoardIndex": 6200,
            "lastBoardIndex": 6711,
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
          "boardOffset": 6200,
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
          "contentSha256": "e7409065880ddabee5e20b6153c7d91c2fec4b1a607f9840ea716e7d994af185",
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
            "auxiliaryAssets": [
              {
                "bytes": 1099456,
                "file": "board-vectors.json",
                "sha256": "ce40aaad18d0d465ffd034b803e84ee66c8cd58ae5b80d3c7561b69e72b5e03c"
              }
            ],
            "centeringMethod": "30000-available-clue-corpus-mean",
            "dimensions": 1024,
            "directory": ".cache/strategy-study/voyage/index",
            "embeddingRuntime": "precomputed",
            "id": "voyage-4-large",
            "manifestSha256": "0ffdd42fc3a86903d186a5ed6517293f665c6721f996b75a3156d33a5cc30edd",
            "model": "voyage/voyage-4-large",
            "provider": "vercel-ai-gateway",
            "quantization": {
              "scale": 127,
              "type": "symmetric-int8"
            },
            "revision": null,
            "selectedShards": [
              {
                "bytes": 41420706,
                "end": 30000,
                "file": "clues-0-30000.json",
                "sha256": "ee6338457eedecf2e8533e9df20390b2506d58205980a3b55ceed8a2308b1c9c",
                "start": 0
              }
            ],
            "taskPrefix": null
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
          "vocabularySize": 30000
        }
      }
    },
    "protocol": "3fdbb4381a4aa628b136605d36beacdbc3249c9a47f6df6a97b3ad35b7687758",
    "provider": null,
    "retries": 0,
    "roles": [
      "Owner",
      "Pet"
    ],
    "tokenLimits": null,
    "transport": "Node and local precomputed tables"
  },
  "domain": "Treats English research",
  "fixtures": {
    "identity": "CODE 6201 through 6712 inclusive. MPNet and Voyage used in development. Neither enters the four-model search.",
    "split": "custom-confirmation"
  },
  "outcomeContract": "Local replay and simulation only. No human promotion evidence.",
  "requiredContextDimensions": [
    "transport",
    "fallback",
    "panels",
    "protocol",
    "roles",
    "retries",
    "provider",
    "tokenLimits",
    "locale",
    "noise"
  ],
  "scoring": {
    "contract": "Ratio of summed correct guesses to turns. Paired 10000-draw bootstrap by board, seed treats-20261219-owners. Partners reported separately."
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| Paired games and duels | `docs/evaluations/association-study/strategy-games.json` | Unavailable |
| Development alternatives | `docs/evaluations/association-study/strategy-screens.json` | Unavailable |
| Compulsory openings | `docs/evaluations/association-study/pressure.json` | Unavailable |
| Opening latency | `docs/evaluations/association-study/owner-speed.json` | Unavailable |
| Selection protocol | `docs/evaluations/association-study/strategy-protocol.json` | Unavailable |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
