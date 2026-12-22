# Italian 30k scoring with live E5

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-22-treats-italian-precompute | 2 · Screen | Clue scoring implementation | complete | $0 | $0 |

All 597 rankings and choices matched. Median total clue scoring per game fell from 1514.144 to 46.214 ms. Median first request fell from 1208.35 to 995.85 ms.

**Recommendation:** Use the exact cache. Frozen vectors change choices and remain experimental.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Verify the public word checks, both profiles, exclusions and fallback paths., 0 provider calls | Exact | Plausibility only | Local CPU and browser $0 | $0 | $0 | Any score, legality or profile mismatch | Parity holds | ✅ Complete |
| 2 · Screen | Match all Owner rankings and selections on 64 simulated games and all rendered hints on 16 boards. Measure elapsed scoring separately from click to rendered suggestions., 0 provider calls | Exact | Directional, high variance | Local CPU and browser $0 | $0 | $0 | Any mismatch or no improvement in first request | A decision about physical phone latency requires measurement on devices | ✅ Complete |
| 3 · Deep | Test a physical phone on cold and warm starts with fresh boards. | Unavailable | Comparative within the frozen domain | Incremental deep evidence Unavailable | Unavailable | Unavailable | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | 🟠 Blocked: pricing |
| 4 · Promotion | Blind human play only for a policy that intentionally changes decisions. | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | ⚪ Planning only |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is Cached E5 scorer minus Released E5 scorer. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| ⚡ Latency | Scoring per game | L2 | L2 | 1514.1 ms | 46.21 ms | 🟢 -1467.9 ms | 95% CI [-1510.6, -1408.7]; n=64 | measured |
| ⚡ Latency | First requested hints | L2 | L2 | 1208.3 ms | 995.9 ms | 🟢 -212.5 ms | 95% CI [-230.9, -185.4]; n=16 | measured |
| ⚡ Latency | First search | L2 | L2 | 229.4 ms | 31.89 ms | 🟢 -197.5 ms | n=64 | measured |
| ⚡ Latency | First side change | L2 | L2 | 202.0 ms | 3.02 ms | 🟢 -199.0 ms | n=64 | measured |
| ⚡ Latency | Later search | L2 | L2 | 142.9 ms | 1.32 ms | 🟢 -141.6 ms | n=469 | measured |
| 🎮 Gameplay | Completed replays | L2 | L2 | 64 games | 64 games | 0 games | n=64 | measured |
| 🛡️ Reliability | Changes to released rankings | L2 | L2 | 0 changes | 0 changes | 0 changes | n=597 | measured |
| 🎲 Generation stability | Rendered hint agreement | L2 | L2 | 100.0% | 100.0% | 0% | n=16 | measured |
| 🎯 Task quality | Score agreement | L2 | L2 | 100.0% | 100.0% | 0% | n=96000000 | measured |
| 💵 Cost | Additional word checks | L2 | L2 | 0 bytes | 138764.0 bytes | 🔴 138764.0 bytes | Unavailable | measured |
| 💵 Cost | Metered requests | L2 | L2 | $0 | $0 | $0 | Unavailable | measured |
| 👥 Human alignment | Human play | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| Scoring per game | Median of total Owner search and selection across both teams. |
| First requested hints | Median time from clicking Hints to visible suggestions. Cached E5, new page. |
| First search | Median Owner time, with live vectors already available. |
| First side change | Median Owner time, with live vectors already available. |
| Later search | Median Owner time, with live vectors already available. |
| Completed replays | Paired simulations progressed without forced guesses. |
| Changes to released rankings | Full analysis and selected clue compared on each turn. |
| Rendered hint agreement | All shown clue and count lists compared to the released UI. |
| Score agreement | Bit-exact target and hazard scores for the fixed 800-card reference. |
| Additional word checks | Public 30k table before compression, separate from the model. |
| Metered requests | No external model calls. Existing research data and device power excluded. |
| Human play | No new players. Simulators cannot establish player preference. |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `a7bf1b3bca7a26e6fe503c707924e44d2e0edfeb1b863c9fc8bc040b8cd2d453` |
| 🧪 Candidate configuration | `b3bd3da139429d22f3bd5eccd7c27cc8b7d13abbd9cd964e298d6adb92b6dcf5` |
| 🧰 Test configuration | `ab1b4d2567cc5025e0e7c64b8de876ffcab44ef0144ebf40eedecdd977b07c7c` |
| 🔗 Comparison control | `5364538b441493ca9a6823a92dde91ca17eb9d8be74934a299e51e09acb2f5f8` |
| 💳 Budget approval scope | `1a35d5b27919185756786a1c71d87143ae65d57214b6e10fdd69eeb89f217174` |

### 📌 Baseline configuration

```json
{
  "model": {
    "dimensions": 384,
    "dtype": "q8",
    "id": "Xenova/multilingual-e5-small",
    "prefix": "query: ",
    "revision": "761b726dd34fb83930e26aab4e9ac3899aa1fa78",
    "sha256": "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193"
  },
  "scorer": "Released E5 scorer"
}
```

### 🧪 Candidate configuration

```json
{
  "model": {
    "dimensions": 384,
    "dtype": "q8",
    "id": "Xenova/multilingual-e5-small",
    "prefix": "query: ",
    "revision": "761b726dd34fb83930e26aab4e9ac3899aa1fa78",
    "sha256": "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193"
  },
  "scorer": "Cached E5 scorer"
}
```

### 🧰 Test configuration

```json
{
  "context": {
    "associations": {
      "bytes": 2696205,
      "file": "associations-v1.json",
      "sha256": "cbac2269cde6ee57ea5dab4955d37d5bee70804f1b5617c724f0d434220b0e3d"
    },
    "cardsPerBoard": 25,
    "clues": 30000,
    "core": "it:extended-v1",
    "games": {
      "count": 64,
      "first": 91001,
      "policy": "Play defaults on both teams, alternate which side uses the revised profile",
      "warmups": 2
    },
    "hints": {
      "chromium": "149.0.7827.55",
      "count": 16,
      "first": 92001,
      "modelCache": "Primed on loopback",
      "viewport": [
        390,
        844
      ],
      "warmups": 2
    },
    "host": [
      "Apple M5 Pro",
      "darwin",
      "v26.15.1"
    ],
    "modelTraffic": "Local assets only. No registration, explanation or model API.",
    "order": "Alternate scorer order by turn and board, rotate hint builds by board",
    "owners": {
      "base": "cbac2269cde6ee57ea5dab4955d37d5bee70804f1b5617c724f0d434220b0e3d",
      "bytes": 1280000,
      "file": "owners-30k-v1.bin",
      "sha256": "6b225755ca492694de2881ac65b40b0220fbf7745ad2b02ec6d2a6992f53790b"
    },
    "quantization": {
      "scale": 127,
      "type": "symmetric-int8"
    },
    "release": "86fb433b34d57ec177ddecd0d61c4b5f7484bbdd",
    "roles": [
      "human-side Owner",
      "bot-pair Owner",
      "E5 guesser"
    ],
    "tokenLimits": null
  },
  "domain": "Treats",
  "fixtures": {
    "docs/evaluations/italian-precompute/alternatives.json": "aeb4421dcc835b0f19a3afc5d5910b2d94df6a973e3df1e2dc4d8a89819f3bd8",
    "docs/evaluations/italian-precompute/batch.json": "6b8653af1ad5ebc192da81ece8fbb6e20bd3ebbc2ae5ef6bf2692019b46f757d",
    "docs/evaluations/italian-precompute/browser.json": "e08a0042ba2d7806d77b28e26dc24b1890b99b127e6005869f61288d963e2ee5",
    "docs/evaluations/italian-precompute/en.json": "33dacb04b7b69f1a50184b8b0ee37290817c56fe1d7b9a81476ca2b688f3e677",
    "docs/evaluations/italian-precompute/fixed.json": "f6a7e8cda8632ecb3cfd5a594effbc161a3a59c1a883f3ca2ae6d01700ac4811",
    "docs/evaluations/italian-precompute/games.json": "96dabc350a0a5507f0d18ad6ca5661a815104d743b20cc537b11fe2f4ac145e7",
    "docs/evaluations/italian-precompute/hints.json": "d79b2008598be338bb8aa2e28aae7ef1fc8a492d2df0ead7900de60068b580a2",
    "docs/evaluations/italian-precompute/lexicon.json": "0b66156ed208e7495a6cdfb305dd84136851e79b184b4c635a674c5317f65941",
    "docs/evaluations/italian-precompute/transfer.json": "3e743f43248037ba28dd1a749b7cdb158d6af4c19cd9e1c2611ec50909202aa5",
    "public/data/model-lab/it/multilingual-e5-small/checks-30k-v1.bin": "c1e7963a51f154178259626b321c0cac561d540e1b524faf951dd44f8d964396",
    "public/data/model-lab/it/multilingual-e5-small/manifest.json": "3d622c2f97db8a1c7ffe35a0ed5facf22558694c5f1f6956dee515cfe1bcbb5e",
    "scripts/language-study/italian-browser.mjs": "9799f72d91c8ed0b9b6158629cde3059afa5dfa70b92aabc4ccc62c5820ae809",
    "scripts/language-study/italian-runtime.mjs": "56cdc5b23dd4d7d7b171fb32e501dba2d6938d5ba38ae9af761d219869a4da5e",
    "scripts/language-study/precompute/alternatives.mjs": "0bb65cc7efc31abf9b0b16840aa4e308a12ad52c386faef90da1415c4a752b27",
    "scripts/language-study/precompute/average.mjs": "d184e292c858394d1c17be8d080cf0a9d0307099653a1c3dbb84740228e0053e",
    "scripts/language-study/precompute/batch.mjs": "58b3578292cf4e1c705e8f0fc537a15f66b914fee6562a555bc98ee01e5b868a",
    "scripts/language-study/precompute/browser.mjs": "b63f3bf92e0dd9df49bd3d82102cf0dec48871b1d4b9d26b5aea0baeb077f579",
    "scripts/language-study/precompute/build-dots.mjs": "8c40f832115ef8087887512c65cc32c401ecf3384b38845f7c027330f74a2996",
    "scripts/language-study/precompute/english.mjs": "c0dae48443736ecc50f02c93237004991728f9230870073b9496a99446b4e0a5",
    "scripts/language-study/precompute/fixed-board.mjs": "6faad555a01409184d96e26b358b37f042fc9fb6d67e841c691b9fd9f7a37e68",
    "scripts/language-study/precompute/fixed.mjs": "c8663cea07db0a32459c91b5e870b14cf35b28f17551f58eaaef13c36f58e755",
    "scripts/language-study/precompute/fixture.mjs": "ee3c8384d2e00683de76d681c308627072aba469803388bcdd3f562f61668bb7",
    "scripts/language-study/precompute/frozen-vectors.mjs": "d5e1fc770ca50548434b7128f4d49d3b0071cf8ba4833c71910f3b59f8ab2ee4",
    "scripts/language-study/precompute/games.mjs": "4dd945ce5474f4c146d42977cf9c5321a4a4ebae8a1cff0a54e98fdc512f9edc",
    "scripts/language-study/precompute/hints.mjs": "d740cceedf6677885ca31a2a738d51cd5d8f4ba5895ae0fef8b04e90b1567e91",
    "scripts/language-study/precompute/lexicon.mjs": "47d2bcbe206127da6b9c009db2fc7e0c580a96ae7a2eb8a7539b627f77913fa4",
    "scripts/language-study/precompute/panel.mjs": "f0d6a09dafd8175e9916ba929ae571618300edca4db8444dfc4d29a06f19c852",
    "scripts/language-study/precompute/release.mjs": "bb95bc4c7b51d81b83e197135c59101a5bbd504a901ba1d1741864293190d57b",
    "scripts/language-study/precompute/simulate.mjs": "eab208e6ed7c9565ebce1f2c5de08e792011d97c12784ef44e329255fdf30b74",
    "scripts/language-study/precompute/stats.mjs": "9ddf5d4cff744f1c9806f644df83a850bd22026951f7e7e1a5967eddbe2b3859",
    "scripts/language-study/precompute/transfer.mjs": "10a282cf354e93d647a07e13809e56b15f755376a8aba271010e394af26c733a",
    "scripts/language-study/precompute/verify-chart.mjs": "4d4a28ead5c30edd30b75d649a3a1e5acd051ed9aaf0524fd6e397949868fcd7",
    "src/app.js": "38ccd21417ed517cd300ad20bdc871d8dfb5c223f50b55287f8ab0e0cf864ea2",
    "src/clue-index.js": "c3765aa3c89a95d6434fae990dec4fafef7ad7dabd3c6c16f0730f995fba27bf",
    "src/embeddings.js": "9a1ed10d867ccde86802fb645b2ef9667c422536b82fc6f3871b84a4cde5058f",
    "src/generated/italian-dots.js": "dd6f74654c9d0184c71f24aef46789dda4e50a012f719fabcf69ae1efdf6006f",
    "src/italian-associations.js": "99f615bc09e18693b0447360a4645318104bf01c5c7aa6df4dde0a9599575eae",
    "src/italian-board.js": "9b34cda6325bab9601f431b55e8d652b7c711e6a990b008de27f67ad00c94f5c",
    "src/model-lab.js": "1367a4342b0e5f5f676d3a9af8b3655e6191bb56f88e4e4513591815b12ac45e",
    "src/model.js": "708f3d1a768e464e5242c280bc4bfbdebd7c83b8d4a9afb44473217ae9b92625",
    "src/play/bots.js": "7fa986458e82aa7127066a013075d199f44d64b518f4b94db8eb73fa5cfaa251",
    "src/play/concept-ranking.js": "8876c230ae1e46dd3e7120fce4668b7a3ec05e6a4819e11380e7a78df54fc10f",
    "src/play/mode.js": "38a690a96cfbd9dec458327c4dd80a3e82a43ddc9ac61c238046b86cc07eeef6"
  },
  "outcomeContract": "Match all Owner rankings and selections on 64 simulated games and all rendered hints on 16 boards. Measure elapsed scoring separately from click to rendered suggestions.",
  "requiredContextDimensions": [
    "roles",
    "host",
    "release",
    "core",
    "clues",
    "cardsPerBoard",
    "owners",
    "associations",
    "quantization",
    "tokenLimits",
    "games",
    "hints",
    "order",
    "modelTraffic"
  ],
  "scoring": {
    "agreement": "Abort on any mismatch in rankings, choice or UI hints.",
    "combineSources": false,
    "method": "Median milliseconds. 10,000 paired board resamples for the two primary deltas."
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| aggregate | `docs/evaluations/italian-precompute/games.json` | `96dabc350a0a5507f0d18ad6ca5661a815104d743b20cc537b11fe2f4ac145e7` |
| aggregate | `docs/evaluations/italian-precompute/hints.json` | `d79b2008598be338bb8aa2e28aae7ef1fc8a492d2df0ead7900de60068b580a2` |
| aggregate | `docs/evaluations/italian-precompute/browser.json` | `e08a0042ba2d7806d77b28e26dc24b1890b99b127e6005869f61288d963e2ee5` |
| aggregate | `docs/evaluations/italian-precompute/en.json` | `33dacb04b7b69f1a50184b8b0ee37290817c56fe1d7b9a81476ca2b688f3e677` |
| aggregate | `docs/evaluations/italian-precompute/fixed.json` | `f6a7e8cda8632ecb3cfd5a594effbc161a3a59c1a883f3ca2ae6d01700ac4811` |
| aggregate | `docs/evaluations/italian-precompute/lexicon.json` | `0b66156ed208e7495a6cdfb305dd84136851e79b184b4c635a674c5317f65941` |
| aggregate | `docs/evaluations/italian-precompute/batch.json` | `6b8653af1ad5ebc192da81ece8fbb6e20bd3ebbc2ae5ef6bf2692019b46f757d` |
| aggregate | `docs/evaluations/italian-precompute/alternatives.json` | `aeb4421dcc835b0f19a3afc5d5910b2d94df6a973e3df1e2dc4d8a89819f3bd8` |
| aggregate | `docs/evaluations/italian-precompute/transfer.json` | `3e743f43248037ba28dd1a749b7cdb158d6af4c19cd9e1c2611ec50909202aa5` |
| source or asset | `public/data/model-lab/it/multilingual-e5-small/manifest.json` | `3d622c2f97db8a1c7ffe35a0ed5facf22558694c5f1f6956dee515cfe1bcbb5e` |
| source or asset | `public/data/model-lab/it/multilingual-e5-small/checks-30k-v1.bin` | `c1e7963a51f154178259626b321c0cac561d540e1b524faf951dd44f8d964396` |
| source or asset | `scripts/language-study/italian-browser.mjs` | `9799f72d91c8ed0b9b6158629cde3059afa5dfa70b92aabc4ccc62c5820ae809` |
| source or asset | `scripts/language-study/italian-runtime.mjs` | `56cdc5b23dd4d7d7b171fb32e501dba2d6938d5ba38ae9af761d219869a4da5e` |
| source or asset | `scripts/language-study/precompute/alternatives.mjs` | `0bb65cc7efc31abf9b0b16840aa4e308a12ad52c386faef90da1415c4a752b27` |
| source or asset | `scripts/language-study/precompute/average.mjs` | `d184e292c858394d1c17be8d080cf0a9d0307099653a1c3dbb84740228e0053e` |
| source or asset | `scripts/language-study/precompute/batch.mjs` | `58b3578292cf4e1c705e8f0fc537a15f66b914fee6562a555bc98ee01e5b868a` |
| source or asset | `scripts/language-study/precompute/browser.mjs` | `b63f3bf92e0dd9df49bd3d82102cf0dec48871b1d4b9d26b5aea0baeb077f579` |
| source or asset | `scripts/language-study/precompute/build-dots.mjs` | `8c40f832115ef8087887512c65cc32c401ecf3384b38845f7c027330f74a2996` |
| source or asset | `scripts/language-study/precompute/english.mjs` | `c0dae48443736ecc50f02c93237004991728f9230870073b9496a99446b4e0a5` |
| source or asset | `scripts/language-study/precompute/fixed-board.mjs` | `6faad555a01409184d96e26b358b37f042fc9fb6d67e841c691b9fd9f7a37e68` |
| source or asset | `scripts/language-study/precompute/fixed.mjs` | `c8663cea07db0a32459c91b5e870b14cf35b28f17551f58eaaef13c36f58e755` |
| source or asset | `scripts/language-study/precompute/fixture.mjs` | `ee3c8384d2e00683de76d681c308627072aba469803388bcdd3f562f61668bb7` |
| source or asset | `scripts/language-study/precompute/frozen-vectors.mjs` | `d5e1fc770ca50548434b7128f4d49d3b0071cf8ba4833c71910f3b59f8ab2ee4` |
| source or asset | `scripts/language-study/precompute/games.mjs` | `4dd945ce5474f4c146d42977cf9c5321a4a4ebae8a1cff0a54e98fdc512f9edc` |
| source or asset | `scripts/language-study/precompute/hints.mjs` | `d740cceedf6677885ca31a2a738d51cd5d8f4ba5895ae0fef8b04e90b1567e91` |
| source or asset | `scripts/language-study/precompute/lexicon.mjs` | `47d2bcbe206127da6b9c009db2fc7e0c580a96ae7a2eb8a7539b627f77913fa4` |
| source or asset | `scripts/language-study/precompute/panel.mjs` | `f0d6a09dafd8175e9916ba929ae571618300edca4db8444dfc4d29a06f19c852` |
| source or asset | `scripts/language-study/precompute/release.mjs` | `bb95bc4c7b51d81b83e197135c59101a5bbd504a901ba1d1741864293190d57b` |
| source or asset | `scripts/language-study/precompute/simulate.mjs` | `eab208e6ed7c9565ebce1f2c5de08e792011d97c12784ef44e329255fdf30b74` |
| source or asset | `scripts/language-study/precompute/stats.mjs` | `9ddf5d4cff744f1c9806f644df83a850bd22026951f7e7e1a5967eddbe2b3859` |
| source or asset | `scripts/language-study/precompute/transfer.mjs` | `10a282cf354e93d647a07e13809e56b15f755376a8aba271010e394af26c733a` |
| source or asset | `scripts/language-study/precompute/verify-chart.mjs` | `4d4a28ead5c30edd30b75d649a3a1e5acd051ed9aaf0524fd6e397949868fcd7` |
| source or asset | `src/app.js` | `38ccd21417ed517cd300ad20bdc871d8dfb5c223f50b55287f8ab0e0cf864ea2` |
| source or asset | `src/clue-index.js` | `c3765aa3c89a95d6434fae990dec4fafef7ad7dabd3c6c16f0730f995fba27bf` |
| source or asset | `src/italian-associations.js` | `99f615bc09e18693b0447360a4645318104bf01c5c7aa6df4dde0a9599575eae` |
| source or asset | `src/italian-board.js` | `9b34cda6325bab9601f431b55e8d652b7c711e6a990b008de27f67ad00c94f5c` |
| source or asset | `src/generated/italian-dots.js` | `dd6f74654c9d0184c71f24aef46789dda4e50a012f719fabcf69ae1efdf6006f` |
| source or asset | `src/model.js` | `708f3d1a768e464e5242c280bc4bfbdebd7c83b8d4a9afb44473217ae9b92625` |
| source or asset | `src/model-lab.js` | `1367a4342b0e5f5f676d3a9af8b3655e6191bb56f88e4e4513591815b12ac45e` |
| source or asset | `src/play/mode.js` | `38a690a96cfbd9dec458327c4dd80a3e82a43ddc9ac61c238046b86cc07eeef6` |
| source or asset | `src/play/bots.js` | `7fa986458e82aa7127066a013075d199f44d64b518f4b94db8eb73fa5cfaa251` |
| source or asset | `src/play/concept-ranking.js` | `8876c230ae1e46dd3e7120fce4668b7a3ec05e6a4819e11380e7a78df54fc10f` |
| source or asset | `src/embeddings.js` | `9a1ed10d867ccde86802fb645b2ef9667c422536b82fc6f3871b84a4cde5058f` |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
