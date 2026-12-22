# English scoring with the 30k vocabulary

| 🧾 Run | 🧪 Level | 🔬 Factor | 🚦 Status | 💵 Estimate | 💳 Actual |
|---|---|---|---|---:|---:|
| 2026-12-22-treats-english-precompute | 2 · Screen | Clue scoring implementation | complete | $0 | $0 |

All 1896 decisions matched over 192 simulations. Local median time scoring clues per game fell from 1521.248 to 57.204 ms. The first hint appeared 160 ms sooner in Chromium and 98 ms sooner in WebKit.

**Recommendation:** Retain live BGE encoding and cache exact scores. Measure hosted and phone latency separately.

## 🧪 Evidence level guide

HTML readers can switch levels interactively. Markdown lists the same four-level plan.

| 🧪 Level | 🏃 Run plan | 🧮 Estimate | 🎯 Confidence | 💵 Workloads | 💳 Stage | ∑ Worst case | 🛑 Stop | ⬆️ Escalate | 🚦 Action |
|---|---|---|---|---|---:|---:|---|---|---|
| 1 · Contract | Verify the public word checks, SIMD and scalar scores, exclusions and fallback paths., 0 provider calls | Exact | Plausibility only | Local CPU and browser $0 | $0 | $0 | Any score, legality or profile mismatch | Parity holds | ✅ Complete |
| 2 · Screen | Match all decisions over 64 local, 64 server BGE and 64 server Four/BGE games, plus 24 first hint lists in each browser. Time server code locally. Separate scoring, startup and click latency., 0 provider calls | Exact | Directional, high variance | Local CPU and browser $0 | $0 | $0 | Any mismatch or no improvement in first request | A decision about physical phone latency requires measurement on devices | ✅ Complete |
| 3 · Deep | Test a physical phone on cold and warm starts with fresh boards. | Unavailable | Comparative within the frozen domain | Incremental deep evidence Unavailable | Unavailable | Unavailable | A required interval or gate fails, or instability persists | Evidence supports a high-consequence promotion check | 🟠 Blocked: pricing |
| 4 · Promotion | Blind human play only for a policy that intentionally changes decisions. | Unavailable | High within the frozen domain, not universal | Incremental promotion evidence Unavailable | Unavailable | Unavailable | The promotion decision is resolved or any hard gate fails | No automatic escalation | ⚪ Planning only |

## 💱 Pricing verification

Pricing unavailable. Monetary estimates cannot support a paid request.

## 📊 Evidence ledger

Every delta is Cached English scorer minus Released English scorer. Evidence families remain separate.

| 📚 Family | 📏 Metric | 🧪 Required | 📍 Measured | 📌 Baseline | 🧪 Candidate | Δ Paired | 📐 Uncertainty | 🚦 Status |
|---|---|---|---|---:|---:|---:|---|---|
| ⚡ Latency | Local BGE per game | L2 | L2 | 1521.2 ms | 57.2 ms | 🟢 -1464.0 ms | 95% CI [-1544.0, -1395.8]; n=64 | measured |
| ⚡ Latency | Server BGE per game | L2 | L2 | 1607.6 ms | 59.48 ms | 🟢 -1548.1 ms | 95% CI [-1625.5, -1482.5]; n=64 | measured |
| ⚡ Latency | Server Four and BGE per game | L2 | L2 | 902.1 ms | 51.1 ms | 🟢 -851.0 ms | 95% CI [-905.5, -799.9]; n=64 | measured |
| ⚡ Latency | Four per turn | L2 | L2 | 10.51 ms | 1.71 ms | 🟢 -8.8 ms | n=315 | measured |
| ⚡ Latency | Chromium first hints | L2 | L2 | 762.6 ms | 602.5 ms | 🟢 -160.1 ms | 95% CI [-170.8, -151.8]; n=24 | measured |
| ⚡ Latency | WebKit first hints | L2 | L2 | 834.0 ms | 736.0 ms | 🟢 -98 ms | 95% CI [-109.5, -89.5]; n=24 | measured |
| ⚡ Latency | First search | L2 | L2 | 232.8 ms | 32.15 ms | 🟢 -200.6 ms | n=64 | measured |
| ⚡ Latency | First side change | L2 | L2 | 199.4 ms | 6.52 ms | 🟢 -192.9 ms | n=64 | measured |
| ⚡ Latency | Later search | L2 | L2 | 143.2 ms | 2.13 ms | 🟢 -141.1 ms | n=477 | measured |
| ⚡ Latency | BGE first server request | L2 | L2 | 300.6 ms | 124.9 ms | 🟢 -175.7 ms | 95% CI [-191.2, -168.7]; n=8 | measured |
| ⚡ Latency | Four first server request | L2 | L2 | 445.0 ms | 203.0 ms | 🟢 -242.0 ms | 95% CI [-260.7, -224.6]; n=8 | measured |
| ⚡ Latency | BGE with interleaved games | L2 | L2 | 190.9 ms | 25.08 ms | 🟢 -165.8 ms | n=64 | measured |
| ⚡ Latency | Four with interleaved games | L2 | L2 | 15.39 ms | 2.97 ms | 🟢 -12.42 ms | n=64 | measured |
| 🎮 Gameplay | Completed replays | L2 | L2 | 192.0 games | 192.0 games | 0 games | n=192 | measured |
| 🛡️ Reliability | Changes to released choices | L2 | L2 | 0 changes | 0 changes | 0 changes | n=1896 | measured |
| 🎲 Generation stability | Rendered hint agreement | L2 | L2 | 100.0% | 100.0% | 0% | n=48 | measured |
| 🎯 Task quality | Score agreement | L2 | L2 | 100.0% | 100.0% | 0% | n=24030000 | measured |
| 💵 Cost | Compiled word checks | L2 | L2 | 0 bytes | 18550.0 bytes | 🔴 18550.0 bytes | Unavailable | measured |
| 💵 Cost | Metered requests | L2 | L2 | $0 | $0 | $0 | Unavailable | measured |
| 👥 Human alignment | Human play | L4 | Unavailable | Unavailable | Unavailable | Unavailable | Unavailable | unavailable |

## ℹ️ Metric definitions

| 📏 Metric | 📖 Definition |
|---|---|
| Local BGE per game | Median total time for both clue givers on the same host, excluding transport and guessing. |
| Server BGE per game | Median total time for both clue givers on the same host, excluding transport and guessing. |
| Server Four and BGE per game | Median total time for both clue givers on the same host, excluding transport and guessing. |
| Four per turn | Median time choosing an English Core clue for a simulated human seat. |
| Chromium first hints | Click to first displayed suggestions in Chromium with cached BGE. |
| WebKit first hints | Click to first displayed suggestions in WebKit with cached BGE. |
| First search | Local BGE scoring with centered inputs available. |
| First side change | Local BGE scoring with centered inputs available. |
| Later search | Local BGE scoring with centered inputs available. |
| BGE first server request | New process, from local file read through first score. |
| Four first server request | New process, from local file read through first score. |
| BGE with interleaved games | Median return turn after seven other boards. |
| Four with interleaved games | Median return turn after seven other boards. |
| Completed replays | Paired simulations without forced guesses. |
| Changes to released choices | Analysis and selection compared on each turn. |
| Rendered hint agreement | All shown clue and count lists compared to the released UI. |
| Score agreement | Every Float32 value from the fixed 801-word server pack. |
| Compiled word checks | Gzipped JS loaded alongside the English clue shards. |
| Metered requests | No external model calls. Existing research data and device power excluded. |
| Human play | Simulated turns cannot establish player preference. |

## 🔐 Configuration and provenance

| 🔐 Identity | 📌 SHA-256 |
|---|---|
| 📌 Baseline configuration | `1aafea16a0b669a467e01352ce2e4bf0ceee90f67ebaf05b6d495472b55e540b` |
| 🧪 Candidate configuration | `8eed4e3f26cd80936ead7dae43842127f48040f78836c3aa52be107ce6e9d302` |
| 🧰 Test configuration | `cbfe0d9a7524cefa9ca5ed07aeb4a60c71c48b79d2fba8a27ac3b36760bf4a87` |
| 🔗 Comparison control | `3057d5ee2ebf206a41d2f780e4a2b4e17d62aa44e1a8c2cde4d07761eabc4c9c` |
| 💳 Budget approval scope | `461c6b76378961939afeb619783e9f6875d6f5c28748f7440d0b74074e1b36e3` |

### 📌 Baseline configuration

```json
{
  "model": {
    "dimensions": 384,
    "dtype": "q8",
    "id": "Xenova/bge-small-en-v1.5",
    "partner": [
      "BGE-small",
      "Gemini Embedding 2",
      "MiniLM-L12",
      "EmbeddingGemma 2"
    ],
    "sha256": "6c9c6101a956d62dfb5e7190c538226c0c5bb9cb27b651234b6df063ee7dbfe4"
  },
  "scorer": "Released English scorer"
}
```

### 🧪 Candidate configuration

```json
{
  "model": {
    "dimensions": 384,
    "dtype": "q8",
    "id": "Xenova/bge-small-en-v1.5",
    "partner": [
      "BGE-small",
      "Gemini Embedding 2",
      "MiniLM-L12",
      "EmbeddingGemma 2"
    ],
    "sha256": "6c9c6101a956d62dfb5e7190c538226c0c5bb9cb27b651234b6df063ee7dbfe4"
  },
  "scorer": "Cached English scorer"
}
```

### 🧰 Test configuration

```json
{
  "context": {
    "cardsPerBoard": 25,
    "clues": 30000,
    "decks": [
      "English Core",
      "English Extended"
    ],
    "fourManifest": "6b1eadfd693dea37870c7e57fa65eb064da32c3e17aa580378db66f04dcfd2f9",
    "games": {
      "cloud": {
        "choices": "beaf5022a0395f1da17bb7c34262fb11b0cb24dc4226f1061fef8824c63b13a3",
        "count": 64,
        "first": 112001,
        "warmups": 2
      },
      "local": {
        "choices": "83c2767d397d8dbc02762c0c6996469762bff412dc38da53426cd55bdef6ecb4",
        "count": 64,
        "first": 111001,
        "warmups": 2
      },
      "mixed": {
        "choices": "f5c0806043562b39b5ee9cf6bb962a7d0b1eea4334b20fc8300f7b7679f67229",
        "count": 64,
        "first": 113001,
        "warmups": 2
      }
    },
    "hints": {
      "chromium": "149.0.7827.55",
      "count": 24,
      "first": 114001,
      "modelCache": "Seeded with local weights and verified by SHA-256",
      "viewport": [
        390,
        844
      ],
      "warmups": 2,
      "webkit": "26.5"
    },
    "host": [
      "Apple M5 Pro",
      "darwin",
      "v26.15.1"
    ],
    "modelTraffic": "Local files only. No Google sessions, quota charges, external model requests or explanations.",
    "order": "Alternate scorer order by turn within deck and seat. Rotate click order by board.",
    "quantization": {
      "scale": 127,
      "type": "symmetric-int8"
    },
    "release": "313801be8b359351a349ec94704c05e69c013c7e",
    "roles": [
      "BGE clue giver",
      "Four clue giver",
      "public BGE simulated guesser"
    ],
    "serverPack": "ee354765e505398111956ffaca88cf99157f46af0c5bef7a1864db06bb63063b",
    "settings": {
      "bonusGuesses": "pass",
      "candidateCount": 30000,
      "cluePolicy": "hybrid",
      "clueRepeatPolicy": "never",
      "missedTargetTiming": "late",
      "modelId": "bge-small",
      "multiTolerance": 10,
      "operativeAggression": "dynamic",
      "operativeConcepts": "guarded",
      "operativeNoise": "none"
    },
    "tokenLimits": null
  },
  "domain": "Treats",
  "fixtures": {
    "docs/evaluations/english-precompute/browser.json": "35e1eafac3a0290638e4f7ca9de20f5deb87ba8a6313b614937854aa422b479e",
    "docs/evaluations/english-precompute/cloud.json": "d097b10011cff9f6adb15ab9ed4dc5dcf080425d623533d4fc244f5e3b6a06d0",
    "docs/evaluations/english-precompute/cold.json": "bfbfc0fba63afa56b5c5d8ba127e681eea8888db6f93da3f6b6710e1ad76a887",
    "docs/evaluations/english-precompute/frozen.json": "48eafbc86bf944d5f39e57ad622a1621e9e297623ca27d6e9782ad644d253626",
    "docs/evaluations/english-precompute/geometry.json": "0d8bc3fd6a69bebbf13430d8c7b041203cd358de4c41d36b00c8bb2ce2abd63c",
    "docs/evaluations/english-precompute/hints-webkit.json": "eec5250da5f8f676895e8a9de54c9daa6553c8f9cb8dc96f1b6c86a6a8645806",
    "docs/evaluations/english-precompute/hints.json": "160a01e47b77d3957d74a190880b37f7c64c3da8d587beac96cbc600624a6500",
    "docs/evaluations/english-precompute/interleave.json": "f7d929be201b74d385ac0a0ab3da145202147dcc7cff2b9d0e2032fb281d9c27",
    "docs/evaluations/english-precompute/lexicon.json": "df31bcc5c683a600c6133ee7a979d225a93900236ca43726f1964d528a8cd43b",
    "docs/evaluations/english-precompute/local.json": "39ca4d823f8b0b85b7ba5872281b56e96f6910a913ceb5c4131402f283ac9782",
    "docs/evaluations/english-precompute/mixed.json": "7bcd8986bfdbbd3bcc10bb9ea30a8bb1cda4616afa123f6320c6047ef65829fa",
    "docs/evaluations/english-precompute/partners.json": "6b6a3e1b99c5d88feaecf9d1edf436d9f4e6c68bb43dea77ba3e42c9f0313bc1",
    "docs/evaluations/english-precompute/picker.json": "0ad4f8bb08761018eb3381f2d779e0f063ee20b2d342137f71f05653550b59d6",
    "public/data/model-lab/bge-small/manifest.json": "df9997658cb028aac476db5291b03d2fb88a7923304036c651da7206968da8fb",
    "public/data/model-lab/minilm-l3/manifest.json": "eff5fa35de0050ddc26c820c7ffd3a89b6be9b3dcdbce715cfa12b3bd272626a",
    "public/data/model-lab/minilm-l6/manifest.json": "f647de4eff2b36e82cca94ee234a47ddc4520379b202d7ab1925875375eea5d7",
    "scripts/association-study/listener-search.mjs": "bb06162a2dbf56a3268650360ee981a2a3e84fa8954a60bc7290833a1822b4d4",
    "scripts/english-cache-smoke.mjs": "12f391d8658528b8ef640ffdd52907e8e5eada229098a65f36c642d430b0e6b0",
    "scripts/english-precompute/browser.mjs": "9747823ba2708fa07e78f86c3220a801dabbe72bb9538864e870e70d0bedcd85",
    "scripts/english-precompute/cold.mjs": "e8edcf219a3e68485a6b4e27a59763d9c0b2e05a6e5c41e7db3656507e515f78",
    "scripts/english-precompute/fixture.mjs": "c59b5f300983d97e070cb204147de2671932fdb0fda1ac17f6b5c4a045c9bd81",
    "scripts/english-precompute/frozen.mjs": "653e598ed43afac8310923665ba2f9f55e77445ee1da18e3194fb48a3bd56e70",
    "scripts/english-precompute/games.mjs": "f9a838f4820355907685b469f0a8f767593f5e02e4bcd6987af1e740d1019ed0",
    "scripts/english-precompute/geometry.mjs": "e19c7214cb2152d482fd5702ae44960a2aa7192e0501267dcf23a4a18308b563",
    "scripts/english-precompute/hints.mjs": "8542ce871ae5d2de54ec22e0a9f809da7b855970dfaaf210a75334fa51b848d2",
    "scripts/english-precompute/interleave.mjs": "1b0ae69dcbcf272132239235420336f6ffaaee6764b5c7f50e8c053967b4fda7",
    "scripts/english-precompute/lexicon.mjs": "b9f4de4ce864e95df846ed7505e9b9009634f8ef951eab086204eb6caadb5c79",
    "scripts/english-precompute/partners.mjs": "12c4df932fbcc5748c4b954921cf066728680756efa7d9cfd78a33d0bb1b55a3",
    "scripts/english-precompute/picker.mjs": "7d84eb7583716bafb89b496102e16bc2307a072aa673625b59566a33ca07d8d5",
    "scripts/english-precompute/report.py": "2d666d4d73388c3634c520942b1f84594679f7988462841e62e33b57d4759d0e",
    "scripts/language-study/precompute/stats.mjs": "9ddf5d4cff744f1c9806f644df83a850bd22026951f7e7e1a5967eddbe2b3859",
    "server/cloud-inference.js": "61637069c27af39efb3040abc01f1dc1054354d3dc737c829573b2643893d01b",
    "server/four-search.js": "1aa6dc83917be879611185ce286227082d850c1fe82f42db1aba44a9d67e125c",
    "server/partner-engine.js": "fbd3d95bad59edf6582526536c718d79daf27f7eb6cd9e8a8ca1b00d11634023",
    "server/play-analysis.js": "94f46f7b08834714af3a48fd26eb884cadf95ae8b54112a7103fe8860cbcc516",
    "server/play-inference.js": "be344a0609f723a966045407bfd4552a96239643d50d35ccbea4414d338d977f",
    "server/play-pack.js": "01d8fbb474bc3dae14f01b222e490eb0053d20ed651a86e6570f8d34f18163a4",
    "src/app.js": "07e3122d6e03bf1333db52cdad1e375cf4c4dc0b36d7b6ba145b678ab88645a2",
    "src/board-share.js": "c5760a235e45c17296f801e8b15d2562ed64ef1b87d18d63f8bcd7e1f6f9aaf7",
    "src/candidate-dots.js": "c50f9855b5ba15fdc539be02646f6813037fe761a6b4a920e602f28707c27000",
    "src/clue-index.js": "27d829d3da2c1ca51f5cce708907bf1fca609efe860a7dfec056572e4b553151",
    "src/embeddings.js": "9a1ed10d867ccde86802fb645b2ef9667c422536b82fc6f3871b84a4cde5058f",
    "src/english-board.js": "5f8820d2659f25f6cbd05b342b076c32c3ef4f3f8e94cd552a9a60ee4419a470",
    "src/gameplay.js": "50d579cd2d9196722e0d86621025946b28439ce86a8811599010ea72ee2fb8f1",
    "src/generated/english-checks.js": "7ec6761ea0d003a95fa6cbed00572c7ec1949c6c0ede863659b553d1463041e2",
    "src/generated/english-word-relations.js": "7d6aa1d39e35657dbde7496e850484d7ac7d6af08d6f847dd30c1cbcc5fb5949",
    "src/generated/italian-dots.js": "dd6f74654c9d0184c71f24aef46789dda4e50a012f719fabcf69ae1efdf6006f",
    "src/model-lab.js": "1367a4342b0e5f5f676d3a9af8b3655e6191bb56f88e4e4513591815b12ac45e",
    "src/model.js": "f6a8462902eff40fea4097536f3dfde87950bced173d44e59df269d73715e928",
    "src/play/bots.js": "7fa986458e82aa7127066a013075d199f44d64b518f4b94db8eb73fa5cfaa251",
    "src/play/concept-ranking.js": "8876c230ae1e46dd3e7120fce4668b7a3ec05e6a4819e11380e7a78df54fc10f",
    "src/play/game-state.js": "c65ffa69648aeb6e95948323f7f381268a1c11f696e57661920d42f87be4995a",
    "src/play/mode.js": "a0e4a91850dcb8db90e6bd6c2e999d6f5e29edd0b3b81ae7ab4202601252409f",
    "src/play/settings.js": "807b9b7d90b478e86bdf04526aece7f3ec5ef531d7b84c8d005830bbd5410011",
    "src/word-data.js": "154154502bbbc69414a9f99f77e0bc403a514399aca027084c532ab33fd70133"
  },
  "outcomeContract": "Match all decisions over 64 local, 64 server BGE and 64 server Four/BGE games, plus 24 first hint lists in each browser. Time server code locally. Separate scoring, startup and click latency.",
  "requiredContextDimensions": [
    "roles",
    "host",
    "release",
    "decks",
    "clues",
    "cardsPerBoard",
    "settings",
    "serverPack",
    "fourManifest",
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
    "method": "Median milliseconds. 10,000 paired board resamples for games and first hint latency."
  }
}
```

## 📦 Artifacts

| 📦 Kind | 🔗 Path | 🔐 SHA-256 |
|---|---|---|
| aggregate | `docs/evaluations/english-precompute/local.json` | `39ca4d823f8b0b85b7ba5872281b56e96f6910a913ceb5c4131402f283ac9782` |
| aggregate | `docs/evaluations/english-precompute/cloud.json` | `d097b10011cff9f6adb15ab9ed4dc5dcf080425d623533d4fc244f5e3b6a06d0` |
| aggregate | `docs/evaluations/english-precompute/mixed.json` | `7bcd8986bfdbbd3bcc10bb9ea30a8bb1cda4616afa123f6320c6047ef65829fa` |
| aggregate | `docs/evaluations/english-precompute/hints.json` | `160a01e47b77d3957d74a190880b37f7c64c3da8d587beac96cbc600624a6500` |
| aggregate | `docs/evaluations/english-precompute/hints-webkit.json` | `eec5250da5f8f676895e8a9de54c9daa6553c8f9cb8dc96f1b6c86a6a8645806` |
| aggregate | `docs/evaluations/english-precompute/browser.json` | `35e1eafac3a0290638e4f7ca9de20f5deb87ba8a6313b614937854aa422b479e` |
| aggregate | `docs/evaluations/english-precompute/picker.json` | `0ad4f8bb08761018eb3381f2d779e0f063ee20b2d342137f71f05653550b59d6` |
| aggregate | `docs/evaluations/english-precompute/geometry.json` | `0d8bc3fd6a69bebbf13430d8c7b041203cd358de4c41d36b00c8bb2ce2abd63c` |
| aggregate | `docs/evaluations/english-precompute/lexicon.json` | `df31bcc5c683a600c6133ee7a979d225a93900236ca43726f1964d528a8cd43b` |
| aggregate | `docs/evaluations/english-precompute/cold.json` | `bfbfc0fba63afa56b5c5d8ba127e681eea8888db6f93da3f6b6710e1ad76a887` |
| aggregate | `docs/evaluations/english-precompute/partners.json` | `6b6a3e1b99c5d88feaecf9d1edf436d9f4e6c68bb43dea77ba3e42c9f0313bc1` |
| aggregate | `docs/evaluations/english-precompute/frozen.json` | `48eafbc86bf944d5f39e57ad622a1621e9e297623ca27d6e9782ad644d253626` |
| aggregate | `docs/evaluations/english-precompute/interleave.json` | `f7d929be201b74d385ac0a0ab3da145202147dcc7cff2b9d0e2032fb281d9c27` |
| source or asset | `public/data/model-lab/minilm-l3/manifest.json` | `eff5fa35de0050ddc26c820c7ffd3a89b6be9b3dcdbce715cfa12b3bd272626a` |
| source or asset | `public/data/model-lab/minilm-l6/manifest.json` | `f647de4eff2b36e82cca94ee234a47ddc4520379b202d7ab1925875375eea5d7` |
| source or asset | `public/data/model-lab/bge-small/manifest.json` | `df9997658cb028aac476db5291b03d2fb88a7923304036c651da7206968da8fb` |
| source or asset | `scripts/english-precompute/browser.mjs` | `9747823ba2708fa07e78f86c3220a801dabbe72bb9538864e870e70d0bedcd85` |
| source or asset | `scripts/english-precompute/cold.mjs` | `e8edcf219a3e68485a6b4e27a59763d9c0b2e05a6e5c41e7db3656507e515f78` |
| source or asset | `scripts/english-precompute/fixture.mjs` | `c59b5f300983d97e070cb204147de2671932fdb0fda1ac17f6b5c4a045c9bd81` |
| source or asset | `scripts/english-precompute/frozen.mjs` | `653e598ed43afac8310923665ba2f9f55e77445ee1da18e3194fb48a3bd56e70` |
| source or asset | `scripts/english-precompute/games.mjs` | `f9a838f4820355907685b469f0a8f767593f5e02e4bcd6987af1e740d1019ed0` |
| source or asset | `scripts/english-precompute/geometry.mjs` | `e19c7214cb2152d482fd5702ae44960a2aa7192e0501267dcf23a4a18308b563` |
| source or asset | `scripts/english-precompute/hints.mjs` | `8542ce871ae5d2de54ec22e0a9f809da7b855970dfaaf210a75334fa51b848d2` |
| source or asset | `scripts/english-precompute/interleave.mjs` | `1b0ae69dcbcf272132239235420336f6ffaaee6764b5c7f50e8c053967b4fda7` |
| source or asset | `scripts/english-precompute/lexicon.mjs` | `b9f4de4ce864e95df846ed7505e9b9009634f8ef951eab086204eb6caadb5c79` |
| source or asset | `scripts/english-precompute/partners.mjs` | `12c4df932fbcc5748c4b954921cf066728680756efa7d9cfd78a33d0bb1b55a3` |
| source or asset | `scripts/english-precompute/picker.mjs` | `7d84eb7583716bafb89b496102e16bc2307a072aa673625b59566a33ca07d8d5` |
| source or asset | `scripts/english-precompute/report.py` | `2d666d4d73388c3634c520942b1f84594679f7988462841e62e33b57d4759d0e` |
| source or asset | `scripts/english-cache-smoke.mjs` | `12f391d8658528b8ef640ffdd52907e8e5eada229098a65f36c642d430b0e6b0` |
| source or asset | `scripts/association-study/listener-search.mjs` | `bb06162a2dbf56a3268650360ee981a2a3e84fa8954a60bc7290833a1822b4d4` |
| source or asset | `scripts/language-study/precompute/stats.mjs` | `9ddf5d4cff744f1c9806f644df83a850bd22026951f7e7e1a5967eddbe2b3859` |
| source or asset | `src/app.js` | `07e3122d6e03bf1333db52cdad1e375cf4c4dc0b36d7b6ba145b678ab88645a2` |
| source or asset | `src/clue-index.js` | `27d829d3da2c1ca51f5cce708907bf1fca609efe860a7dfec056572e4b553151` |
| source or asset | `src/candidate-dots.js` | `c50f9855b5ba15fdc539be02646f6813037fe761a6b4a920e602f28707c27000` |
| source or asset | `src/english-board.js` | `5f8820d2659f25f6cbd05b342b076c32c3ef4f3f8e94cd552a9a60ee4419a470` |
| source or asset | `src/generated/italian-dots.js` | `dd6f74654c9d0184c71f24aef46789dda4e50a012f719fabcf69ae1efdf6006f` |
| source or asset | `src/generated/english-checks.js` | `7ec6761ea0d003a95fa6cbed00572c7ec1949c6c0ede863659b553d1463041e2` |
| source or asset | `src/generated/english-word-relations.js` | `7d6aa1d39e35657dbde7496e850484d7ac7d6af08d6f847dd30c1cbcc5fb5949` |
| source or asset | `src/model.js` | `f6a8462902eff40fea4097536f3dfde87950bced173d44e59df269d73715e928` |
| source or asset | `src/model-lab.js` | `1367a4342b0e5f5f676d3a9af8b3655e6191bb56f88e4e4513591815b12ac45e` |
| source or asset | `src/word-data.js` | `154154502bbbc69414a9f99f77e0bc403a514399aca027084c532ab33fd70133` |
| source or asset | `src/board-share.js` | `c5760a235e45c17296f801e8b15d2562ed64ef1b87d18d63f8bcd7e1f6f9aaf7` |
| source or asset | `src/gameplay.js` | `50d579cd2d9196722e0d86621025946b28439ce86a8811599010ea72ee2fb8f1` |
| source or asset | `src/embeddings.js` | `9a1ed10d867ccde86802fb645b2ef9667c422536b82fc6f3871b84a4cde5058f` |
| source or asset | `src/play/game-state.js` | `c65ffa69648aeb6e95948323f7f381268a1c11f696e57661920d42f87be4995a` |
| source or asset | `src/play/mode.js` | `a0e4a91850dcb8db90e6bd6c2e999d6f5e29edd0b3b81ae7ab4202601252409f` |
| source or asset | `src/play/bots.js` | `7fa986458e82aa7127066a013075d199f44d64b518f4b94db8eb73fa5cfaa251` |
| source or asset | `src/play/concept-ranking.js` | `8876c230ae1e46dd3e7120fce4668b7a3ec05e6a4819e11380e7a78df54fc10f` |
| source or asset | `src/play/settings.js` | `807b9b7d90b478e86bdf04526aece7f3ec5ef531d7b84c8d005830bbd5410011` |
| source or asset | `server/four-search.js` | `1aa6dc83917be879611185ce286227082d850c1fe82f42db1aba44a9d67e125c` |
| source or asset | `server/play-analysis.js` | `94f46f7b08834714af3a48fd26eb884cadf95ae8b54112a7103fe8860cbcc516` |
| source or asset | `server/play-inference.js` | `be344a0609f723a966045407bfd4552a96239643d50d35ccbea4414d338d977f` |
| source or asset | `server/play-pack.js` | `01d8fbb474bc3dae14f01b222e490eb0053d20ed651a86e6570f8d34f18163a4` |
| source or asset | `server/cloud-inference.js` | `61637069c27af39efb3040abc01f1dc1054354d3dc737c829573b2643893d01b` |
| source or asset | `server/partner-engine.js` | `fbd3d95bad59edf6582526536c718d79daf27f7eb6cd9e8a8ca1b00d11634023` |

## 🛠️ Harness and flow recommendations

No benchmark-harness changes were recommended from this evidence.
