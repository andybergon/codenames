# Bekko A8M for fast English clues

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-19-bekko | 2 · Screen | Embedding model with its tokenizer and ONNX weights | complete | $0 | $0 |

A8M encodes a board faster and recovers more exact pairs. BGE is smaller and picks fewer avoid words.

**Recommendation:** Prefer the existing 10k BGE option for speed. Validate any model change with people.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Provider calls $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | Frozen corpus, warm encoding and two-sided board ranking, 0 provider calls | Exact | Directional, high variance | Local computation $0 | $0 | $0 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | Independent local browser measurements and additional paired games, 0 provider calls | Exact | Comparative within the frozen domain | Local computation $0 | $0 | $0 | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | 🟠 Blocked: pricing |
| 4 · Promotion | Deep survivors x held-out fixtures x fresh generations x blinded human review | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | ⚪ Planning only |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is Bekko A8M minus BGE-small. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 🎲 Generation stability | Fresh top-choice / rank stability | L3 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |
| 👥 Human alignment | Human alignment | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |
| 🛡️ Reliability | Coverage | L2 | L2 | 100.0% | 100.0% | 0% | Unavailable | measured |
| 💵 Cost | Provider cost | L2 | L2 | $0 | $0 | $0 | Unavailable | measured |
| 🎯 Task quality | Target recall | L2 | L2 | 59.16% | 59.16% | 0% | Unavailable | measured |
| 🎯 Task quality | Avoid hit rate | L2 | L2 | 9.13% | 9.83% | 🔴 0.7% | Unavailable | measured |
| 🎯 Task quality | Exact pairs | L2 | L2 | 24.62% | 29.82% | 🟢 5.2% | Unavailable | measured |
| ⚡ Latency | Encode 25 words | L2 | L2 | 6.13 ms | 2.72 ms | 🟢 -3.41 ms | Unavailable | measured |
| ⚡ Latency | Analyze 10k | L2 | L2 | 171.7 ms | 168.5 ms | 🟢 -3.16 ms | Unavailable | measured |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| Fresh top-choice / rank stability | Top-choice agreement and full-rank stability across newly generated reruns of the same frozen configuration. |
| Human alignment | Blinded human judgments recorded with their evidence split and eligibility. |
| Coverage | Terms with finite nonzero embeddings as a share of all prepared terms |
| Provider cost | New paid inference in this run |
| Target recall | culturalCodes targetRecallAtCount |
| Avoid hit rate | culturalCodes avoidWordRate |
| Exact pairs | connector exactTargetSetAccuracy |
| Encode 25 words | Warm CPU batch, median of 60 |
| Analyze 10k | Two-sided Node search with precomputed board vectors, median of nine boards |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `ccccd5b9a44dd28ad1dce8cab22bf3f98369ec0eb72fc40985b510683f8a4f2d` |
| 🧪 Candidate configuration | `0735932dfa2aba491f510752b97a102225355b152ce3109a74fb7c8ac7e24e5d` |
| 🧰 Test configuration | `c9d23c00631116f6df7b66e451cd0b986779375f1ab2f1e58f72f04a20d1462c` |
| 🔗 Comparison control | `2865732372867228c832aa52e08131d00a01e1467798ba7121e65d193d2315f7` |
| 💳 Budget approval scope | `263fff6bcaf034e1cfa8e6e9c9bdbf36ad0830d311762328eae37cb4abbb2e19` |

### 📌 Baseline configuration

```json
{
  "model": {
    "dimensions": 384,
    "id": "BGE",
    "revision": null,
    "vectors": "0a1dbd70c9ab2f99ff5a2cbe286b9421f11edec5bce505a5fcfed97f44b8626a"
  }
}
```

### 🧪 Candidate configuration

```json
{
  "model": {
    "dimensions": 384,
    "id": "a8m",
    "revision": "c721113d59a1d91b447450324f51c4b3332c924a",
    "vectors": "f677c8ac938ffc35150f509fdee116c14f01c0d9ec48c422d34ce4df8ad39761"
  }
}
```

### 🧰 Test configuration

```json
{
  "context": {
    "base": "8881042",
    "fallback": null,
    "language": "English",
    "provider": null,
    "retries": 0,
    "roles": "fixed clue interpreter and two-sided board scorer",
    "runtime": "Python 3.12.13, ORT 1.32.0 CPU 3 threads, tokenizers 0.23.3, Apple silicon. ONNX mean pool, L2, no prefixes. Static int8 with special tokens off. A8M/A25M compact default ONNX. XENOVA q8 controls.",
    "sources": {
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
    "timing": "Latency arrays are median and p95 in ms on 60 warmed calls after 10 warmups on random English words, seed 20261219. Truncation uses the full encoder and re-normalization offline. Bytes list tokenizer then model. Node 26.15.1 analyzeEmbeddedBoardPair plus metrics, int8 external indexes, both sides, no calibration for timings. Three warmups then nine different boards, rotating order. Model and index loading excluded.",
    "tokenLimits": null,
    "wordOrdering": "prepare:embedding-candidate, 31294 terms, batches of 64, first 30000 center"
  },
  "domain": "Treats English",
  "fixtures": {
    "identity": "024a60e98f3128c315e32d9511ca3c083cf64a3cc8b3f917befe175fa22577d6",
    "seed": 20261219,
    "split": "screen"
  },
  "outcomeContract": "Local quality and latency, no promotion",
  "requiredContextDimensions": [
    "runtime",
    "timing",
    "wordOrdering",
    "base",
    "sources",
    "provider",
    "tokenLimits",
    "retries",
    "roles",
    "fallback",
    "language"
  ],
  "scoring": {
    "contract": "Cultural Codes and Connector direct cosine with 30k mean centering, median elapsed milliseconds per 25 words and per two-sided 10k analysis"
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| Full screen | `docs/evaluations/association-study/bekko-results.json` | Unavailable |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
