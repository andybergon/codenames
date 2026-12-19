# Portable guess and pass decisions

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-19-treats-stopping | 3 · Deep | Guesser ranking and stopping | complete | $0 | $0 |

At matched planned activity, the byte strategy recovered 4.7% more friendly cards and hit fewer neutral and black cards over 7,703 turns. A separate 1,414-turn binary test was inconclusive by clue family.

**Recommendation:** Keep this as a private trial. Collect fresh human games before changing default behavior.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Provider calls $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | Replay the original ordered picks and verify conditional subset probabilities against direct enumeration., 0 provider calls | Exact | Directional, high variance | Local computation $0 | $0 | $0 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | Use 25 outer fits and 100 two-way inner fits for training-only calibration. Compare both approaches on the same turns and report the separately trained binary., 0 provider calls | Exact | Comparative within the frozen domain | Local computation $0 | $0 | $0 | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | ✅ Complete |
| 4 · Promotion | Prospective blinded human play would require an independently reviewed protocol. No new human responses or publishing permission. | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | 🟠 Blocked: pricing |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is Byte association scores and calibrated stopping minus Direct Gemini and dynamic thresholds. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 💵 Cost | New paid inference | L2 | L3 | $0 | $0 | $0 | Unavailable | measured |
| 🎮 Gameplay | goals | L2 | L3 | 0.8168 | 0.8549 | 🟢 0.038 | 95% CI [0.0279, 0.0487] | measured |
| 🎮 Gameplay | intended | L2 | L3 | 0.7556 | 0.8036 | 🟢 0.048 | 95% CI [0.0372, 0.0596] | measured |
| 🎮 Gameplay | black | L2 | L3 | 0.037 | 0.0295 | 🟢 -0.0075 | 95% CI [-0.0115, -0.0039] | measured |
| 🎮 Gameplay | neutral | L2 | L3 | 0.1637 | 0.1358 | 🟢 -0.0279 | 95% CI [-0.0361, -0.0201] | measured |
| 🎮 Gameplay | noPick | L2 | L3 | 0.0151 | 0.0143 | 🟢 -0.0008 | 95% CI [-0.0036, 0.002] | measured |
| 🎯 Task quality | Planned attempts | L2 | L3 | 1.02 | 1.02 | 0.001 | Unavailable | measured |
| 🛡️ Reliability | In-bank coverage | L2 | L3 | 0.9213 | 0.9213 | 0 | Unavailable | measured |
| 🎲 Generation stability | Ordering replay | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| ⚡ Latency | median lookup | L2 | L3 | 113.5 µs | 3.96 µs | 🟢 -109.5 µs | Unavailable | measured |
| ⚡ Latency | p95 lookup | L2 | L3 | 149.6 µs | 6.42 µs | 🟢 -143.2 µs | Unavailable | measured |
| 👥 Human alignment | Human alignment | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| New paid inference | No paid requests in this stage. Previously cached artifacts retain their original costs. |
| goals | Mean correct cards before the turn ends. |
| intended | Mean intended words found before the turn ends. |
| black | Fraction of turns hitting a black card. |
| neutral | Fraction of turns hitting a neutral card. |
| noPick | Fraction of turns passing before guessing. |
| Planned attempts | Count before zeroing subsequent attempts after the first error. |
| In-bank coverage | Share of public board turns with a cached row. |
| Ordering replay | Agreement on top picks in the original Python and Node checks. Current implementation also matches all attempt counts. |
| median lookup | Different paths. The original Node engine awaits the server wrapper and returns scores. The new reader returns an order and count in memory. Different warmup lengths. Diagnostic only. |
| p95 lookup | Different paths. The original Node engine awaits the server wrapper and returns scores. The new reader returns an order and count in memory. Different warmup lengths. Diagnostic only. |
| Human alignment | Blinded human judgments recorded with their evidence split and eligibility. |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `9c0f05297e906757c4791600b2eb019db10a38f0e6d4a71303dbbc412f5155f0` |
| 🧪 Candidate configuration | `708e0d76037b410d87d08708434cc15fa8bec805ab6f4be16467b34141b13ad6` |
| 🧰 Test configuration | `e22441d1cbf845aa254dcb0c5917c611735836dd55fe5efeee304285dad8a65b` |
| 🔗 Comparison control | `e1ae8d18d277e417c71aaa0918e632f78579c7969aee45259da17c0696e1bbe6` |
| 💳 Budget approval scope | `bab6c805b6b449e2d993ceda4c2cfc7d889d8109aaa1d785ad1254d5b243edc5` |

### 📌 Baseline configuration

```json
{
  "model": {
    "dynamic": true,
    "id": "gemini",
    "source": "a35f9f9af75f58fdbec86b04ee569b6e02a66345211f0ed88f260d6d11ef716b"
  }
}
```

### 🧪 Candidate configuration

```json
{
  "model": {
    "bits": 8,
    "id": "matched",
    "model": "mobile",
    "plannedActivity": 1.0,
    "residual": 16,
    "step": 0.05
  }
}
```

### 🧰 Test configuration

```json
{
  "context": {
    "cacheMiss": "Direct Gemini v1",
    "centering": 30000,
    "code": {
      "compact-replay.mjs": "c5f7d7bdaffcdfa767c00f31253b027f8c872782f73cc7e5bd90d605360726c9",
      "decision-scores.py": "2de87dfe71ed419a7a3c4f11f21244802604711be911b11812a38d8da20ac510",
      "decision_policy.py": "84cdf62aaf17f91fc005bfa4ced28f1b8193ff5f0a033350d25bc50b603cae89",
      "evaluate-decisions.py": "40edce112d962e70a27d4128fc711a057101f7a5c826f1ea4288f6b35461a7c8",
      "generalization.py": "5c9348e73d20360c129213a131ef9f38379ef56fc20006029e10bcbafe57a9a7",
      "mobile-pack.py": "6c81ed4cd3146fc1a54236c6c7879cf9cd6dfd61b0b8ca2a57613a917b87e76c",
      "mobile_associations.py": "86c63d095782c2315646a8ef8af6793ce527bd9f2146e5a5902b8966c8ecce44"
    },
    "locale": "en",
    "noise": "none",
    "protocol": "8b0f5f86980131642dd930c00ab8f0975b5c35b726d3b6007818293801bf75a8",
    "provider": null,
    "retries": 0,
    "roles": [
      "human clue giver",
      "bot guesser"
    ],
    "source": "18c40793b12bef0498eaa320581241c92e7d3ce99893a42419952282020142f2",
    "tokenLimits": null,
    "transport": "Node and offline tables"
  },
  "domain": "Treats English research",
  "fixtures": {
    "identity": "18c40793b12bef0498eaa320581241c92e7d3ce99893a42419952282020142f2",
    "split": "crossed-confirmation",
    "turns": 7703,
    "visible": "All public remaining words, clue and intended count only."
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
    "retries",
    "provider",
    "tokenLimits",
    "locale",
    "noise"
  ],
  "scoring": {
    "contract": "Stop at the first neutral or black hit or pass. No bonus or score pressure. Intervals use 5000 whole-clue-family resamples. Report intervals by board in the source too."
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| Frozen stopping protocol | `docs/evaluations/association-study/decision-protocol.json` | Unavailable |
| Activity, goals, safety and intervals | `docs/evaluations/association-study/decisions.json` | Unavailable |
| Cross-language checks | `docs/evaluations/association-study/decision-node.json` | Unavailable |
| Baseline server timings | `docs/evaluations/association-study/compact-node.json` | Unavailable |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
