# Recovery of intended word pairs outside the original studies

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-19-treats-external | 3 · Deep | Association ranker | complete | $0 | $0 |

The primary Local minus Gemma comparison gained 1.97 points on 1,444 new experiment 4 clues. The clue-family interval included zero. Adding SWOW separately lifted local recall to 67.62%.

**Recommendation:** The graph is useful for ranking. Keep it private, distinguish guessing from identifying targets, and test fresh human play before deployment.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Provider calls $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | Verify original predictions, prior association features, content hashes and reversed word order., 0 provider calls | Exact | Directional, high variance | Local computation $0 | $0 | $0 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | Evaluate 240 and 1,444 human clues across two more experiments with fixed Cultural Codes coefficients. Score 232 matched prompts against anonymous panel totals., 0 provider calls | Exact | Comparative within the frozen domain | Local computation $0 | $0 | $0 | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | ✅ Complete |
| 4 · Promotion | Prospective blinded human play would require an independently reviewed protocol. No new human responses or publishing permission. | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | 🟠 Blocked: pricing |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is Local mixture without SWOW minus Direct Gemma. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 💵 Cost | New paid inference | L2 | L3 | $0 | $0 | $0 | Unavailable | measured |
| 🎯 Task quality | all recall | L2 | L3 | 0.6364 | 0.6562 | 🟢 0.0197 | 95% CI [-0.0083, 0.0452] | measured |
| 🎯 Task quality | all exact | L2 | L3 | 0.3726 | 0.3747 | 🟢 0.0021 | 95% CI [-0.0512, 0.0461] | measured |
| 🎯 Task quality | differentBoards recall | L2 | L3 | 0.6561 | 0.6616 | 🟢 0.0054 | 95% CI [-0.0348, 0.0393] | measured |
| 🎯 Task quality | differentBoards exact | L2 | L3 | 0.4178 | 0.395 | 🔴 -0.0229 | 95% CI [-0.1013, 0.0388] | measured |
| 🛡️ Reliability | Coverage | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| 🎲 Generation stability | Reversed public cards | L2 | L3 | 100.0% | 100.0% | 0% | Unavailable | measured |
| ⚡ Latency | Batch medianMs | L2 | L3 | 0.202 ms | 0.7282 ms | 🔴 0.5262 ms | Unavailable | measured |
| ⚡ Latency | Batch p95Ms | L2 | L3 | 0.2514 ms | 0.762 ms | 🔴 0.5106 ms | Unavailable | measured |
| 👥 Human alignment | Human alignment | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| New paid inference | No paid requests in this stage. Previously cached artifacts retain their original costs. |
| all recall | Fraction of target words among the two predictions. Sample of 1444 clues. |
| all exact | Fraction retrieving both targets. Sample of 1444 clues. |
| differentBoards recall | Fraction of target words among the two predictions. Sample of 919 clues. |
| differentBoards exact | Fraction retrieving both targets. Sample of 919 clues. |
| Coverage | All 1,444 experiment 4 prompts have two output cards. |
| Reversed public cards | Reversing row and card order leaves the two predictions unchanged. |
| Batch medianMs | 30 timed Python batches over 1,684 prompts. Resident associations and projections. Excludes inference, input and output. |
| Batch p95Ms | 30 timed Python batches over 1,684 prompts. Resident associations and projections. Excludes inference, input and output. |
| Human alignment | Blinded human judgments recorded with their evidence split and eligibility. |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `cc3dfa97cd93bcd9e73b5fd06075e2dbfcedfd8a4fde1cd651c8751c1dae67bc` |
| 🧪 Candidate configuration | `c61d705465b4c732fda0982fcb6072de06ff11f9c3ae7410979a1f7c7902b9aa` |
| 🧰 Test configuration | `8c6d19563b3104e852e76f899aec96aa6e82cabcca4700d6c2554f5d509914bb` |
| 🔗 Comparison control | `2a209f0910c607dc0b6e5e83c3d03ae5ae23025129e82e17db70df1dda0365d1` |
| 💳 Budget approval scope | `3c9ddc1456c2be21b40a8f37ac6321bf3650c488d9b3a2debc0cb297339a12d2` |

### 📌 Baseline configuration

```json
{
  "model": {
    "dimensions": 768,
    "id": "gemma"
  }
}
```

### 🧪 Candidate configuration

```json
{
  "model": {
    "fit": "4668e0acf65fa053973657816d110a21bc894ab8750c7aca705b0ddca8ec26b4",
    "id": "local",
    "recipe": [
      [
        "gemma_cos",
        "conceptnet",
        "conceptnetShared",
        "edinburgh",
        "reverse",
        "edinburghShared",
        "compound",
        "florida",
        "floridaReverse",
        "floridaShared",
        "freeForward",
        "freePrior",
        "freeReverse",
        "linkForward",
        "linkPrior",
        "linkReverse",
        "freeOverlap",
        "linkOverlap"
      ],
      "gemma"
    ],
    "residual": 16,
    "step": 0.05
  }
}
```

### 🧰 Test configuration

```json
{
  "context": {
    "centering": 30000,
    "code": {
      "association-tokens.py": "866979501e9ba2edb21eda3caaebe13afe4e61479f51aedb1ad6c1cf4c6cfc00",
      "association_graph.py": "db06d7260fd0a1529b9e7c38d333c493feb3bf8b335877e4c243512f60db4500",
      "mobile_associations.py": "86c63d095782c2315646a8ef8af6793ce527bd9f2146e5a5902b8966c8ecce44",
      "public_board.py": "da23f4cfbb1b1b3f59633f74501c65e2160fd969d2f36b3bf8f2838d0796ba65",
      "transfer-clues.py": "6f576f72a35bab7a7cfc077873866ec6b8fc1c37a711f39a009a1572f6068c3e",
      "transfer-extend.py": "e55982f59ce3a22feb761e509c5593f544598089744016cf5f2975ec28ac438e",
      "transfer_inputs.py": "f19ee2be3af39d6b5421ec31ccab6413fe1fc0d49c7abd6fbd1f73125dbfdc4f",
      "transfer_models.py": "4e2bbd00ff41ea933cba3f62cb2152354d78eb3cbdc9b666c79dfcde354a47f7"
    },
    "locale": "en",
    "noise": "none",
    "protocol": "00a4ddbad716dac5a0ae1444d723fa8bd78c108fcd04661ecdaa198ef1824d55",
    "provider": null,
    "retries": 0,
    "roles": [
      "human clue giver",
      "bot ranker"
    ],
    "source": {
      "coverage": {
        "completeGuesses": 7424,
        "expected": 7680,
        "includedListeners": 32,
        "matchedClues": 232,
        "strictListeners": 31
      },
      "files": {
        "pairs.json": "5475f6bda7d415e82e991dded2a3157a037ecf300b0898c1d2b348958a7ab85c",
        "r123.csv": "2abcec263a2f9e9e3edf7711761b54e18b379a7b46e18eec138a4d14df4c7fc4",
        "words.json": "00712aa97b608676a0647032af5755fc8997a90a1745aee9c847a5aaf8fcb24e"
      },
      "inputs": {
        "analysis/experiment2.Rmd": "e18b4608ddac7a85b2f196b8213da35e06bdea31",
        "exp1/model_input/swow_strengths.csv": "3520efc800734dd1f24213c554b8b783ebe94f4b",
        "exp2/boards.json": "1519740303e8b848427e393d57cd0247b621b2fe",
        "exp2/cleaned.csv": "bd3f05ab9b07e3e5a1c7d129f6dae0e93ac4f0cf",
        "exp2/listener.csv": "3c1ffb887acfd7ca4f44572d0137b60d55e36f66",
        "exp4/boards.json": "ce5b154c184a55ee0ae77a5bd44b34d566274015",
        "exp4/cleaned_clueFinalOnly.csv": "531bd5c83b97bd812e42b7923938469b560a9bad"
      },
      "protocol": "00a4ddbad716dac5a0ae1444d723fa8bd78c108fcd04661ecdaa198ef1824d55",
      "script": "f19ee2be3af39d6b5421ec31ccab6413fe1fc0d49c7abd6fbd1f73125dbfdc4f",
      "source": "8d824794d623adf4dd19cbff13d987d539b19c5e"
    },
    "tokenLimits": null,
    "transport": "Local cached features"
  },
  "domain": "Treats English research",
  "fixtures": {
    "identity": {
      "coverage": {
        "completeGuesses": 7424,
        "expected": 7680,
        "includedListeners": 32,
        "matchedClues": 232,
        "strictListeners": 31
      },
      "files": {
        "pairs.json": "5475f6bda7d415e82e991dded2a3157a037ecf300b0898c1d2b348958a7ab85c",
        "r123.csv": "2abcec263a2f9e9e3edf7711761b54e18b379a7b46e18eec138a4d14df4c7fc4",
        "words.json": "00712aa97b608676a0647032af5755fc8997a90a1745aee9c847a5aaf8fcb24e"
      },
      "inputs": {
        "analysis/experiment2.Rmd": "e18b4608ddac7a85b2f196b8213da35e06bdea31",
        "exp1/model_input/swow_strengths.csv": "3520efc800734dd1f24213c554b8b783ebe94f4b",
        "exp2/boards.json": "1519740303e8b848427e393d57cd0247b621b2fe",
        "exp2/cleaned.csv": "bd3f05ab9b07e3e5a1c7d129f6dae0e93ac4f0cf",
        "exp2/listener.csv": "3c1ffb887acfd7ca4f44572d0137b60d55e36f66",
        "exp4/boards.json": "ce5b154c184a55ee0ae77a5bd44b34d566274015",
        "exp4/cleaned_clueFinalOnly.csv": "531bd5c83b97bd812e42b7923938469b560a9bad"
      },
      "protocol": "00a4ddbad716dac5a0ae1444d723fa8bd78c108fcd04661ecdaa198ef1824d55",
      "script": "f19ee2be3af39d6b5421ec31ccab6413fe1fc0d49c7abd6fbd1f73125dbfdc4f",
      "source": "8d824794d623adf4dd19cbff13d987d539b19c5e"
    },
    "split": "external",
    "turns": 1444,
    "visible": "All twenty displayed words and normalized clue only. Fixed count two."
  },
  "outcomeContract": "Local replay and simulation only. No human promotion evidence.",
  "requiredContextDimensions": [
    "transport",
    "roles",
    "source",
    "protocol",
    "code",
    "centering",
    "retries",
    "provider",
    "tokenLimits",
    "locale",
    "noise"
  ],
  "scoring": {
    "contract": "Pair the same clues. Mean target recall at two. Use 5,000 clue-family resamples and separately resample the ten boards. Identifying a pair and matching a human guess are distinct tasks."
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| Frozen comparison | `docs/evaluations/association-study/transfer-clues-protocol.json` | Unavailable |
| External targets, panel and coverage | `docs/evaluations/association-study/transfer-clues.json` | Unavailable |
| Additional graph on prior fixtures | `docs/evaluations/association-study/extra-associations.json` | Unavailable |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
