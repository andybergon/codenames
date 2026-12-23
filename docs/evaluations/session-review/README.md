# Treats strategy review

[Open the interactive report](index.html) · [Matchups](index.html#partners) · [Paired gains](index.html#effects) · [Runtime and cost](index.html#cost) · [Board replays](index.html#boards)

**Keep normal play free of live generative calls.** The most useful work happens before the game. Store how strongly each clue points to each card, then choose a clue for the actual teammate. A model that understands a person's clues well can still write poor clues for someone else.

The report covers the English and Italian experiments through the 2026-12-22 game release `86fb433`. It includes 473 views of 4,147 results. Some views reuse the same observations, change the reader, or isolate one subset. They cannot be combined into a single success rate. There is no new human trial of bot-written clues in this report.

For measurements after the report cutoff, see the [English](../english-precompute/README.md) and [Italian](../italian-precompute/README.md) cache benchmarks. The original timing comparisons below predate these optimizations.

## 1. What changed in English

| Test | Before | After | Interpretation |
|---|---:|---:|---|
| [1a1 · 64 openings, same simulated reader](index.html#1a1) | BGE 1.58 | Four 2.23 | Friendly cards per opening, with compulsory guessing. Sol scored 2.22. |
| [1c1b · 512 games with matched Cohere](index.html#1c1b) | BGE 0.911 | Four 1.151 | Correct cards per turn. Games ending on the Vet fell from 86 to 6. |
| [2a1 · 160 human clues](index.html#2a1) | BGE with bridges 46.6% | Combined + SWOW 66.6% | Average intended-target recall. Sol scored 66.3%, Astra 64.9% and Terra 60.1%. |
| [2d1 · 7,703 Cultural Codes turns](index.html#2d1) | Gemini 2 70.25% | Combined + SWOW 75.14% | Separate cross-fitted comparison. Combined alone reached 74.71%. |

**Giving clues.** Four anticipates mistakes by several readers. Against Cohere the benefit was mostly safety. The proportion of multi-card clues fell from 67.4% to 46.8%. Turns fell from 13.43 to 13.14, with a paired interval for the change from −0.64 to +0.06. The reader was outside the search and selection, although the team had already seen opening diagnostics. The 64-opening test used the packed reader with a Gemma approximation for 12 of 279 distinct queries. When other GPTs judged the clues, [Astra](index.html#1b1) and [Sol](index.html#1b2) did better than Four. The choice of evaluator matters.

**Choosing who writes.** In [1d1](index.html#1d1), Four gave Cohere 1.156 cards per turn. Letting Combined + SWOW propose the shortlist gave 1.131. Letting it make the final decision too gave 1.054 and 36 Vet endings in 256 games, compared with one for Four. The union of both shortlists gave 1.156 and took roughly twice as long. Use the packed reader to interpret human clues.

**Guessing.** [2a1](index.html#2a1) measures first-N ranking, including invalid responses as misses. The gain over BGE with bridges was 20.0 percentage points [13.9, 26.3]. The difference from Sol was +0.3 [−5.2, +5.8]. On three-target Strategy clues, [Astra initially led by 7.5 points](index.html#2a5). On [56 additional triples](index.html#2b5), its lead was 4.8 [−0.6, +10.1]. The study supports testing optional help on triples. It does not establish a general advantage from running a GPT every turn.

[2v](index.html#2v) recombines outcomes for 64 singles, 64 doubles and 32 triples. It shows the packed reader and all seven nonempty choices of which counts to send to each GPT. A single live decision per selected turn is assumed. The most promising policy used Astra for 20% of clues and reached 68.65%. Selection used these same scores. No such rule was deployed.

**Bot pairs.** Standard BGE, Greedy and Planner scored 1.634, 2.011 and 2.143 cards per turn at 30k in [5f](index.html#5f). Greedy maximizes immediate progress. Planner also checks which targets remain coverable. At 100k Planner gained only another 0.048 per turn. A different or noisy reader can break the planned order, as [5j1](index.html#5j1) and [5j2](index.html#5j2) illustrate. The shipped English bot pair keeps BGE.

## 2. What changed in Italian

**The two 30k versions share every clue.** Revised scores change how strongly the last 20k words support a target. Earlier danger warnings remain available. Your teammate, requested Owner hints and Train use the revised profile. Two bots on the other team use the previous one. Existing 3k and 10k preferences still apply.

| Test | Before | After | Evidence |
|---|---:|---:|---|
| [3b1 · first 10k](index.html#3b1) | E5 0.55 | Meaning filter 1.65 | 96 openings, mean friendly picks from Astra and Sol |
| [3a1a · ordinary openings](index.html#3a1a) | Previous 30k 1.21 | Revised 30k 1.57 | 240 fresh boards. The 10k control gave 1.58. |
| [3a2a · only the extra 20k](index.html#3a2a) | 93/480 pairs | 273/480 pairs | Two readings of each of 240 boards. Both targets must be recovered. |
| [3d1 · identical assigned pairs](index.html#3d1) | 36.8% | 41.3% | 223 assignments. The interval for the gain touches zero. |
| [4a1 · interpreting typed clues](index.html#4a1) | E5 26.5% | E5 with links 51.1% | 128 authored clues with eight distractor sets each. This earlier improvement applies at every size. |
| [5e1 · app bot pair](index.html#5e1) | 10k 1.419 | Previous 30k 1.802 | 100 paired games. Mean turns fell from 10.93 to 8.69. |

The revision uses the extra words more selectively. They provided 33.8% of its ordinary clues, down from 72.9%. Against previous 30k it gained 0.360 friendly cards per opening [0.238, 0.481]. Against 10k the change was −0.013 [−0.081, +0.054]. Forcing an extra word but allowing free target choice yielded the clearest pair gain, 37.5 points [30.2, 45.0]. The much smaller gain for fixed targets suggests that target selection helps explain the difference. On [1,024 separate fixed pairs](index.html#3m5), reverting to an old offer when the revision found none also increased Vet hits.

The previous 30k beat the revision in [411 of 512 head-to-head games](index.html#5c1). The same built-in reader played both sides, swapping colors on 256 fresh boards. In the 100-game app comparison against 10k, 88 games were shorter, 11 unchanged and one longer. Neutral picks increased from one to four. Neither version hit the Vet or an opponent. The [English MiniLM stress test](index.html#5e2) ended on the Vet 58 times in 100 games at 30k. That mismatch is a warning against treating any shorter game as better.

## 3. What costs time

| Path | Prepared ahead of time | Runtime boundary |
|---|---|---|
| English clue for a human | BGE, MiniLM-L12, Gemini Embedding 2 and EmbeddingGemma 2, four 400 × 30,000 tables totaling 192 MB | Four searched in 22 ms at the median on the 64 openings. Sol took 5.05 seconds per command. |
| English human clue | Combined + SWOW, one 12 MB table with offline Qwen and association signals | A table hit took about 0.048 ms locally. A miss can require a hosted embedding request. |
| Italian clue | E5 index and sparse links for both profiles | Warm app-code search took 69.8 ms at 10k, 208.6 ms for previous 30k and 212.5 ms for revised 30k. The device does the work. |
| Italian human clue | Local E5 and association table | A new word took 1.61 ms to encode and 0.033 ms to rank with links in the local test. |

Times are median measurements with different boundaries. Local scoring excludes setup and network delivery. GPT command times include startup, transport and generation. Single-clue timing probes were separate from the batched guessing benchmark. These are not measurements of phone latency, cold starts or a production bill. The [calculator](index.html#cost) separates Cloudflare tokens and Vercel usage from the one-time study runs. It links the price sources and uses illustrative inputs. Explain is a separate, optional generative request.

The six Italian files transferred 12.44 MB compressed, up from 5.00 MB for 10k. Typing a clue requires 1.86 MB of that data. All three figures include the manifest and exclude the separate E5 model. Both 30k profiles share one download. Dense tables cut revised search to [18.9 ms](index.html#6b1) on 32 openings with identical ordered selections, but one profile requires 192 MB before metadata. Those tables are an experiment. The public release uses sparse corrections.

## 4. Replay the decision

- [English 21005](index.html#21005) shows why the reader stops after OPERA on HAYDN 2. SIGNING 2 ties CONTRACT and HAND together. [21041](index.html#21041) and [APPLE 2](index.html#apple) separate a correct ranking from willingness to keep guessing.
- [Italian 50501](index.html#50501) compares PAGLIACCIO 3 with MERCANTILE 2 for NEGOZIO and MARINAIO. [50512](index.html#50512) shows the revision recovering a useful 10k clue. [50510](index.html#50510) drops a fragile third target.
- [PIOGGIA 1](index.html#pioggia) illustrates an earlier change in guessing. [Bot match 63](index.html#63) and [counterexample 84](index.html#84) show why a faster bot game need not imply clearer clues.

The examples were chosen to explain mechanisms. APPLE and PIOGGIA are constructed diagnostics. The other seven use generated boards. No private human board is reproduced. Results on the full samples determine the conclusions.

## 5. Read and reproduce the results

The [source map](sources.csv) gives each input's path, Git revision and SHA-256 prefix. [Results](results.csv) use one row per method per view. A score with `fraction_0_to_1=1` is a proportion. [Paired gains](gains.csv) contain raw differences and interval endpoints. For sections marked percentage points, multiply all three values by 100. `level` is the confidence level in percent. Blank measurements are unavailable. The chart selector and search preserve the panel IDs.

Compare within a panel. Cultural Codes predictions use the public remaining cards, including untargeted teammates. The old role-dependent candidate pool is excluded from the headline comparison. Cross-fitting, stricter grouping and outside readers test different failure modes. Clue-family or board intervals cannot measure generalization to new players. The two primary Italian comparisons against previous 30k use 97.5% intervals. Other displayed paired gains use 95%. The larger set of exploratory comparisons has no global multiple-comparison correction.

Open the HTML directly. No service, private assets or Vercel credentials are needed to view it. To rebuild, use Python 3.9 or later from the root of a full clone. Git history contains the Italian study aggregates at `85b41be`, the release at `86fb433` and the earlier baseline at `2bf27f3`.

```sh
python3 scripts/language-study/session-review/paired.py
python3 scripts/language-study/session-review/build.py
node scripts/language-study/session-review/verify.mjs
```

The [builder](../../../scripts/language-study/session-review/build.py) reads pinned aggregate files from Git and the archived timing and example inputs in its own folder. The [paired analysis](../../../scripts/language-study/session-review/paired.py) matches the 100 seeds at `2bf27f3` and `86fb433` and resamples whole games 10,000 times. The [browser checks](../../../scripts/language-study/session-review/verify.mjs) require installed Playwright Chromium and WebKit and open a local file.

The optional [boards](../../../scripts/language-study/session-review/boards.mjs), [reader timing](../../../scripts/language-study/session-review/readers.mjs) and [Italian timing](../../../scripts/language-study/session-review/runtime.mjs) runners require the matching release, cached models or study data. They replace their own JSON snapshots. Repeating a timing run will change the numbers. The [transfer snapshot](../../../scripts/language-study/session-review/network.json) records the six gzip response sizes at release. The self-contained HTML and CSVs remain usable without any of these inputs.
