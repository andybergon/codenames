# Italian E5 with separate clue and guess scoring versus Italian E5

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-21-treats-it-owner | 2 · Screen | Play decision engine | complete | $0 | $0 |

With two new simulated guessers, +0.260 correct cards per turn.

**Recommendation:** Use separate clue and guess scoring in the Italian beta.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Static contract, fixture, fingerprint, and estimate validation, 0 provider calls | Exact | Plausibility only | Local computation and included subscription usage $0 | $0 | $0 | Invalid contract, implausible mechanism, or excessive estimate | The harness is valid and the candidate could matter | ✅ Complete |
| 2 · Screen | Paired complete games on 320 boards for each new guesser. Also test BGE-M3 and self-play, 160 side-swapped pairs per transfer partner and the smaller 3k clue bank., 0 provider calls | Exact | Directional, high variance | Local computation and included subscription usage $0 | $0 | $0 | Neutral primary signal, reliability regression, or incomplete pairs | A useful positive signal could change a decision | ✅ Complete |
| 3 · Deep | A new sample with different partners, stability and latency checks. No paid stage planned. | Unavailable | Comparative within the frozen domain | Incremental deep evidence Unavailable | Unavailable | Unavailable | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | 🟠 Blocked: pricing |
| 4 · Promotion | A blinded comparison with new human players before a human quality claim. | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | ⚪ Planning only |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is Italian E5 with separate clue and guess scoring minus Italian E5. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| 🎮 Gameplay | Correct cards | L2 | L2 | 0.6491 cards/turn | 0.9086 cards/turn | 🟢 0.2596 cards/turn | 95% CI [0.2376, 0.2827]; n=320 | measured |
| 🎮 Gameplay | Wrong team | L2 | L2 | 0.2698 cards/turn | 0.1826 cards/turn | 🟢 -0.0873 cards/turn | 95% CI [-0.1007, -0.0739]; n=320 | measured |
| 🎮 Gameplay | Neutral | L2 | L2 | 0.2796 cards/turn | 0.2349 cards/turn | 🟢 -0.0447 cards/turn | 95% CI [-0.0545, -0.035]; n=320 | measured |
| 🎮 Gameplay | Vet losses | L2 | L2 | 0.6047 fraction of games | 0.4234 fraction of games | 🟢 -0.1812 fraction of games | 95% CI [-0.2297, -0.1313]; n=320 | measured |
| 🎮 Gameplay | Game length | L2 | L2 | 11.81 turns/game | 11.29 turns/game | 🟢 -0.5203 turns/game | 95% CI [-1.02, -0.0375]; n=320 | measured |
| 🎮 Gameplay | Multi-card clues | L2 | L2 | 0.4558 fraction of clues | 0.4699 fraction of clues | 0.0141 fraction of clues | 95% CI [-0.0065, 0.0343]; n=320 | measured |
| 🎮 Gameplay | Italian SBERT correct | L2 | L2 | 0.5911 cards/turn | 0.863 cards/turn | 🟢 0.2718 cards/turn | 95% CI [0.2433, 0.3016]; n=320 | measured |
| 🎮 Gameplay | Italian SBERT vet | L2 | L2 | 0.6438 fraction of games | 0.4875 fraction of games | 🟢 -0.1562 fraction of games | 95% CI [-0.225, -0.0844]; n=320 | measured |
| 🎮 Gameplay | DistilUSE correct | L2 | L2 | 0.707 cards/turn | 0.9543 cards/turn | 🟢 0.2473 cards/turn | 95% CI [0.2178, 0.2775]; n=320 | measured |
| 🎮 Gameplay | DistilUSE vet | L2 | L2 | 0.5656 fraction of games | 0.3594 fraction of games | 🟢 -0.2062 fraction of games | 95% CI [-0.275, -0.1375]; n=320 | measured |
| 🎮 Gameplay | BGE-M3 correct | L2 | L2 | 1.12 cards/turn | 1.21 cards/turn | 🟢 0.0832 cards/turn | 95% CI [0.0606, 0.1061]; n=320 | measured |
| 🎮 Gameplay | BGE-M3 vet | L2 | L2 | 0.1594 fraction of games | 0.1031 fraction of games | 🟢 -0.0563 fraction of games | 95% CI [-0.1062, -0.0063]; n=320 | measured |
| 🎮 Gameplay | Self correct | L2 | L2 | 1.31 cards/turn | 1.36 cards/turn | 🟢 0.0523 cards/turn | 95% CI [0.0311, 0.0735]; n=320 | measured |
| 🎮 Gameplay | Self vet | L2 | L2 | 0 fraction of games | 0 fraction of games | 0 fraction of games | 95% CI [0, 0]; n=320 | measured |
| 🛡️ Reliability | Forced guesses | L2 | L2 | 0 events | 0 events | 0 events | Unavailable | measured |
| ⚡ Latency | Warm search | L2 | L2 | 60.42 ms | 64.92 ms | 🔴 4.5 ms | n=64 | measured |
| ⚡ Latency | Warm search p95 | L2 | L2 | 64.94 ms | 69.64 ms | 🔴 4.69 ms | n=64 | measured |
| 🎲 Generation stability | Identical reruns | L2 | L2 | 1 fraction | 1 fraction | 0 fraction | n=64 | measured |
| 👥 Human alignment | Free associations | L2 | L2 | 0.0365 fraction | 0.2377 fraction | 🟢 0.2013 fraction | 95% CI [0.1475, 0.2571]; n=62 | measured |
| 🎯 Task quality | Entered clues | L2 | L2 | 0.265 fraction | 0.5109 fraction | 🟢 0.2459 fraction | 95% CI [0.1968, 0.2967]; n=128 | measured |
| 💵 Cost | New metered API spend | L2 | L2 | $0 | $0 | $0 | Unavailable | measured |
| 👥 Human alignment | New player trials | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| Correct cards | Mean of Italian SBERT and DistilUSE rates on the same boards. |
| Wrong team | Mean of Italian SBERT and DistilUSE rates on the same boards. |
| Neutral | Mean of Italian SBERT and DistilUSE rates on the same boards. |
| Vet losses | Mean of Italian SBERT and DistilUSE rates on the same boards. |
| Game length | Mean of Italian SBERT and DistilUSE rates on the same boards. |
| Multi-card clues | Mean of Italian SBERT and DistilUSE rates on the same boards. |
| Italian SBERT correct | Both sides combined with Italian SBERT as guesser. |
| Italian SBERT vet | Both sides combined with Italian SBERT as guesser. |
| DistilUSE correct | Both sides combined with DistilUSE as guesser. |
| DistilUSE vet | Both sides combined with DistilUSE as guesser. |
| BGE-M3 correct | Both sides combined with BGE-M3 as guesser. |
| BGE-M3 vet | Both sides combined with BGE-M3 as guesser. |
| Self correct | Both sides combined with Self as guesser. |
| Self vet | Both sides combined with Self as guesser. |
| Forced guesses | Backup picks after two successive passes in self-play. |
| Warm search | Repeated 10k opening search with board vectors available. |
| Warm search p95 | Repeated 10k opening search with board vectors available. |
| Identical reruns | Repeated 10k opening search with board vectors available. |
| Free associations | Unchanged guesser from round one. Mean top-ten recovery over 62 Italian cues. No game outcomes. |
| Entered clues | Unchanged guesser from round one. Target recall across 128 authored groups, eight boards each. |
| New metered API spend | No metered calls. Previous embedding costs are excluded. Subscription calls consume allowance. |
| New player trials | No new players evaluated generated clues or played the compared versions. |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `ddfcb85b681e442a5abca2a4ef771ce953918b147b257a739897fb6210aa725c` |
| 🧪 Candidate configuration | `ffc5e3f5ff8a7d1beeaf08d34f3465861a7b1f3bfa0635482d5f2f9e9742a9ef` |
| 🧰 Test configuration | `606648ef00390cd90790100c29e03ddc4469d2eeb0544f1112c09ee5f01fa6e1` |
| 🔗 Comparison control | `f5549522fc1fd4bbf8068f7fae3f3a05ce08caf467db3990b610f753227e5b7c` |
| 💳 Budget approval scope | `db9f25405f5815410409bec7e033f0e6a2998853f8d74a8f5cf9e676a6140ce4` |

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
    "id": "Italian E5 with separate clue and guess scoring"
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
      "BGE-M3",
      "LaBSE",
      "Qwen3 Embedding 0.6B",
      "self"
    ],
    "indices": {
      "bytes": 2696204,
      "frozenAt": "2026-12-21T16:16:49.255642+00:00",
      "guesser": "bdcd653e664759614b82e46e4d5ae037cf7d356bc58349646e265561da11154b",
      "matrices": {
        "matrix-bge3.bin": "fdfc611867ea4937140343cbc559a5f2780cf9d4f23782f966f4d1ac30054daa",
        "matrix-e5.bin": "5ce9e0583dfd6a7b2dd835ae657edee035d0d52ff89b07b3f0e17d6d18398059",
        "matrix-itbert.bin": "6503d64c8b95cfdd24d3182c496b0b34dfddb21158169cbbde4fb33710028830",
        "matrix-labse.bin": "b832a28d94217def74029dcf16c5b2ebba65c29be934d872fadf6fd78c336348",
        "matrix-qwen.bin": "222690c4e06a17c8d9b4aa6b64d464d1d5b5cdcd77a9fda10fe9340270277e64",
        "matrix-use.bin": "ff62e6eed9c32df589ff664c6ce95bd5f66e774457c2017a13b282790fa0663d"
      },
      "name": "vetsure",
      "owner": {
        "blend": 1,
        "extraVet": 0.55,
        "scale": 1.28,
        "tail": 0.32,
        "warnAssociation": 0.92,
        "warnDirect": 1.2,
        "width": 16
      },
      "reason": "With three transfer partners on 128 boards this improved correct cards and reduced wrong, neutral and Vet picks against E5 for each. Across the extra 300 boards with BGE-M3 it averaged 1.208 correct, 0.074 opponent and 0.127 neutral per turn vs 1.180, 0.089 and 0.137 for assuredstrict, with 38 vs 35 Vet losses. The latter was stronger with its own guesser. Favor transfer across partners, accepting the small self-play error increase. Both beat E5 on self-play pace without a Vet loss.",
      "sha256": "83a58849d65a3f450c74478c515c8ee2da4fa5fc553fe78e451488e166f31bed",
      "sources": {
        "docs/evaluations/language-study/italian-confirmation.json": "cc7e3f0f1ff171a5ed353590161c6947a9f9581e5b0fbfce8b4e5c27299c9783",
        "docs/evaluations/language-study/owner-development.json": "d23c838312d96026c9354c639f1f1840f33081e1bcf68d9b54c091c81f7bdb9d",
        "docs/evaluations/language-study/owner-protocol.json": "a403a3941ccd7aca7897ad6176cd3af5017c238a695d5153272a5ea5e5d3ccb8",
        "docs/evaluations/language-study/selection.json": "e597944f3a65befa919f9a3a489bf347dd68324c56dc496e75a5644ba5757317",
        "scripts/language-study/italian-check.py": "04a6950100936835048af19cf0c4ebea22d3f929e0ff3b9c78f9d195dd2164d6",
        "scripts/language-study/italian-games.mjs": "7036454e180b151d1f1ab84d6a77d134ff9174035606bcbc11bbb0c4e0ae1ad4",
        "scripts/language-study/italian-results.py": "3650995a30f14d0c6d2267c746d47baf3d76c8fc1dbe8e34918a16afa7514d1e",
        "scripts/language-study/italian-runtime.mjs": "56cdc5b23dd4d7d7b171fb32e501dba2d6938d5ba38ae9af761d219869a4da5e",
        "scripts/language-study/owner-confirm.py": "a683635ae5a3b26c69f21a26a299bb24db2fb25d17a2b1571c6a583a7475a567",
        "scripts/language-study/owner-study.py": "52229b282fa1e7afb87f6ba55d8b43fb9554d679d372444dba598ed182766999",
        "scripts/language-study/owner-tables.py": "8f4cf6de443ee29539e2ffb66db10fa74064ea4ade2f142eba45c15bfb4d7ac4",
        "src/italian-associations.js": "c377b10ba9d1a26c3df9a1a2d827842673e3a38adb43597f17f3722921fa6289",
        "src/model.js": "caad41ce4f6d38ce7965987d767e56891e0cc3a18a4ef9d5c4b44bf6e83abe6c",
        "src/play/bots.js": "832c6a9b89f7c8749973edd7a45e5d05bdcb1d8e69b83e2ed42b21ef28a56736",
        "src/play/concept-ranking.js": "8876c230ae1e46dd3e7120fce4668b7a3ec05e6a4819e11380e7a78df54fc10f",
        "src/play/game-state.js": "c65ffa69648aeb6e95948323f7f381268a1c11f696e57661920d42f87be4995a",
        "src/play/settings.js": "b2b8263fee9ed2778a2e5ac63f0471edb392d3e15c543ca2c2fe479e0f122e70"
      }
    },
    "language": "it",
    "newPlayers": 0,
    "primary": [
      "Italian SBERT",
      "DistilUSE"
    ],
    "retryCount": 0,
    "roles": [
      "guesser",
      "clue giver"
    ],
    "subscriptionRequests": 0,
    "tokenLimits": null,
    "transport": "Local matrices"
  },
  "domain": "Treats",
  "fixtures": {
    "italian-confirmation.json": "cc7e3f0f1ff171a5ed353590161c6947a9f9581e5b0fbfce8b4e5c27299c9783",
    "italian-human.json": "9e44301e352863c98342867a2253448f8f31312237600d48206dc5b3d38a831b",
    "owner-confirmation.json": "0929f1c3416d682b6957dd8097f2a91a5acdb1ff82dc14467b53a03948824103",
    "owner-development.json": "d23c838312d96026c9354c639f1f1840f33081e1bcf68d9b54c091c81f7bdb9d",
    "owner-performance.json": "838e73bf39b423dfad94df6058ca19b9492753a9afcfa56b0165ffc2d1c14856",
    "owner-protocol.json": "a403a3941ccd7aca7897ad6176cd3af5017c238a695d5153272a5ea5e5d3ccb8",
    "owner-selection.json": "e2c6de9ff95a495c896d55990b359cce02a2776f0c54c4ada3279a6b3d0b9683",
    "protocol.json": "0f70bef4eb968b7f9ee4609a48e777a64c0f1b0b746e9f3a5c030f844635dbd2"
  },
  "outcomeContract": "Paired complete games on 320 boards for each new guesser. Also test BGE-M3 and self-play, 160 side-swapped pairs per transfer partner and the smaller 3k clue bank.",
  "requiredContextDimensions": [
    "roles",
    "language",
    "candidates",
    "primary",
    "extra",
    "indices",
    "transport",
    "newPlayers",
    "compulsory",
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
| aggregate or protocol | `docs/evaluations/language-study/owner-protocol.json` | `a403a3941ccd7aca7897ad6176cd3af5017c238a695d5153272a5ea5e5d3ccb8` |
| aggregate or protocol | `docs/evaluations/language-study/owner-development.json` | `d23c838312d96026c9354c639f1f1840f33081e1bcf68d9b54c091c81f7bdb9d` |
| aggregate or protocol | `docs/evaluations/language-study/owner-selection.json` | `e2c6de9ff95a495c896d55990b359cce02a2776f0c54c4ada3279a6b3d0b9683` |
| aggregate or protocol | `docs/evaluations/language-study/owner-performance.json` | `838e73bf39b423dfad94df6058ca19b9492753a9afcfa56b0165ffc2d1c14856` |
| aggregate or protocol | `docs/evaluations/language-study/owner-confirmation.json` | `0929f1c3416d682b6957dd8097f2a91a5acdb1ff82dc14467b53a03948824103` |
| aggregate or protocol | `docs/evaluations/language-study/italian-human.json` | `9e44301e352863c98342867a2253448f8f31312237600d48206dc5b3d38a831b` |
| aggregate or protocol | `docs/evaluations/language-study/italian-confirmation.json` | `cc7e3f0f1ff171a5ed353590161c6947a9f9581e5b0fbfce8b4e5c27299c9783` |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
