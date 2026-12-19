# Clue transfer to a different embedding partner

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-19-treats-transfer | 3 · Deep | Owner decision algorithm | complete | $0 | $0 |

Against a scale-matched Cohere listener, the four-model Owner hit the Vet in 6 of 512 games, down from 86. Multi-card clues fell from 67% to 47%.

**Recommendation:** Keep this for a blinded player trial. It gave up too much to the original BGE bot pair, and changing the risk budget failed safety checks.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Provider calls $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | Check exact parity of cached BGE and calibration controls. Keep the four-model selection fixed., 0 provider calls | Exact | Directional, high variance | Local computation $0 | $0 | $0 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | Use 512 fresh board pairs per policy and listener. Compare original, matched and compulsory guesses, then swap sides for Cohere., 0 provider calls | Exact | Comparative within the frozen domain | Local computation $0 | $0 | $0 | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | ✅ Complete |
| 4 · Promotion | Prospective blinded human play would require an independently reviewed protocol. No new human responses or publishing permission. | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | 🟠 Blocked: pricing |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is Four predicted guessers minus Current BGE. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 💵 Cost | New paid inference | L2 | L3 | $0 | $0 | $0 | Unavailable | measured |
| 🎮 Gameplay | correctCardsPerTurn | L2 | L3 | 0.9114 | 1.15 | 🟢 0.2397 | 95% CI [0.224, 0.2556] | measured |
| 🎮 Gameplay | meanTurnsPerGame | L2 | L3 | 13.43 | 13.14 | -0.2891 | 95% CI [-0.6367, 0.0586] | measured |
| 🎮 Gameplay | wrongTeamHitsPerGame | L2 | L3 | 1 | 0.1406 | 🟢 -0.8613 | 95% CI [-0.9492, -0.7715] | measured |
| 🎮 Gameplay | neutralHitsPerGame | L2 | L3 | 1.53 | 0.332 | 🟢 -1.2 | 95% CI [-1.31, -1.08] | measured |
| 🎮 Gameplay | assassinRate | L2 | L3 | 0.168 | 0.0117 | 🟢 -0.1562 | 95% CI [-0.1895, -0.125] | measured |
| 🎮 Gameplay | stallRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | fallbackClueRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | Multi-card clues | L2 | L3 | 0.6741 | 0.4684 | -0.2057 | Unavailable | measured |
| 🎮 Gameplay | Fun Index | L2 | L3 | 51.52 | 59.87 | 🟢 8.35 | Unavailable | measured |
| 🛡️ Reliability | Completed games | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| 🎲 Generation stability | Opening replay | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| ⚡ Latency | Fixed table medianMs | L2 | L3 | 32.31 ms | 16.14 ms | 🟢 -16.17 ms | Unavailable | measured |
| ⚡ Latency | Fixed table p95Ms | L2 | L3 | 37.31 ms | 17.47 ms | 🟢 -19.84 ms | Unavailable | measured |
| 👥 Human alignment | Human alignment | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| New paid inference | No paid requests in this stage. Previously cached artifacts retain their original costs. |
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
| Opening replay | Both selectors matched their own earlier results, including the count and ordered target IDs, on 128 openings. |
| Fixed table medianMs | Comparison with both score tables in memory. Excludes preparation. Original MPNet opening panel, before partner-specific play. |
| Fixed table p95Ms | Comparison with both score tables in memory. Excludes preparation. Original MPNet opening panel, before partner-specific play. |
| Human alignment | Blinded human judgments recorded with their evidence split and eligibility. |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `d77142767e4bea590f4e72367785140f10c5c37de4a651e2884922650572c171` |
| 🧪 Candidate configuration | `e35e041b5296dec2cfba9c335e2751dcbf6c864e1ed94ccb6ef7f5abaec47ff4` |
| 🧰 Test configuration | `a20171ee473a54feda324f6dbcaaaf6b6e1d900345cc0ee65acb1d238ad2bd9e` |
| 🔗 Comparison control | `d9f6e701e3372151c197fe7d3dd5c5fbf4e0d01a3676b7fbca30cddc783f14e1` |
| 💳 Budget approval scope | `b9699a2a2c0add4ffd8432e83f7a128b8a95f560e950f108af1562334512dbd9` |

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
      "adapter": "1f302023b8cc73a80ac870b5c6f923c58bcfc8260b27f5a49685cbf22be1287f",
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
      "implementation": "bb06162a2dbf56a3268650360ee981a2a3e84fa8954a60bc7290833a1822b4d4",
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
    "locale": "en",
    "mode": "matched",
    "noise": "none",
    "partner": "cohere-v4",
    "protocol": "b3431ed87b725ef15235fc084008f64ea60b66a9d93d18147c1f523a53568c97",
    "provider": null,
    "retries": 0,
    "roles": [
      "Owner",
      "Pet"
    ],
    "simulator": {
      "board": {
        "cardCount": 25,
        "generationSeed": {
          "deterministic": true,
          "firstBoardIndex": 7700,
          "lastBoardIndex": 8211,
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
        "boardOffset": 7700,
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
              "bytes": 1645588,
              "file": "board-vectors.json",
              "sha256": "09ca37b892517efdaf42b26f84f36d6d299186af64e62ec45aa1633d4f8d2064"
            }
          ],
          "centeringMethod": "30000-available-clue-corpus-mean",
          "dimensions": 1536,
          "directory": ".cache/strategy-study/cohere/index",
          "embeddingRuntime": "precomputed",
          "id": "cohere-v4",
          "manifestSha256": "2ec0633b8f11a3b9a7d44d7904470b9acc3c2d15bba9c4afaf52d2f192477033",
          "model": "cohere/embed-v4.0",
          "provider": "vercel-ai-gateway",
          "quantization": {
            "scale": 127,
            "type": "symmetric-int8"
          },
          "revision": null,
          "selectedShards": [
            {
              "bytes": 61900706,
              "end": 30000,
              "file": "clues-0-30000.json",
              "sha256": "ca62f1469597d79b734093cd246913b37031835860156748c037f3fcd0235983",
              "start": 0
            }
          ],
          "taskPrefix": null
        },
        "partnerPolicy": {
          "adapter": "1f302023b8cc73a80ac870b5c6f923c58bcfc8260b27f5a49685cbf22be1287f",
          "fixedEnglishBge": true,
          "mode": "matched",
          "partner": {
            "boardWordSamples": 128,
            "clueSamples": 128,
            "maximum": 0.626387,
            "mean": -0.000203,
            "median": -0.006758,
            "minimum": -0.159588,
            "p05": -0.066641,
            "p95": 0.086738,
            "pairSamples": 16384,
            "standardDeviation": 0.050696
          },
          "reference": {
            "boardWordSamples": 128,
            "clueSamples": 128,
            "maximum": 0.636922,
            "mean": 0.000556,
            "median": -0.006416,
            "minimum": -0.24638,
            "p05": -0.119213,
            "p95": 0.146877,
            "pairSamples": 16384,
            "standardDeviation": 0.082383
          },
          "transform": {
            "offset": 0.000886,
            "scale": 1.625039
          }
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
    "tokenLimits": null,
    "transport": "Node and precomputed local tables"
  },
  "domain": "Treats English research",
  "fixtures": {
    "identity": "CODE 7701 through 8212. Same boards and guesser in both arms.",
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
    "retries",
    "provider",
    "tokenLimits",
    "locale",
    "noise"
  ],
  "scoring": {
    "contract": "Correct guesses per turn is a ratio of totals. Paired whole-board resampling with 10000 draws and seed treats-20261219-owners. Both sides use one policy for each comparison. Direct competition is a separate experiment."
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| Frozen rule | `docs/evaluations/association-study/sensitivity-protocol.json` | Unavailable |
| Scale and passing controls | `docs/evaluations/association-study/sensitivity-games.json` | Unavailable |
| Color swaps | `docs/evaluations/association-study/cohere-duels.json` | Unavailable |
| Timing methods | `docs/evaluations/association-study/fixed-speed.json` | Unavailable |
| Failed safety check | `docs/evaluations/association-study/pace-confirmation.json` | Unavailable |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
