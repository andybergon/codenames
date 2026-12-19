# Planning around a known BGE bot

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-19-treats-partner | 3 · Deep | Owner planning policy | complete | $0 | $0 |

The grouping plan shortened BGE games and won 958 of 1,024 side-swapped games. The same plan increased fatal mistakes with Cohere.

**Recommendation:** Restrict this to practice with a known BGE bot. The existing duration heuristic favors longer games. The greedy method offers an intermediate option.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Provider calls $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | Compare five specialists on 96 development boards with native and fresh BGE clues., 0 provider calls | Exact | Directional, high variance | Local computation $0 | $0 | $0 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | Confirm on 512 paired games per arm. Replay with noisy guesses, a different partner and swapped sides., 0 provider calls | Exact | Comparative within the frozen domain | Local computation $0 | $0 | $0 | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | ✅ Complete |
| 4 · Promotion | Prospective blinded human play would require an independently reviewed protocol. No new human responses or publishing permission. | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | 🟠 Blocked: pricing |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is Plan remaining groups minus Current BGE. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 💵 Cost | New paid inference | L2 | L3 | $0 | $0 | $0 | Unavailable | measured |
| 🎮 Gameplay | correctCardsPerTurn | L2 | L3 | 1.63 | 2.15 | 🟢 0.5211 | 95% CI [0.5006, 0.5416] | measured |
| 🎮 Gameplay | meanTurnsPerGame | L2 | L3 | 9.62 | 6.96 | -2.66 | 95% CI [-2.77, -2.54] | measured |
| 🎮 Gameplay | wrongTeamHitsPerGame | L2 | L3 | 0.002 | 0.0039 | 🔴 0.002 | 95% CI [-0.0039, 0.0098] | measured |
| 🎮 Gameplay | neutralHitsPerGame | L2 | L3 | 0.0059 | 0.0059 | 0 | 95% CI [-0.0098, 0.0098] | measured |
| 🎮 Gameplay | assassinRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | stallRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | fallbackClueRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | Multi-card clues | L2 | L3 | 0.6565 | 0.926 | 0.2695 | Unavailable | measured |
| 🎮 Gameplay | Fun Index | L2 | L3 | 96.59 | 90.67 | 🔴 -5.92 | Unavailable | measured |
| 🛡️ Reliability | Completed games | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| 🎲 Generation stability | Opening replay | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| ⚡ Latency | Fresh board medianMs | L2 | L3 | 173.6 ms | 138.1 ms | 🟢 -35.47 ms | Unavailable | measured |
| ⚡ Latency | Fixed table medianMs | L2 | L3 | 31.54 ms | 1.94 ms | 🟢 -29.6 ms | Unavailable | measured |
| ⚡ Latency | Fresh board p95Ms | L2 | L3 | 190.7 ms | 139.7 ms | 🟢 -51.04 ms | Unavailable | measured |
| ⚡ Latency | Fixed table p95Ms | L2 | L3 | 36.93 ms | 2.13 ms | 🟢 -34.8 ms | Unavailable | measured |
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
| Opening replay | Two independent paths matched simulator clues, counts and ordered targets on 128 openings. |
| Fresh board medianMs | Warm Node selector with vectors available. The planner includes preparing all 25 similarity rows. |
| Fixed table medianMs | Opening selection with both score tables in memory. Excludes their preparation. |
| Fresh board p95Ms | Warm Node selector with vectors available. The planner includes preparing all 25 similarity rows. |
| Fixed table p95Ms | Opening selection with both score tables in memory. Excludes their preparation. |
| Human alignment | Blinded human judgments recorded with their evidence split and eligibility. |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `d77142767e4bea590f4e72367785140f10c5c37de4a651e2884922650572c171` |
| 🧪 Candidate configuration | `edd514fafdcf89c640269b689ebdbea5658c4f60b15a63cf5afce010fdfe32e8` |
| 🧰 Test configuration | `d63ae2183606935baebe91a92faaeb72a694db62edae401224df5a0653097ff4` |
| 🔗 Comparison control | `431d61e9109d682e8bda5712f11cb744f135a87cec390425a952b75cca0a0623` |
| 💳 Budget approval scope | `9fd59cea8b3e2ce01063d7aeb20b3b596e8eb159430d3a5bae80dbab2790575c` |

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
      "adapter": "189a3d5a4094b33c2b93ae436ab3e6ba6dfe9142933f0ff1517eeace921a2228",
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
      "implementation": "8aa548fe11ca26416820af9de05d3b3eee9dfa0fd46d5a0d8a17370736a328bf",
      "manifest": "457cf14854cbb5769d7d62b32cc5a1dbd1b32fdbf28cf33eb246fdc2dd9ba56d",
      "search": "known-partner-prefix-v1",
      "selector": "plan-wide",
      "side": "both",
      "transport": "local"
    },
    "clueScoring": {
      "current": "current-v1",
      "hybrid": "known-partner-prefix-v1"
    },
    "id": "plan-wide",
    "resultsPerTargetSize": 126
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
    "protocol": "93b3c201e6cbfd842e95bbad52a7966afe6dc16576c6385820b0faeea2db5fae",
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
          "firstBoardIndex": 10400,
          "lastBoardIndex": 10911,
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
        "boardOffset": 10400,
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
        "partnerPolicy": {
          "adapter": "189a3d5a4094b33c2b93ae436ab3e6ba6dfe9142933f0ff1517eeace921a2228",
          "fixedEnglishBge": true,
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
    "identity": "CODE 10401 through 10912. Same boards and guesser in both arms.",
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
| Frozen rule | `docs/evaluations/association-study/partner-protocol.json` | Unavailable |
| Candidate selection | `docs/evaluations/association-study/partner-screen.json` | Unavailable |
| Matched, stress and direct competition | `docs/evaluations/association-study/partner-games.json` | Unavailable |
| Timing and parity | `docs/evaluations/association-study/practice-speed.json` | Unavailable |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
