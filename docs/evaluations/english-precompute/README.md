# English clue speed

The exact cache saved **1.46 seconds of clue scoring per local game**, **160 ms on the first request for hints in Chromium** and **98 ms in WebKit**. All 1,896 decisions in 192 simulated games matched the released implementation. The model, 30,000 clues, risk rules, guessers and on-demand hints stayed the same.

[Interactive timings](index.html) · [Methods and configuration](report.md) · [Machine-readable record](report.json) · [How the cache works](../../clue-engine.md#english-board-cache)

Measured on 2026-12-22 on an Apple M5 Pro, Node 26.15.1. All times are elapsed milliseconds. Server rows run the production scoring modules against the existing private packs on this Mac. They exclude Vercel startup, transport, login and admission. No real players or physical phones took part.

## 1. Clue scoring per game

Each row compares the same 64 games before and after the optimization. Sum the time to search and select clues on both teams, then take the median across games. This excludes embedding the board, guessing, UI delays and time spent thinking.

| Test | Decisions | Before | Cached | Speedup | Paired 95% interval |
|---|---:|---:|---:|---:|---:|
| [1a. Local BGE](local.json) | 605 | 1,521 | 57.2 | 26.6× | 25.2–28.1× |
| [1b. Server BGE](cloud.json) | 632 | 1,608 | 59.5 | 27.0× | 25.9–28.1× |
| [1c. Four and BGE](mixed.json) | 659 | 902 | 51.1 | 17.7× | 16.8–18.7× |

**1a and 1b** use 32 Core and 32 Extended games each. Local BGE uses the actual quantized model and the guarded concept guesser. Server BGE uses the existing pack. **1c** uses Core, with Four in the human's team and BGE in the opposing pair. In every case a public-only guesser plays the human seat. No run required a forced guess.

The three samples use different seeds. Compare versions within a row. These runs test speed and exact agreement, with no change in strategy or claim about human preference. A warm process handled consecutive requests. See [3e and 3f](#3e-and-3f-other-games-on-the-same-server) for competing games.

## 2. What gets faster on a turn?

| Test | Turns | Before | Cached | Cached p95 |
|---|---:|---:|---:|---:|
| 2a. Local BGE opening | 64 | 232.8 | 32.2 | 36.9 |
| 2b. First side change | 64 | 199.4 | 6.5 | 10.3 |
| 2c. Subsequent BGE turns | 477 | 143.2 | 2.1 | 5.5 |
| 2d. Four giving a clue to the simulated human | 315 | 10.5 | 1.7 | 4.0 |

**2a–2c.** Compute the word-to-clue scores once on the current board. Reuse a column only when its input vector and the index match. The [prebuilt spelling checks](lexicon.json) replace a scan of all 30,000 clues against every remaining word. Recheck exclusions, roles and group risk on every turn.

**2d.** Four already had the BGE-small, Gemini Embedding 2, MiniLM-L12 and EmbeddingGemma 2 scores on disk. It now reuses each word's mean and disagreement, identifies targets after the shortlist, and reuses the order of possible guesses when calculating risk. Unsafe multi-card declarations can stop early. Singles retain the complete risk calculation for rescue.

- The [geometry check](geometry.json) matched all 24,030,000 Float32 scores for 801 server words with both SIMD and plain JavaScript.
- The [Four check](partners.json) compared 42,114 complete suggestions across 384 positions, including order, exclusions, values, missed targets, reversed boards and undo. Eight synthetic all-tied boards checked the lowest-risk single fallback separately.
- The shared shortlist changes also preserved all 597 decisions in the [Italian replay](../italian-precompute/games.json). The original decision digest was unchanged.

## 3. What a player waits for

| Test | Pairs | Before | Cached | Speedup |
|---|---:|---:|---:|---:|
| [3a1. First hint in Chromium](hints.json) | 24 | 762.6 | 602.6 | 1.27× |
| [3a2. First hint in WebKit](hints-webkit.json) | 24 | 834.0 | 736.0 | 1.13× |
| [3b. First server BGE request](cold.json) | 8 | 300.6 | 124.9 | 2.41× |
| [3c. First server Four request](cold.json) | 8 | 445.0 | 203.0 | 2.19× |

**3a.** A new 390 × 844 page initialized BGE from cached weights. Both builds loaded their files through local Playwright routes. The clock ran from the click to suggestions appearing in the DOM. All 48 requests were faster, with paired 95% intervals of 152–171 ms saved in Chromium and 90–110 ms in WebKit. There were no Owner shard requests before the click and no scoring or explanation API requests. A first-ever download would add time.

**3b and 3c.** A fresh Node process read and verified local packs and performed one search. Node startup and module imports are excluded. The operating system could cache the files. Four's load alone fell from 402 to 190 ms by scaling and validating its 48 million table entries in one pass. Eight trials give limited evidence about the slowest requests.

### 3d. Browser scoring only

[24 paired boards per engine](browser.json), real centered vectors in memory. The next search changes team, reveals up to two cards and excludes a previous clue. All 96 rankings matched. Both browsers also passed checks with SIMD disabled and with the optional word checks missing.

| Engine | Opening before | Opening cached | Next before | Next cached |
|---|---:|---:|---:|---:|
| Chromium | 229.3 | 28.9 | 196.5 | 5.9 |
| WebKit | 126.0 | 51.0 | 105.5 | 26.0 |

### 3e and 3f. Other games on the same server

[64 return positions per engine](interleave.json). A friendly and a neutral card are revealed. Compare the next search immediately and after seven other boards have used the same warm process. All requests are serial. This tests eviction, without modeling parallel traffic or waiting in a queue.

| Engine | Before | Immediate return | After seven boards | Speedup after seven |
|---|---:|---:|---:|---:|
| 3e. BGE | 190.9 | 5.9 | 25.1 | 7.6× |
| 3f. Four | 15.4 | 2.0 | 3.0 | 5.2× |

## 4. Vocabulary size and cost

[Train measurements](picker.json) score both sides of a new board with actual centered embeddings, including board metrics. Each cell shows **before → cached** in milliseconds across eight matched boards. All 12 configurations matched on a fresh and repeated analysis.

| Vocabulary | MiniLM-L3 | MiniLM-L6 | BGE-small | Local score matrix |
|---|---:|---:|---:|---:|
| 4a. 3,000 | 33.2 → 5.1 | 32.2 → 3.8 | 42.8 → 7.0 | 0.3 MB |
| 4b. 10,000 | 94.1 → 13.2 | 90.2 → 11.3 | 114.9 → 15.0 | 1 MB |
| 4c. 30,000 | 271.4 → 37.6 | 246.5 → 30.7 | 271.4 → 37.9 | 3 MB |
| 4d. 100,000 | 942.0 → 123.9 | 888.2 → 110.4 | 960.1 → 123.7 | 10 MB |

The public checks add **18,550 bytes gzipped** on demand. The main bundle grew by 787 bytes gzipped between these builds, including refreshed picker measurements. The private BGE and Four files are unchanged. Each warm instance can retain 12 MB for BGE or 30.72 MB for Four in numeric arrays, plus bookkeeping. No extra inference calls or model charges are introduced. This test incurred no metered API cost and does not measure a Vercel bill.

**Why keep live encoding?** [Encoding all 800 English cards together](frozen.json) changed the centered vector in all 1,600 comparisons against 25-card batches, even though the median cosine was 0.992. Of 64 openings, 18 changed clue or number and 25 changed when intended targets also counted. That shortcut was excluded. Combined + SWOW, optional explanations and handling of uncached human clues remain unchanged.

## 5. Reproduce the comparison

The [fixture](../../../scripts/english-precompute/fixture.mjs) loads commit `313801be8b359351a349ec94704c05e69c013c7e` in a separate module graph. The [hints test](../../../scripts/english-precompute/hints.mjs) builds both versions. Scoring alternates the order of the two versions by turn and board, balanced across seats and decks. Reported speedups divide unrounded or high-precision medians. Intervals use [10,000 paired resamples](../../../scripts/language-study/precompute/stats.mjs) by board on one host. They describe variation over these fixtures.

### 5a. Public checks

Run from the root with dependencies and Playwright installed. The first command checks the recorded results and implementation digests on this snapshot. The standard [picker benchmark](../../../scripts/generated/model-picker-benchmark.json) uses synthetic inputs and a fresh cache per iteration. Its numbers differ from section 4.

```sh
python3 scripts/english-precompute/report.py
npm run verify:english-checks
npm test
```

### 5b. Matched reruns

Use Node 26 with the Git reference above, all three local q8 encoders under `.cache/huggingface`, the [Play pack](../../cloud-play.md) at `.cache/play-packs/cloudflare.bin` and the [private partner tables](../../cloud-play.md#4-enable-human-teammates-on-a-private-host) under `.cache/strategy-study`. The scripts disable remote model loading. No API credentials are required.

```sh
set -e
out=$(mktemp -d)
node scripts/partner-play-smoke.mjs --private
for name in lexicon geometry partners picker browser hints cold interleave frozen
do
  node "scripts/english-precompute/$name.mjs" > "$out/$name.json"
done
node scripts/english-precompute/hints.mjs --webkit > "$out/hints-webkit.json"
for mode in local cloud mixed
do
  node scripts/english-precompute/games.mjs "$mode" > "$out/$mode.json"
done
node scripts/language-study/precompute/games.mjs > "$out/italian-recheck.json"
```

Each JSON includes its fixtures or signatures. The game harness aborts if the two implementations disagree. Keep the aggregate results separate from private tables and rows. To refresh after reviewing a full run, replace the thirteen measurement JSON files together, run `python3 scripts/english-precompute/report.py --finalize` with the benchmark skill installed, and run the public verification again.
