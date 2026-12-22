# Italian clue speed and the cost of Four

**Use the exact board cache for the two Italian profiles.** It preserved all 597 decisions in the replay. On this Mac the median wait for the first hint fell by 213 ms. The median time spent choosing clues across a complete game fell by 1.47 seconds. A separate experiment reached 359 ms for the first hint by skipping E5, but changed 8.9% of human-side opening clues.

[Interactive timings](index.html) · [Paired benchmark](report.md) · [Configuration and hashes](report.json) · [Engine design](../../clue-engine.md#italian-board-cache)

Measured on 2026-12-22 against `86fb433b34d57ec177ddecd0d61c4b5f7484bbdd` on an Apple M5 Pro, macOS, Node 26.15.1. Results below use the final paired runs. These are local measurements. They exclude Vercel latency, live internet downloads and physical phone tests. No paid inference calls were made.

## 1. What changes for a player?

### 1a. First click

[Chromium](hints.json) loaded a new page for each request with the model bytes already in the browser cache. The timer starts at the Hints click and ends when the recommendations appear in the page. It includes local index loading, initializing E5 in the first two builds, and scoring. No scoring or explanations ran before the click. All 16 boards were faster with the exact cache. A paired 95% interval puts the reduction in the median at **185 to 231 ms**.

| Owner input | Median | 95th percentile | First hint changed | Extra compressed card data¹ |
|---|---:|---:|---:|---:|
| Released E5 | 1,208 ms | 1,295 ms | reference | none |
| **Live E5 with exact cache** | **996 ms** | **1,046 ms** | **0/16** | **none** |
| Fixed 800-card E5 batch | 364 ms | 438 ms | 6/16 | 1.14 MB |
| Existing 8-bit clue vectors | 357 ms | 412 ms | 4/16 | none |
| Average of 32 batches, 8-bit | 359 ms | 401 ms | 2/16 | 285 KB |

¹ All four new builds include 107 KB of compressed spelling and legality checks. The extra card files are measured after gzip. The timing harness serves local assets and does not model compression over the network. The last three builds are test-only. They throw if the Owner attempts a live embedding. Unfamiliar typed clues and custom cards can still require E5. The 16-board experiment measures the visible wait, with a larger comparison of bot decisions in [section 3](#3-can-we-skip-e5).

### 1b. Clue selection after the vectors are ready

[64 paired games](games.json) used the same actual E5 vectors for both implementations on each turn. The revised 30k profile served the human side (287 turns) and the original 30k served the bot pair (310). A local guesser filled both seats. Each comparison requires exact equality of the full analysis, hazard scores, ranked suggestions and selected clue with targets. All games finished without forced guesses.

| Time spent choosing clues | Observations | Released median | Cached median | Speedup | Released p95 | Cached p95 |
|---|---:|---:|---:|---:|---:|---:|
| Opening | 64 | 229.39 ms | 31.89 ms | 7.2× | 246.14 ms | 41.36 ms |
| First change of side | 64 | 201.99 ms | 3.03 ms | 66.8× | 215.27 ms | 4.90 ms |
| Later turns | 469 | 142.92 ms | 1.32 ms | 108.6× | 197.00 ms | 3.23 ms |
| **Total per game** | **64** | **1,514 ms** | **46.2 ms** | **32.8×** | **1,771 ms** | **56.6 ms** |

Games took a median of nine clues. The total is the sum of scoring and selection time within each game, followed by the median across games. It excludes both guessing and time between turns. Every game saved time. The 95% interval for the ratio of medians was 31.4× to 33.7×. Both intervals in section 1 use 10,000 paired resamples of whole boards. They describe variation over these fixtures on this host.

A [separate browser check](browser.json) used 32 fixed-vector boards with each profile starting once, then swapped teams after revealing two cards. The timed operation ends after ranking, before the bot makes a choice. All 128 rankings matched in each browser. The larger WebKit difference is specific to this desktop run. The interactive chart includes both engines.

| Desktop engine | First search | First change of side |
|---|---:|---:|
| Chromium 149 | 211.05 → 30.8 ms | 190.8 → 2.7 ms |
| WebKit 26.5 | 2,857 → 38 ms | 2,554 → 11 ms |

## 2. Why can Four be faster if BGE is one of its models?

**BGE-small is one of Four.** Four also uses MiniLM-L12, Gemini Embedding 2 and EmbeddingGemma 2. The search reads their precomputed card scores. It makes no calls to the four embedding models during clue selection.

[64 English Core openings](en.json), two rounds in varied order, warm computation only. Each row searches the same 30,000 clues.

| Computation | Median | p95 | What changes |
|---|---:|---:|---|
| Standard BGE | 198.59 ms | 220.70 ms | Compute card similarities and legal clues on this board |
| BGE with a prebuilt table | 39.25 ms | 48.10 ms | Store similarities and word conflicts, keep the same picks on all 64 boards |
| BGE alone, Four search | 12.19 ms | 13.41 ms | Change the search to use counts 1 to 4 |
| **All four, same search** | **20.00 ms** | **21.30 ms** | Add three sets of predictions and check each for risk |

Holding search constant, the three extra models cost **7.82 ms** at the median, or **64%**. They also changed the clue or count on 62 of 64 boards. This experiment measures speed and decision changes. It does not rate clue quality.

- **Precomputation.** Standard BGE may evaluate 25 × 30,000 × 384 vector components per opening. The precomputed tables replace each dot product with a score lookup. A Float32 table for 400 × 30,000 costs 48 MB, or 192 MB for Four. The server holds those tables. Building the single BGE reference table with word conflicts took 15.6 seconds in this test. Loading the already prepared partner engine, including its guesser, took 385 ms locally. Neither time estimates Vercel cold starts.
- **Search.** Standard BGE can consider 511 nonempty groups of nine friendly cards, keeping up to 40 candidates per group. Four picks promising targets from the clue scores and shortlists up to 64 legal clues per count from one through four for detailed risk analysis. A different search can return a different clue.
- **Generative AI.** Normal play uses vector math and stored associations. The English Combined + SWOW reader uses associations prepared offline. A cloud miss on a typed clue can require an embedding request. Only an explicit paid **Explain** click invokes GPT-6 Luna. [Hosting details](../../cloud-play.md) describe the separate routes.

## 3. Can we skip E5?

**The averaged vectors are the closest lightweight alternative tested.** They can skip the 118.3 MB E5 model for a supported board and in-vocabulary clues. The [browser measurements](hints.json) show almost the same wait as simply reading the existing clue vectors. Only 16 boards were timed, so small differences among the three experimental variants are inconclusive.

The [batch check](batch.json) reproduced the reference vectors exactly for all 800 cards encoded in one batch. The same words in 64 batches of 25 gave different values in all 1,600 instances. Their median cosine to the full-deck vectors was 0.983. Repeating an identical batch reproduced it exactly. A fixed card table can therefore change a choice even with the same model, prefix, weights and centering. On the 64-game trajectories from section 1, fixed cards changed 94 of 597 decisions when replayed on the same positions.

### 3a. Matched openings

[1,024 new boards](alternatives.json) use a fresh E5 batch for each live reference. Changes count a different clue or number. Scores are mean friendly cards guessed before the first error or the declared count, averaged over Italian SBERT, DistilUSE and BGE-M3. These three simulated partners see only the clue and public cards. The final column is the paired 95% interval for the difference from live E5 on the human side.

| Owner vectors | Human-side clues changed | Bot-pair clues changed | Hits on human side | Hits on bot side | Human-side change |
|---|---:|---:|---:|---:|---:|
| Live E5 | reference | reference | 1.519 | 1.515 | reference |
| Fixed deck | 129 (12.6%) | 170 (16.6%) | 1.514 | 1.511 | −0.005 [−0.019, +0.009] |
| Existing index | 131 (12.8%) | 172 (16.8%) | 1.522 | 1.500 | +0.004 [−0.013, +0.021] |
| **32-batch average** | **91 (8.9%)** | **123 (12.0%)** | 1.523 | 1.509 | +0.004 [−0.006, +0.015] |

The average uses 32 deterministic shuffles of the 800 cards. Center each group of 25, sum each card's normalized vectors across the groups, quantize to signed 8-bit components with a per-card scale, then normalize on read. It needs 307,200 bytes before compression. No player or game labels enter that calculation.

### 3b. Complete games

The [simulation](transfer.json) used 512 different boards, swapping the two sides on each, for 1,024 games per condition. A fixed external guesser took the human role on each board. It guessed up to the number and stopped on the first mistake. The opposing pair retained the normal guess policy, including passing. Both Owners used the same vector method within a condition and retained their respective clue profiles. The final two conditions also used stored clue vectors for the bot guesser. No run required a forced guess.

| Card vectors and bot guesser | Human-side hits/turn | Bot hits/turn | Human-side Vet losses | 95% interval for change in Vet loss rate |
|---|---:|---:|---:|---:|
| Live E5 | 1.214 | 1.677 | 109 | reference |
| Fixed deck, live guesser | 1.214 | 1.679 | 120 | −0.10 to +2.25 pp |
| Existing index, live guesser | 1.215 | 1.681 | 113 | −0.88 to +1.66 pp |
| Existing index for both | 1.215 | 1.680 | 111 | −1.07 to +1.46 pp |
| Average cards, index clues | 1.215 | 1.686 | 114 | −0.59 to +1.56 pp |

Here pp means percentage points. The intervals use 10,000 paired board resamples, keeping both seat assignments together. They all include zero and leave room for worse safety. The external partners took much more risk than the E5 pair and won only 15 of 1,024 reference games. This is a stress test. It gives little evidence about how often a person would win. No new people played either version.

## 4. What is worth storing?

**Keep the reusable spelling checks and score the current board once.** The [public file](lexicon.json) contains 8,545 blocked pairs and 59,237 spelling penalties. The rest of the [index](../../../public/data/model-lab/it/multilingual-e5-small/manifest.json) is unchanged. The full index grows from 19,895,110 to 20,033,874 bytes, excluding the manifest. The compressed main JavaScript bundle grew by 2,905 bytes in the matched builds. The exact cache still uses live E5. It does not reduce the initial model download.

A 25-card board needs 6 MB for target and warning scores plus about 157 KB of alternate values on average, input vectors and small lookup tables. The current board stores no roles, guesses or recommendations. The game still recomputes danger and clues on demand. A typed clue needs no Owner files. An unavailable spelling table falls back to the original scoring path. A browser without SIMD uses JavaScript.

The [full-deck experiment](fixed.json) checked **96 million Float32 values** against the released scorer, including both profiles, both kinds of score and temporarily illegal clues. All matched on identical inputs. It stored one copy of each original score and a sparse set of 419,478 revised pairs. Building the two dense score references took 9.0 seconds on this Mac.

| Same fixed card inputs, 32 openings | Released | Exact cache, first use | Preloaded deck table | Repeat from board cache |
|---|---:|---:|---:|---:|
| Human-side profile | 224.44 ms | 31.85 ms | 7.10 ms | 3.64 ms |
| Bot-pair profile | 216.56 ms | 31.40 ms | 6.95 ms | 3.83 ms |

The full table would need 196.2 MB raw or 181.0 MB compressed by card, plus the fixed vectors and metadata. Even fetching just 25 card rows would cost a median 5.65 MB compressed per fresh board before reuse. These times exclude that fetch. The extra 24 to 25 ms saved on one opening does not justify this mobile download.

## 5. Reproduce the study

Run the following from the repository root with Node 26, the locked npm dependencies and the two installed Playwright engines. The [study scripts](../../../scripts/language-study/precompute/) keep the alternative vector and deck-table implementations outside the app. The published results contain aggregates and fingerprints. They exclude player records, embedding banks, paid credentials and saved boards.

### 5a. Public checks

```sh
npm run verify:italian-checks
node scripts/scoring-bounds-smoke.mjs
npm test
python3 scripts/language-study/precompute/report.py
node scripts/language-study/precompute/verify-chart.mjs
```

The Python check verifies the recorded version of the study against the source hashes. Run it at the study revision. It needs no private data. The optional [SIMD builder](../../../scripts/language-study/precompute/build-dots.mjs) takes a WABT 1.0.39 `wat2wasm` executable as its first argument. The compiled routine is already included. The [engine notes](../../clue-engine.md#italian-board-cache) cover regenerating word checks.

### 5b. Timing runs with local caches

The repository needs Git object `86fb433`, the [Italian research caches](../../../scripts/language-study/README.md#private-evidence-and-resource-limits), the pinned q8 model in `.cache/huggingface`, the benchmark board vectors, and the [English Core study packs](../association-study/reproduce.md). The optional transfer tests also require the three pinned listener matrices. Use an existing local production build on loopback for the UI tests. The browser harness blocks remote requests and uses local model assets. Run the measurements sequentially on an idle host.

```sh
study=scripts/language-study/precompute
run=$(mktemp -d)
node "$study/lexicon.mjs" > "$run/lexicon.json"
node "$study/batch.mjs" > "$run/batch.json"
node "$study/alternatives.mjs" > "$run/alternatives.json"
node "$study/transfer.mjs" > "$run/transfer.json"
node scripts/language-study/italian-browser.mjs http://127.0.0.1:3535
node scripts/language-study/italian-browser.mjs http://127.0.0.1:3535 timing > "$run/hints.json"
node "$study/games.mjs" > "$run/games.json"
node "$study/fixed.mjs" > "$run/fixed.json"
node "$study/english.mjs" > "$run/en.json"
node "$study/browser.mjs" > "$run/browser.json"
```

The UI timing run needs the local `mean-32.i8` built by either transfer script. Both verify its digest. Git pins the released scorer. Board seeds use a `CODE` prefix and the integer ranges recorded in each file. The harness balances evaluation order and keeps warmups separate. Unlike the independent opening comparisons, the 64-game replay retains the normal in-memory E5 term cache across games.

To refresh this snapshot after reviewing a matching rerun, replace the nine aggregate JSON files together, run `python3 scripts/language-study/precompute/report.py --finalize` with the benchmark skill installed, and check the prose against the new measurements. The [machine-readable comparison](report.json) records the same E5 model in both arms. Only the scorer varies. The other experiments provide context outside that controlled comparison.
