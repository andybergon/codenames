# Gemini 768 with compact association scoring

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-19-treats-compact | 3 · Deep | Human-clue scoring pipeline | complete | $0 | $0 |

The compact policy improved intended recovery on 1,414 turns. The extra increment from the projection alone is uncertain in this split.

**Recommendation:** Keep the fallback for uncached clues and validate with fresh players. The development-selected passing weight increased neutral hits on confirmation.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Provider calls $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | Development split of 1,381 turns. Frozen cached embeddings only., 0 provider calls | Exact | Directional, high variance | Local computation $0 | $0 | $0 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | Replay 1,414 family-separated confirmation turns, compare Python and Node predictions on 7,703 rows and sample warm latency., 0 provider calls | Exact | Comparative within the frozen domain | Local computation $0 | $0 | $0 | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | ✅ Complete |
| 4 · Promotion | Prospective blinded human play would require an independently reviewed protocol. No new human responses or publishing permission. | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | 🟠 Blocked: pricing |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is Gemini int8 with links and rank 16 minus Gemini float32. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 💵 Cost | New paid inference | L2 | L3 | $0 | $0 | $0 | Unavailable | measured |
| 🎯 Task quality | Target recall | L2 | L3 | 0.7055 | 0.7374 | 🟢 0.0319 | 95% CI [0.0127, 0.0568] | measured |
| 🎯 Task quality | First guess agreement | L2 | L3 | 0.6586 | 0.6914 | 🟢 0.0329 | Unavailable | measured |
| 🎯 Task quality | Black card exposure | L2 | L3 | 0.0573 | 0.0467 | 🟢 -0.0106 | Unavailable | measured |
| 🛡️ Reliability | Complete rankings | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| 🎲 Generation stability | Ordered prefix replay | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| ⚡ Latency | medianMs | L2 | L3 | 0.1135 ms | 0.1019 ms | 🟢 -0.0116 ms | Unavailable | measured |
| ⚡ Latency | p95Ms | L2 | L3 | 0.1496 ms | 0.1246 ms | 🟢 -0.025 ms | Unavailable | measured |
| 👥 Human alignment | Human alignment | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| New paid inference | No paid requests in this stage. Previously cached artifacts retain their original costs. |
| Target recall | Mean intended fraction at target count. |
| First guess agreement | Fraction matching the first recorded guess when present. |
| Black card exposure | Fraction with at least one black card in the ranked prefix. |
| Complete rankings | Every confirmation turn returned the requested number of cards, including 185 replayed cache misses. |
| Ordered prefix replay | Across all 7703 rows, Python and Node produced identical top-N orderings using cached inputs. No fresh model call. |
| medianMs | Warm in-process Node scoring on 7004 cached turns. Server-wrapper and direct-reader timings differ in overhead. |
| p95Ms | Warm in-process Node scoring on 7004 cached turns. Server-wrapper and direct-reader timings differ in overhead. |
| Human alignment | Blinded human judgments recorded with their evidence split and eligibility. |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `a3ec6ca76722ef183c5a73b712ab2ebf4cf83b2a294e9329d585767c637d52e3` |
| 🧪 Candidate configuration | `fea339143ec713c76ad042627b9e50eb682ffcb5e708dda835beb0e14dca376e` |
| 🧰 Test configuration | `514cba65c390e105977a844946277b1967d547ef55b3352d3c71ef03a84084a9` |
| 🔗 Comparison control | `dc4edc7f00a6533a43e90ee40c30409e45dc68743b9187c28779cd07ee35abca` |
| 💳 Budget approval scope | `98c01b28e160a0e0edfe0ad4345e588da283c87c669d76cf5dbb72ea716c8897` |

### 📌 Baseline configuration

```json
{
  "model": {
    "file": {
      "bytes": 153925720,
      "sha256": "b856c7f65d03fa89fc1900db2659bc230cd0306012719e23f2003db9c791d850"
    },
    "id": "v1",
    "source": "01d8fbb474bc3dae14f01b222e490eb0053d20ed651a86e6570f8d34f18163a4"
  }
}
```

### 🧪 Candidate configuration

```json
{
  "model": {
    "architecture": "int8 unit rows, clipped link adjustment in units of 1/256, 16-dimensional projected correction",
    "code": {
      "compact-guesser.mjs": "48464e24feda83e6f5f0dac07080722d7d683e6e35f3a544d9e04e6152fa380e",
      "compact-replay.mjs": "c5f7d7bdaffcdfa767c00f31253b027f8c872782f73cc7e5bd90d605360726c9",
      "compact-study.py": "b6a081d41a7123c611a228a6a46d172a32c3a09300f00a0ece20d97dc7dcc15f"
    },
    "files": {
      "int8": {
        "bytes": 82960224,
        "sha256": "fec600ba0842e532b3bc7a0eba4404448545e8da0b6afda28cc6ba21ccd5ee09"
      },
      "pages": {
        "bytes": 5426298,
        "sha256": "6fa4542403848beb40d638a2b99d5e4065b41fbb615ac16987a031d4a0cb79fd"
      },
      "rank16": {
        "bytes": 98304,
        "sha256": "f43a760e59d84c9330d18489b1920dccd7c804f8bca32af682d4ec7549659c4e"
      }
    },
    "id": "int8LinksRank16",
    "training": "4450 Cultural Codes rows. Labels normalized per visible board."
  }
}
```

### 🧰 Test configuration

```json
{
  "context": {
    "dimensions": 768,
    "fallback": "Replay centered cached provider vector, no lexical bonus",
    "input": {
      "code": {
        "graph-pack.py": "69cc174cebd8b616cce84d14ba5285b4d26accdb8607ba35a165a9d5b1935df6",
        "interpretation.py": "526c50ab23a811f8a65b93584a141efa51dc9b713cb7717f7c7da21c5bc8f89b",
        "owner_tables.py": "d4157ea1d0898d5f94ea2e0acdf4873116fe17fdebb0eb1ed17b4f63c48f659d",
        "public_board.py": "da23f4cfbb1b1b3f59633f74501c65e2160fd969d2f36b3bf8f2838d0796ba65",
        "public_features.py": "9f6e4a71dde2d6da5a5ef586f951842715e54dcb084719e562671a9045a38d6b",
        "residual.py": "c9030b2ba4c2191ae7a5a88c740a11fccd6dafcbe3b71cdbe5b4799e72a6328b"
      },
      "features": "ef700058efaa9d5b3a2b3c51fcef39f583493d9121a229be9cb9b3cd653ed177",
      "graph": "dfb71005c9fc5c16656d0049937e1614bef9198bbb9fd7d882b38d3324550a15",
      "providerReplay": "e95866d8488cbcc0b73aecd9aa8387a5768befd63032ff0966fac82852a2aa10",
      "serverReader": "01d8fbb474bc3dae14f01b222e490eb0053d20ed651a86e6570f8d34f18163a4",
      "sources": "fb23f195d2fe25b4a39bc1462730e585561e0f9171a00058aaad10cebbff8b5a",
      "terms": "024a60e98f3128c315e32d9511ca3c083cf64a3cc8b3f917befe175fa22577d6"
    },
    "locale": "en",
    "modelId": "google/gemini-embedding-2",
    "noise": "none",
    "provider": null,
    "retries": 0,
    "roles": [
      "human clue giver",
      "automated guesser"
    ],
    "temperature": null,
    "ties": "Lexical",
    "tokenLimits": null,
    "transport": "local Node, precomputed vector cache",
    "vocabulary": 30000
  },
  "domain": "Treats English research",
  "fixtures": {
    "identity": "fb23f195d2fe25b4a39bc1462730e585561e0f9171a00058aaad10cebbff8b5a",
    "mask": "SHA-256 approximate clue family, fold 0, all remaining words.",
    "rows": 1414,
    "split": "research-confirmation"
  },
  "outcomeContract": "Local replay and simulation only. No human promotion evidence.",
  "requiredContextDimensions": [
    "roles",
    "transport",
    "dimensions",
    "vocabulary",
    "modelId",
    "input",
    "fallback",
    "ties",
    "temperature",
    "retries",
    "provider",
    "tokenLimits",
    "locale",
    "noise"
  ],
  "scoring": {
    "contract": "Mean intended fraction at target count. Resample paired clue families 5000 times with seed 12192026."
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| Paired pack replay | `docs/evaluations/association-study/graph-pack.json` | Unavailable |
| Node reader, latency and policy | `docs/evaluations/association-study/compact-node.json` | Unavailable |
| Grouped sensitivity | `docs/evaluations/association-study/generalization.json` | Unavailable |
| Two compact pipeline simulations | `docs/evaluations/association-study/byte-check.json` | Unavailable |
| Exploratory combined signals | `docs/evaluations/association-study/combination.json` | Unavailable |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
