# Do human-clue guessers transfer to bot play?

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-19-treats-games | 3 · Deep | Guesser policy including its confidence rule | complete | $0 | $0 |

With BGE clues the compact guesser lost 0.011 friendly cards per turn against direct Gemini and won 484 of 1,024 contests. With four-model clues it won 330 of 1,024.

**Recommendation:** Keep BGE for its bot partner. Evaluate the compact table separately on clues from people.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Provider calls $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | Check exact parity on 24 BGE analyses, 40 practice games and 10 repeated games, 0 provider calls | Exact | Directional, high variance | Local computation $0 | $0 | $0 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | Play 512 paired games per configuration and 512 different boards in both directions per clue giver. Run a separate matched first-pick timing test, 0 provider calls | Exact | Comparative within the frozen domain | Local computation $0 | $0 | $0 | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | ✅ Complete |
| 4 · Promotion | Prospective blinded human play would require an independently reviewed protocol. No new human responses or publishing permission. | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | 🟠 Blocked: pricing |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is Portable SWOW byte table with fixed thresholds minus Cached Gemini with dynamic thresholds. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 💵 Cost | New paid inference | L2 | L3 | $0 | $0 | $0 | Unavailable | measured |
| 🎮 Gameplay | BGE · correctCardsPerTurn | L2 | L3 | 0.9108 | 0.8997 | 🔴 -0.0111 | 95% CI [-0.0215, -0.0007] | measured |
| 🎮 Gameplay | BGE · meanTurnsPerGame | L2 | L3 | 14.76 | 14.79 | 0.0371 | 95% CI [-0.2656, 0.3262] | measured |
| 🎮 Gameplay | BGE · wrongTeamHitsPerGame | L2 | L3 | 0.5449 | 0.6797 | 🔴 0.1348 | 95% CI [0.0508, 0.2168] | measured |
| 🎮 Gameplay | BGE · neutralHitsPerGame | L2 | L3 | 0.9824 | 1.18 | 🔴 0.1953 | 95% CI [0.082, 0.3066] | measured |
| 🎮 Gameplay | BGE · assassinRate | L2 | L3 | 0.1035 | 0.1113 | 🔴 0.0078 | 95% CI [-0.0234, 0.041] | measured |
| 🎮 Gameplay | BGE · fallbackClueRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | BGE · stallRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | BGE · win share | L2 | L3 | 0.5273 | 0.4727 | 🔴 -0.0547 | 95% CI [-0.1016, -0.0078] | measured |
| 🎮 Gameplay | Four-model · correctCardsPerTurn | L2 | L3 | 1.12 | 1.05 | 🔴 -0.0719 | 95% CI [-0.0792, -0.065] | measured |
| 🎮 Gameplay | Four-model · meanTurnsPerGame | L2 | L3 | 13.91 | 14.95 | 1.04 | 95% CI [0.918, 1.16] | measured |
| 🎮 Gameplay | Four-model · wrongTeamHitsPerGame | L2 | L3 | 0 | 0.0078 | 🔴 0.0078 | 95% CI [0.002, 0.0156] | measured |
| 🎮 Gameplay | Four-model · neutralHitsPerGame | L2 | L3 | 0.0039 | 0.0195 | 🔴 0.0156 | 95% CI [0.0039, 0.0293] | measured |
| 🎮 Gameplay | Four-model · assassinRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | Four-model · fallbackClueRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | Four-model · stallRate | L2 | L3 | 0 | 0 | 0 | 95% CI [0, 0] | measured |
| 🎮 Gameplay | Four-model · win share | L2 | L3 | 0.6777 | 0.3223 | 🔴 -0.3555 | 95% CI [-0.4004, -0.3105] | measured |
| 🛡️ Reliability | Completed paired games | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| 🎲 Generation stability | Warmup replay | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| ⚡ Latency | medianUs | L2 | L3 | 117.5 µs | 4.83 µs | 🟢 -112.7 µs | Unavailable | measured |
| ⚡ Latency | p95Us | L2 | L3 | 152.6 µs | 7.12 µs | 🟢 -145.5 µs | Unavailable | measured |
| 👥 Human alignment | Human alignment | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| New paid inference | No paid requests in this stage. Previously cached artifacts retain their original costs. |
| BGE · correctCardsPerTurn | Friendly cards per turn when both teams use this method. The interval describes the paired difference. |
| BGE · meanTurnsPerGame | Mean turns per game when both teams use this method. The interval describes the paired difference. |
| BGE · wrongTeamHitsPerGame | Opponent hits per game when both teams use this method. The interval describes the paired difference. |
| BGE · neutralHitsPerGame | Neutral hits per game when both teams use this method. The interval describes the paired difference. |
| BGE · assassinRate | Vet endings per game when both teams use this method. The interval describes the paired difference. |
| BGE · fallbackClueRate | Fallback clue rate when both teams use this method. The interval describes the paired difference. |
| BGE · stallRate | Incomplete games when both teams use this method. The interval describes the paired difference. |
| BGE · win share | Head-to-head contests. The baseline share is the fraction won by direct Gemini. This interval covers the difference in win shares. |
| Four-model · correctCardsPerTurn | Friendly cards per turn when both teams use this method. The interval describes the paired difference. |
| Four-model · meanTurnsPerGame | Mean turns per game when both teams use this method. The interval describes the paired difference. |
| Four-model · wrongTeamHitsPerGame | Opponent hits per game when both teams use this method. The interval describes the paired difference. |
| Four-model · neutralHitsPerGame | Neutral hits per game when both teams use this method. The interval describes the paired difference. |
| Four-model · assassinRate | Vet endings per game when both teams use this method. The interval describes the paired difference. |
| Four-model · fallbackClueRate | Fallback clue rate when both teams use this method. The interval describes the paired difference. |
| Four-model · stallRate | Incomplete games when both teams use this method. The interval describes the paired difference. |
| Four-model · win share | Head-to-head contests. The baseline share is the fraction won by direct Gemini. This interval covers the difference in win shares. |
| Completed paired games | Every paired game finished within the limit. No fallback clue was required. |
| Warmup replay | Each timed first pick or pass matched its warmup decision in every round. |
| medianUs | In-memory first decision on 512 random queries with 25 cards each, repeated eight times after warmup. No file load, rendering or network. |
| p95Us | In-memory first decision on 512 random queries with 25 cards each, repeated eight times after warmup. No file load, rendering or network. |
| Human alignment | Blinded human judgments recorded with their evidence split and eligibility. |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `ba2b638ded52b848975d72f4d81c3a59519bb96f64306709722fd0f35707fb7d` |
| 🧪 Candidate configuration | `3720740b4f8a2915c06b3a8300316aabd82a60016fe51023655f7b930c0d5c71` |
| 🧰 Test configuration | `e0ecd88019d09d5d68d479fc342747d2f6293adac3402dc041aec3eeaefe4e96` |
| 🔗 Comparison control | `dd1c994fa00f7b0979e5e69ac40c3b8a6be34e2d58ac2a3be7a05746014ded09` |
| 💳 Budget approval scope | `8f067b553ab4489a27fba7d16a8a5ad0f8d09ed21baefd4205c05e5bd81ae1f0` |

### 📌 Baseline configuration

```json
{
  "model": {
    "dimensions": 768,
    "id": "gemini",
    "thresholds": "dynamic"
  }
}
```

### 🧪 Candidate configuration

```json
{
  "model": {
    "bits": 8,
    "id": "portable",
    "thresholds": "cooperative"
  }
}
```

### 🧰 Test configuration

```json
{
  "context": {
    "bonus": "pass",
    "cacheMiss": "No misses permitted",
    "centering": 30000,
    "code": {
      "guesser-games.mjs": "19e786542922266b2f226ac54e0b48aeeefcbc35a72631724b7cad86e852af66",
      "summarize-guesser-games.mjs": "dd95165cc93504babcd374c530dd7227cb8e0bc6773e3aa7d9bfb7c05632fc65"
    },
    "iterations": 10000,
    "locale": "en",
    "node": "v26.15.1",
    "noise": "none",
    "owners": [
      "bge",
      "four-legal"
    ],
    "protocol": "5532469a0df0ed8c82131cf989396de5fb63e871c1399ebe88abbc370a894858",
    "provider": null,
    "retries": 0,
    "roles": [
      "bot clue giver",
      "bot guesser"
    ],
    "source": {
      ".cache/play-packs/google.bin": "b856c7f65d03fa89fc1900db2659bc230cd0306012719e23f2003db9c791d850",
      ".cache/strategy-study/mobile/norms/decision.bin": "5a966cbeb4b20dfe7d7a861ce487ce66dc3795d1d925501ec42116235a07d53a",
      ".cache/strategy-study/mobile/norms/decision.json": "7188e63b62fe6b4289fd035903a926ae8821eab414c87c216728b75974820f71",
      ".cache/strategy-study/mobile/norms/lookup.json": "095397db3efba4b107963edaa14d5593f2b4388fedf71eaf1741eb52cf4ac41b",
      ".cache/strategy-study/owner/manifest.json": "6b1eadfd693dea37870c7e57fa65eb064da32c3e17aa580378db66f04dcfd2f9",
      "scripts/association-study/decision-reader.mjs": "c6a1b2d9511bffcca05650b66dcd1236ce39b5f5bcbaea6739370650efaa4167",
      "scripts/association-study/listener-search.mjs": "bb06162a2dbf56a3268650360ee981a2a3e84fa8954a60bc7290833a1822b4d4",
      "scripts/benchmark-statistics.mjs": "3c2011cdb0e2fbfda31109876394dc3eee18bd4b27bb6fc5c250d3de0f9a320b",
      "server/cloud-inference.js": "92a9f4b269ff0c76c292083c82676b5d94c9b89fb609da3c5299894990ff7671",
      "server/play-pack.js": "01d8fbb474bc3dae14f01b222e490eb0053d20ed651a86e6570f8d34f18163a4",
      "src/board-share.js": "c5760a235e45c17296f801e8b15d2562ed64ef1b87d18d63f8bcd7e1f6f9aaf7",
      "src/gameplay.js": "50d579cd2d9196722e0d86621025946b28439ce86a8811599010ea72ee2fb8f1",
      "src/model.js": "8a6a5e0085e51208add5a1f604e6db653d098c4b2f1e017fde5cad35816c6f0a",
      "src/play/bots.js": "832c6a9b89f7c8749973edd7a45e5d05bdcb1d8e69b83e2ed42b21ef28a56736",
      "src/play/game-state.js": "c65ffa69648aeb6e95948323f7f381268a1c11f696e57661920d42f87be4995a",
      "src/play/settings.js": "b2b8263fee9ed2778a2e5ac63f0471edb392d3e15c543ca2c2fe479e0f122e70"
    },
    "tokenLimits": null,
    "transport": "Node and precomputed card scores"
  },
  "domain": "Treats English research",
  "fixtures": {
    "boards": 512,
    "duel": [
      14601,
      15112
    ],
    "identity": [
      "748c8343e9f84f54511c049d9656816073ce5d5a58e3cc090debfe4f8ce857fd",
      "18a3e74c1b22d57c5c2793a3e0be53fe4df3ff75eb836faa4c979a931d88116e",
      "15697e8f63c521bede11cd64a9b284ff2abac428b67710ac4d845f19a924e0c4",
      "f41c60157f26bd4bf066e5dce1f51302439045f4b0b1d396813d13ab69ed6d42",
      "fe1a5d5d480e6fd1ad8ec340f1f3cf132717708e8f252d7c5f981ed175d85cf7",
      "7712fd1fc1b823823bab16a1922931a90d2b61cf526a75d5a70b21645033f291"
    ],
    "paired": [
      14001,
      14512
    ],
    "split": "generated",
    "visible": "All public remaining words, clue and declared count. Dynamic thresholds also see remaining agent counts."
  },
  "outcomeContract": "Local replay and simulation only. No human promotion evidence.",
  "requiredContextDimensions": [
    "transport",
    "roles",
    "source",
    "protocol",
    "code",
    "cacheMiss",
    "centering",
    "bonus",
    "node",
    "owners",
    "iterations",
    "retries",
    "provider",
    "tokenLimits",
    "locale",
    "noise"
  ],
  "scoring": {
    "contract": "Compare both teams using the same policy on paired boards. Contests swap guessers on a separate set of boards. Resample whole boards. The server BGE control is separate. This forces both human-clue policies to interpret bot clues."
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| Frozen comparison | `docs/evaluations/association-study/guesser-games-protocol.json` | Unavailable |
| Complete competitive games | `docs/evaluations/association-study/guesser-games.json` | Unavailable |
| Matched first pick or pass timing | `docs/evaluations/association-study/guesser-speed.json` | Unavailable |
| Constructed public examples | `docs/evaluations/association-study/decision-examples.json` | Unavailable |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
