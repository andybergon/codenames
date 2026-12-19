# Gemini Embedding 2 output dimensions

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-19-gemini-dimensions | 2 · Screen | Embedding dimensions | complete | $0.0968 | $0.0515 |

Paired retrieval on recorded English clues at 768 and 3,072 dimensions. The linked data includes four other lengths and signed-byte simulations.

**Recommendation:** Keep 768 dimensions. The small recall differences above 768 were within sampling uncertainty.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Provider calls $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | Embed 31,294 terms at 3072, validate prefixes against the existing API baseline, score paired human clues, 326 provider calls | Exact | Directional, high variance | Full length vectors $0.0968 | $0.0968 | $0.0968 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | Additional offline evaluation on new labeled fixtures if needed, 0 provider calls | Exact | Comparative within the frozen domain | Local simulation $0 | $0 | $0.0968 | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | 🟢 Actionable |
| 4 · Promotion | Deep survivors x held-out fixtures x fresh generations x blinded human review | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | ⚪ Planning only |

## 💱 Pricing verification

| 🤖 Provider / model | 🧮 Status | 🕒 Fresh retrieval | 🔗 Official source | 🥇 Source precedence | 💵 Standard rates | ⚙️ Effective mode rates | 📚 Context check | 🗂️ Repo snapshot |
|---|---|---|---|---|---|---|---|---|
| OpenRouter / google/gemini-embedding-2 | Exact | 2026-12-19T15:16:49Z via Model documentation and live provider price response | [Live model page](https://openrouter.ai/api/v1/embeddings/models) | Provider list rate for text | input $0.2, cached $0.2, write $0, output $0 per 1M tokens | Standard text embeddings: input $0.2, cached $0.2, write $0, output $0 per 1M tokens; No discount or surcharge; processing-mode applies: No adjustment; regional not applied: No adjustment; long-context not applied: No adjustment | max 128.0 tokens; threshold Unavailable; long-context not applied; Single term per input with similarity prefix | Matched |

## 📊 Evidence ledger

Every delta is Gemini 3072 minus Gemini 768. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 🛡️ Reliability | Completion | L2 | L2 | 100.0% | 100.0% | 0% | Unavailable | measured |
| ⚡ Latency | Latency | L2 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |
| 💵 Cost | Actual cost | L2 | L2 | $0 | $0.0515 | 🔴 $0.0515 | Unavailable | measured |
| 🎲 Generation stability | Fresh top-choice / rank stability | L3 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |
| 👥 Human alignment | Human alignment | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |
| 🎮 Gameplay | culturalCodes recall | L2 | L2 | 0.7291 | 0.7304 | 🟢 0.0012 | 95% CI [-0.0024, 0.0046] | measured |
| 🎮 Gameplay | culturalCodes exact | L2 | L2 | 0.6699 | 0.6712 | 🟢 0.0013 | 95% CI [-0.0028, 0.0051] | measured |
| 🎮 Gameplay | culturalCodes avoid | L2 | L2 | 0.0648 | 0.0644 | 🟢 -0.0004 | 95% CI [-0.0031, 0.0023] | measured |
| 🎮 Gameplay | culturalCodes first | L2 | L2 | 0.6487 | 0.6487 | 0 | 95% CI [-0.0032, 0.0035] | measured |
| 🎮 Gameplay | culturalCodes guessRecall | L2 | L2 | 0.6448 | 0.644 | 🔴 -0.0008 | 95% CI [-0.004, 0.0024] | measured |
| 🎮 Gameplay | connector recall | L2 | L2 | 0.6476 | 0.6471 | 🔴 -0.0004 | 95% CI [-0.007, 0.0056] | measured |
| 🎮 Gameplay | connector exact | L2 | L2 | 0.3938 | 0.3907 | 🔴 -0.0031 | 95% CI [-0.0148, 0.0071] | measured |
| 🎮 Gameplay | strategyHumanClues recall | L2 | L2 | 0.7442 | 0.7483 | 🟢 0.0042 | 95% CI [-0.0077, 0.0155] | measured |
| 🎮 Gameplay | strategyHumanClues exact | L2 | L2 | 0.365 | 0.37 | 🟢 0.005 | 95% CI [-0.0213, 0.0313] | measured |
| 🎮 Gameplay | strategyHumanClues first | L2 | L2 | 0.4627 | 0.4587 | 🔴 -0.004 | 95% CI [-0.0132, 0.0037] | measured |
| 🎮 Gameplay | strategyHumanClues guessRecall | L2 | L2 | 0.7215 | 0.7265 | 🟢 0.0051 | 95% CI [-0.0031, 0.0138] | measured |
| 🎮 Gameplay | strategyGptClues recall | L2 | L2 | 0.76 | 0.7708 | 🟢 0.0108 | 95% CI [0.0025, 0.0196] | measured |
| 🎮 Gameplay | strategyGptClues exact | L2 | L2 | 0.3675 | 0.3975 | 🟢 0.03 | 95% CI [0.0084, 0.0517] | measured |
| 🎮 Gameplay | strategyGptClues first | L2 | L2 | 0.5281 | 0.5294 | 🟢 0.0013 | 95% CI [-0.0091, 0.0116] | measured |
| 🎮 Gameplay | strategyGptClues guessRecall | L2 | L2 | 0.7257 | 0.7278 | 🟢 0.0021 | 95% CI [-0.0037, 0.0081] | measured |
| 🎮 Gameplay | cooccurrence first | L2 | L2 | 0.3725 | 0.3725 | 0 | 95% CI [-0.0113, 0.0096] | measured |
| 🎮 Gameplay | cooccurrence guessRecall | L2 | L2 | 0.4707 | 0.476 | 🟢 0.0053 | 95% CI [-0.0084, 0.0184] | measured |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| Completion | Proportion of expected embedding rows returned. |
| Latency | End-to-end interactive move latency. |
| Actual cost | Incremental cost to obtain the full vectors. The 768-dimensional reference was already available. |
| Fresh top-choice / rank stability | Top-choice agreement and full-rank stability across newly generated reruns of the same frozen configuration. |
| Human alignment | Blinded human judgments recorded with their evidence split and eligibility. |
| culturalCodes recall | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| culturalCodes exact | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| culturalCodes avoid | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| culturalCodes first | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| culturalCodes guessRecall | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| connector recall | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| connector exact | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| strategyHumanClues recall | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| strategyHumanClues exact | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| strategyHumanClues first | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| strategyHumanClues guessRecall | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| strategyGptClues recall | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| strategyGptClues exact | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| strategyGptClues first | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| strategyGptClues guessRecall | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| cooccurrence first | Fraction of hits under the recorded turn scoring rule in dimensions.md |
| cooccurrence guessRecall | Fraction of hits under the recorded turn scoring rule in dimensions.md |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `f82e6cbd9b5aa13b9cf03e793c87239bbb14a97c842519000e87fb924122aa61` |
| 🧪 Candidate configuration | `ad790c51801e5f4914a49af094f86c7fd2fbb81d32afff22edf180d7f6e1efd5` |
| 🧰 Test configuration | `e1fd799bb07b5676429991f3ac4ff80b4afc9f44a95caf0c0103466ecb60ef98` |
| 🔗 Comparison control | `2124e6766dd43d442418cbe6a4d384c057d06d0e8d5c1ef2d101338511ebc3ad` |
| 💳 Budget approval scope | `46195c22f4e768113dd2a14a5c456fae7b683c5b18a60f79d978e15200643a17` |

### 📌 Baseline configuration

```json
{
  "dimensions": 768,
  "model": "google/gemini-embedding-2"
}
```

### 🧪 Candidate configuration

```json
{
  "dimensions": 3072,
  "model": "google/gemini-embedding-2"
}
```

### 🧰 Test configuration

```json
{
  "context": {
    "batchSize": 96,
    "centering": 30000,
    "fallback": "none",
    "model": "google/gemini-embedding-2",
    "parallelism": 5,
    "precision": "float32",
    "prompt": "task: sentence similarity | query: ",
    "provider": "OpenRouter",
    "retries": 0,
    "termsHash": "024a60e98f3128c315e32d9511ca3c083cf64a3cc8b3f917befe175fa22577d6",
    "tokenLimits": "short single terms",
    "transport": "embeddings API"
  },
  "domain": "Treats English Play",
  "fixtures": {
    "identity": {
      "connector": {
        "commit": "8d824794d623adf4dd19cbff13d987d539b19c5e",
        "name": "Lexical Search and Pragmatics in Connector, Experiment 1",
        "repository": "https://github.com/hawkrobe/lexical-search-and-pragmatics",
        "turns": 2250
      },
      "cooccurrence": {
        "clueBoards": 367,
        "commit": "1902049d9a5e3fa9c7b1b78b4340c648a780b920",
        "name": "Codenames as a Game of Co-occurrence Counting, English",
        "repository": "https://github.com/xerevity/CodeNamesAgent",
        "responses": 443
      },
      "culturalCodes": {
        "commit": "9bf4550e681f7a42ac406439b00b0c717f59f13c",
        "name": "Cultural Codes",
        "repository": "https://github.com/SALT-NLP/codenames",
        "turns": 7703
      },
      "licenseNote": "The upstream data repositories do not declare explicit dataset licenses. Raw snapshots are kept in the private codenames-calibration-data Blob store and a gitignored local cache; they are not publicly redistributed.",
      "storage": {
        "access": "private",
        "blobStore": "codenames-calibration-data",
        "fallback": "Pinned upstream source",
        "region": "dub1"
      },
      "strategyGptClues": {
        "boards": 400,
        "commit": "936b9f412fa0368f84800dd46f66d493d623418c",
        "name": "Strategy and Structure, GPT-4o clues",
        "repository": "https://github.com/NoahPrescott/Codenames-Strategy-and-Structure",
        "responses": 2327
      },
      "strategyHumanClues": {
        "boards": 400,
        "commit": "936b9f412fa0368f84800dd46f66d493d623418c",
        "name": "Strategy and Structure, human clues",
        "repository": "https://github.com/NoahPrescott/Codenames-Strategy-and-Structure",
        "responses": 4009
      }
    },
    "split": "historical"
  },
  "outcomeContract": "Human target retrieval on recorded clues",
  "requiredContextDimensions": [
    "provider",
    "transport",
    "retries",
    "tokenLimits",
    "fallback",
    "prompt",
    "centering",
    "precision",
    "termsHash",
    "batchSize",
    "parallelism",
    "model"
  ],
  "scoring": {
    "contract": "Paired by clue, 2000 cluster bootstrap resamples, seed 20261219. Normalize, center on first 30k and renormalize."
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| dimension sweep | `docs/evaluations/association-study/dimensions.md` | Unavailable |
| aggregate metrics | `docs/evaluations/association-study/gemini-dimensions.json` | Unavailable |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
