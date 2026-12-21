# Italian E5 with associations versus Italian E5

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-21-treats-it-links | 2 · Screen | Play decision engine | complete | $0 | $0 |

With BGE-M3, -0.061 correct cards per turn. The test used simulated partners.

**Recommendation:** Keep E5.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Local computation and included subscription usage $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | Paired complete games on 256 new boards with BGE-M3 and self-play, with 128 swapped duels and a separate typed diagnostic., 69 provider calls | Exact | Directional, high variance | Local computation and included subscription usage $0 | $0 | $0 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | A new sample with different partners, stability and latency checks. No paid stage planned. | Unavailable | Comparative within the frozen domain | Incremental deep evidence Unavailable | Unavailable | Unavailable | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | 🟠 Blocked: pricing |
| 4 · Promotion | A blinded comparison with new human players before a human quality claim. | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | ⚪ Planning only |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is Italian E5 with associations minus Italian E5. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 🎮 Gameplay | Correct cards | L2 | L2 | 1.14 cards/turn | 1.08 cards/turn | 🔴 -0.0611 cards/turn | 95% CI [-0.0951, -0.0264]; n=256 | measured |
| 🎮 Gameplay | Wrong team | L2 | L2 | 0.0841 cards/turn | 0.1651 cards/turn | 🔴 0.081 cards/turn | 95% CI [0.0654, 0.0963]; n=256 | measured |
| 🎮 Gameplay | Neutral | L2 | L2 | 0.1478 cards/turn | 0.2062 cards/turn | 🔴 0.0585 cards/turn | 95% CI [0.0415, 0.0755]; n=256 | measured |
| 🎮 Gameplay | Vet losses | L2 | L2 | 0.1406 fraction of games | 0.2266 fraction of games | 🔴 0.0859 fraction of games | 95% CI [0.0195, 0.1485]; n=256 | measured |
| 🎮 Gameplay | Game length | L2 | L2 | 11.52 turns/game | 10.62 turns/game | 🟢 -0.8984 turns/game | 95% CI [-1.39, -0.3945]; n=256 | measured |
| 🎮 Gameplay | Multi-card clues | L2 | L2 | 0.4275 fraction of clues | 0.5592 fraction of clues | 0.1317 fraction of clues | 95% CI [0.106, 0.1572]; n=256 | measured |
| 🎯 Task quality | Entered clues | L2 | L2 | 0.265 fraction | 0.5109 fraction | 🟢 0.2459 fraction | 95% CI [0.1968, 0.2967]; n=128 | measured |
| 👥 Human alignment | Free associations | L2 | L2 | 0.0365 fraction | 0.2377 fraction | 🟢 0.2013 fraction | 95% CI [0.1475, 0.2571]; n=62 | measured |
| 🛡️ Reliability | Forced guesses | L2 | L2 | 0 events | 0 events | 0 events | Unavailable | measured |
| ⚡ Latency | Warm Italian board | L2 | L2 | 61.06 ms | 61.86 ms | 🔴 0.802 ms | n=64 | measured |
| 🎲 Generation stability | Deterministic reruns | L2 | L2 | 1 fraction | 1 fraction | 0 fraction | n=64 | measured |
| 💵 Cost | New metered API spend | L2 | L2 | $0 | $0 | $0 | Unavailable | measured |
| 👥 Human alignment | New player trials | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| Correct cards | Both sides combined with the held-out BGE-M3 listener. |
| Wrong team | Both sides combined with the held-out BGE-M3 listener. |
| Neutral | Both sides combined with the held-out BGE-M3 listener. |
| Vet losses | Both sides combined with the held-out BGE-M3 listener. |
| Game length | Both sides combined with the held-out BGE-M3 listener. |
| Multi-card clues | Both sides combined with the held-out BGE-M3 listener. |
| Entered clues | Target recall across 128 authored groups, eight boards each. |
| Free associations | Mean top-ten recovery over 62 Italian cues, restricted to eligible deck words. No game outcomes. |
| Forced guesses | Backup picks after two successive passes in self-play. |
| Warm Italian board | Paired runs on the same local Node process, 10k clues. |
| Deterministic reruns | Fraction of unchanged opening clue and number pairs. |
| New metered API spend | No metered calls. Previous embedding costs are excluded. Subscription calls consume allowance. |
| New player trials | No new players evaluated generated clues or played the compared versions. |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `ddfcb85b681e442a5abca2a4ef771ce953918b147b257a739897fb6210aa725c` |
| 🧪 Candidate configuration | `ff955d0be93a772ef9ac7e4e0ccd1627da3948fc445e295f4e78e03db6217202` |
| 🧰 Test configuration | `8386723eecc00dae6395b46a6f2aa93fa45d85c58fc7c7dcb33279cc10a1af2d` |
| 🔗 Comparison control | `b8f801d9466b5d432e1bd0e4b2d673f4a90a773068c34d679053b0fdb6ad26ab` |
| 💳 Budget approval scope | `832394845674e9d8717b31c150f57c3f2619a9f8964c2a9babb5a39240d0bbc2` |

### 📌 Baseline configuration

```json
{
  "model": {
    "id": "Italian E5"
  }
}
```

### 🧪 Candidate configuration

```json
{
  "model": {
    "id": "Italian E5 with associations"
  }
}
```

### 🧰 Test configuration

```json
{
  "context": {
    "appBase": "7f2ba65b3238c5550ad28a4e1d946254b3d496a2",
    "automaticFallback": false,
    "candidates": [
      10000,
      3000
    ],
    "compulsory": "Through declared count in transfer. Dynamic aggression in self-play.",
    "extra": [
      "LaBSE",
      "Qwen3 Embedding 0.6B",
      "self"
    ],
    "freeAssociationParticipants": 56,
    "indices": {
      "development": "cb632f2302c8f9141d2efd30da6ac5aac2a981688a1cf773dc667d835a4feacb",
      "frozenAt": "2026-12-21T15:44:05.182405+00:00",
      "inputs": {
        "associates.json": "1bacf1be367365cc32f08dfe9853dab791f94c36f07636efeee07731b65b06f6",
        "grade.npz": "dafac52dcb958517cc3919f6884452cffe2933041bc1ca4b4c1590841354004b",
        "matrix-bge3.bin": "fdfc611867ea4937140343cbc559a5f2780cf9d4f23782f966f4d1ac30054daa",
        "matrix-e5.bin": "5ce9e0583dfd6a7b2dd835ae657edee035d0d52ff89b07b3f0e17d6d18398059",
        "matrix-gemma-en.bin": "5746c13ccf289c8662f6462aae8f505430117824bfe41987d8b33ffcf6c6533b",
        "matrix-gemma.bin": "0b9a7baea19e7ef2a7164ad26a1f4956472a224cd6b7d1e2766cd8f331f8e2b3",
        "matrix-labse.bin": "b832a28d94217def74029dcf16c5b2ebba65c29be934d872fadf6fd78c336348",
        "matrix-mpnet-en.bin": "d584a3828873b46305193a736f6af587072343dcc07bf4c6983e0a7ce8e33b9d",
        "matrix-mpnet.bin": "8c217e4f338f00d5f38fcb1b74be8d2ee2bf691050c5d876ee9cad1dc9f46188",
        "matrix-qwen.bin": "222690c4e06a17c8d9b4aa6b64d464d1d5b5cdcd77a9fda10fe9340270277e64",
        "translation.json": "85ff875001c46650cde49a0c10fa59bac271fd594ad23381213551ff2a30a797"
      },
      "name": "clean30",
      "protocol": "0f70bef4eb968b7f9ee4609a48e777a64c0f1b0b746e9f3a5c030f844635dbd2",
      "reason": "Both finalists improved transfers and self-play versus E5. Clean had higher blind opening scores with all three listeners, fewer Vet hits in that panel and stronger Italian meaning contrasts. Speed2 had fewer Vet losses with the development Qwen encoder. Test Clean alone on reserved boards.",
      "recipe": "clean",
      "scripts": {
        "italian-check.py": "04a6950100936835048af19cf0c4ebea22d3f929e0ff3b9c78f9d195dd2164d6",
        "italian-cues.tsv": "92b09ac0012f19629e723540c292d95e9f583055a646abc8e7ec1b08e9c45a38",
        "italian-extend.py": "ad95dfd6007923b0525a4ebc55951054112678610e3ae7305981fb11c9bbea73",
        "italian-games.mjs": "e80b9f1d2ccebba36dce25a0c407317ea7eb0fbced8ae7843b42dfb3bd4a62c0",
        "italian-links.py": "93de8d5421487e3d997c8e17d706337b5a4a76cb5626f4abc6944a682b07ff2b",
        "italian-results.py": "3650995a30f14d0c6d2267c746d47baf3d76c8fc1dbe8e34918a16afa7514d1e",
        "italian-runtime.mjs": "56cdc5b23dd4d7d7b171fb32e501dba2d6938d5ba38ae9af761d219869a4da5e",
        "italian-typed.mjs": "6eb709691295d20b06da0a058dec8d6aa363a26c08782895a1a1ebb9088a6013"
      },
      "settings": {
        "blend": 0.84,
        "scale": 1.7,
        "tail": 0.34,
        "version": 1,
        "width": 24
      },
      "sha256": "bdcd653e664759614b82e46e4d5ae037cf7d356bc58349646e265561da11154b"
    },
    "language": "it",
    "newPlayers": 0,
    "primary": "BGE-M3",
    "retryCount": 0,
    "roles": [
      "guesser",
      "clue giver"
    ],
    "subscriptionRequests": 69,
    "tokenLimits": null,
    "transport": "Local matrices"
  },
  "domain": "Treats",
  "fixtures": {
    "execution.json": "d98e347f74decf284a6b1bd418b6f34872829545bf359159ca0904f142cb3130",
    "italian-confirmation.json": "cc7e3f0f1ff171a5ed353590161c6947a9f9581e5b0fbfce8b4e5c27299c9783",
    "italian-development.json": "cb632f2302c8f9141d2efd30da6ac5aac2a981688a1cf773dc667d835a4feacb",
    "italian-human-plan.json": "0ce3c8bb07258d37df43b81682cfd9dd7aea3a2612d5578da806126bb1bd52d0",
    "italian-human.json": "9e44301e352863c98342867a2253448f8f31312237600d48206dc5b3d38a831b",
    "italian-performance.json": "040859677cab969e29bf4dc77a528c8b75ce2e386481e32218c156e5def8b5c2",
    "protocol.json": "0f70bef4eb968b7f9ee4609a48e777a64c0f1b0b746e9f3a5c030f844635dbd2",
    "selection.json": "e597944f3a65befa919f9a3a489bf347dd68324c56dc496e75a5644ba5757317"
  },
  "outcomeContract": "Paired complete games on 256 new boards with BGE-M3 and self-play, with 128 swapped duels and a separate typed diagnostic.",
  "requiredContextDimensions": [
    "roles",
    "language",
    "candidates",
    "indices",
    "primary",
    "extra",
    "transport",
    "compulsory",
    "newPlayers",
    "freeAssociationParticipants",
    "subscriptionRequests",
    "tokenLimits",
    "retryCount",
    "automaticFallback",
    "appBase"
  ],
  "scoring": {
    "agreement": "Invalid model decisions score zero",
    "combineSources": false,
    "method": "10,000 paired resamples by board, or by clue for repeated typed tests"
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| aggregate or protocol | `docs/evaluations/language-study/protocol.json` | `0f70bef4eb968b7f9ee4609a48e777a64c0f1b0b746e9f3a5c030f844635dbd2` |
| aggregate or protocol | `docs/evaluations/language-study/selection.json` | `e597944f3a65befa919f9a3a489bf347dd68324c56dc496e75a5644ba5757317` |
| aggregate or protocol | `docs/evaluations/language-study/italian-confirmation.json` | `cc7e3f0f1ff171a5ed353590161c6947a9f9581e5b0fbfce8b4e5c27299c9783` |
| aggregate or protocol | `docs/evaluations/language-study/italian-performance.json` | `040859677cab969e29bf4dc77a528c8b75ce2e386481e32218c156e5def8b5c2` |
| aggregate or protocol | `docs/evaluations/language-study/italian-development.json` | `cb632f2302c8f9141d2efd30da6ac5aac2a981688a1cf773dc667d835a4feacb` |
| aggregate or protocol | `docs/evaluations/language-study/italian-human-plan.json` | `0ce3c8bb07258d37df43b81682cfd9dd7aea3a2612d5578da806126bb1bd52d0` |
| aggregate or protocol | `docs/evaluations/language-study/italian-human.json` | `9e44301e352863c98342867a2253448f8f31312237600d48206dc5b3d38a831b` |
| aggregate or protocol | `docs/evaluations/language-study/execution.json` | `d98e347f74decf284a6b1bd418b6f34872829545bf359159ca0904f142cb3130` |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
