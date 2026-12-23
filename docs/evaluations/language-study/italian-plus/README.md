# Italian clue strategies

**This first experiment compared against the 10,000-clue meaning filter.** The strongest candidate for a bot playing with the existing Italian bot is the same strategy with 30,000 clues. It won **891 of 1,024** follow-up games. Its clues were much harder for Astra and Sol to interpret. No new human players took part.

In this study “current” means the 10k baseline. A [follow-up](../italian-quality/README.md) revised the extra 20,000 scores. See the [deployed profiles](../../../clue-engine.md#italian) for today's settings.

[Interactive comparison](comparison.html) · [Study design](protocol.json) · [Reproduction](../../../../scripts/language-study/italian-plus/README.md)

| 🧩 Change | 🏆 Pick | 💰 Added API spend | 🎯 Correct per opening with Astra and Sol | 🐾 Wins with the deployed guesser | 🎲 Wins with outside embeddings |
|---|---|---:|---:|---:|---:|
| 🏠 Current 10k | Keep for people | $0 | **1.61** | Reference | Reference |
| 📚 30k only | Bot pairs | $0 | 1.20 | **87.7%** | 50.5% |
| 🧭 Four + 30k | Varies by partner | $0 | 1.45 | 17.6% | **55.5%** |
| 🧩 All three | No clear extra gain | $0 | 1.46 | 17.6% | **55.5%** |
| 🗣️ Padova only | Research only | $0 | **1.61** | 49.8% | 50.3% |
| 🧠 Four only | Research only | $0 | 1.38 | 7.2% | 52.2% |

These are the initial side-swapped matches against the current strategy on 256 boards. Each row has 512 games with the deployed guesser and 1,536 with the three outside guessers. Both sides used the same guesser. The two other combinations are in the chart. The larger follow-up used a separate set of boards.

## 1. What changes with the partner

### 1a. The existing Italian bot benefits from more clues

The guesser already recognizes 30,000 words. The experiment lets the clue giver search that many. With the larger bank on both teams, correct cards per turn rose from **1.43 to 1.81** and turns per game fell from **10.85 to 8.71**. Multi-card clues rose from 43.0% to 74.9%. No game ended on the Vet in either set of 256 games. Zero observations still allow a rare failure.

The larger bank won 449 of 512 [initial matches](additional-duels.json) and 891 of 1,024 [repeat matches](replication.json), or **87.0%** with a 95% board interval of **85.1% to 89.0%**. All repeat wins came from completing the cards. The repeat games tested 512 boards in both colors. Excluding 32 boards previously used only for timing gave 87.2%.

With the same deployed guesser, all three changes together won only 90 of 512 games. In games where both sides used all three, early passes rose from 1.9% to 34.7% of turns. The extra words alone fit this bot much better than the Four scoring rule.

### 1b. Astra and Sol exposed a weakness in the extra words

Each model saw only the clue, the number and 25 shuffled public words. On **128 separate boards**, the current strategy scored 1.613 correct cards before the first error. The changes were −0.418 for 30k alone (95% interval −0.590 to −0.242), −0.234 for Four alone (−0.391 to −0.078), zero for Padova and −0.148 for all three (−0.313 to +0.012). Both models favored the current strategy over the full combination, though the interval for that difference includes zero.

The [paired breakdown](depth-diagnostics.json) localizes the loss. On the 92 boards where the 30k strategy selected a new word, first-pick success fell from 88.0% to 54.9%. On the other 36 boards the clue and number stayed identical. Forcing both strategies to ask for two still reduced exact-pair recovery from **52.7% to 29.3%** overall. On the 84 boards where the fixed pair used a new word, recovery fell from **47.6% to 10.7%**. That is a selected subset, so it describes which clues failed without establishing why.

The first 10,000 entries have translated meanings and graded associations. The next 20,000 use agreement between existing embedding scores and retain danger warnings. A larger vocabulary and weaker evidence for those additional words change together in this comparison. With Four, every row uses the same formula. Expanding Four from 10k to 30k improved exact-pair recovery from 32.8% to 37.1% with these two readers. That still trails 52.7%.

### 1c. Outside embeddings reward Four

Italian SBERT, DistilUSE and BGE-M3 played through the announced number or stopped at the first mistake. The deployed bot can pass early. Treat differences between these groups as a mix of strategy, guesser and stopping policy.

| 🧪 Primary contrast | 🃏 Correct per opening | 📐 Change vs 1.506, adjusted 98.75% interval |
|---|---:|---:|
| 🧩 All three | 1.610 | +0.104 [+0.036, +0.175] |
| 🧠 Four only | 1.574 | +0.068 [+0.002, +0.136] |
| 🗣️ Padova only | 1.508 | +0.002 [−0.007, +0.011] |
| 📚 30k only | 1.486 | −0.020 [−0.086, +0.048] |

Four with 30k reached 1.609. Adding Padova changed 21 of 512 openings and added 0.001 cards (95% interval −0.007 to +0.009). Both configurations won 852 of 1,536 initial matches. Four with 30k then won **1,690 of 3,072** follow-up matches, **55.0%** [53.4%, 56.6%]. This average hides a loss with Italian SBERT (41.3%), a gain with DistilUSE (56.4%) and a larger gain with BGE-M3 (67.3%).

In [full games](games.json) with all three changes on both sides, outside guessers gained 0.084 correct cards per turn and games took 0.57 fewer turns. Opponent and neutral picks rose by 0.014 and 0.035 per turn. Games ending on the Vet went from 25.3% to 22.8% (change −2.5 percentage points, 95% interval −6.5 to +1.7). **30k alone increased Vet endings to 35.9%**, a rise of 10.7 points [+6.6, +15.0]. The three outside guessers in aggregate gave it a near-even 50.5% win rate.

## 2. Did the second card improve?

### 2a. Friendly cards and intended targets differ

On natural opening clues asking for two, the three outside guessers picked a second friendly card after a friendly first pick 66.9% of the time with the current strategy and 72.9% with all three changes. Across full games that difference almost disappeared, from 59.0% to 59.3%. The eligible clues change with the strategy.

Fixing the number at two on **all 512 openings** raised the chance of any two friendly cards from 59.1% to 65.0%. The chance of both intended targets was essentially flat, 43.62% to 43.55%. The weaker intended target, defined by lower direct E5 similarity, fell from 63.5% to 59.0%. Astra and Sol recovered both intended targets 52.7% of the time with the current strategy and 38.3% with all three. Better progress on a simulated board does not establish a better shared understanding of a clue.

### 2b. Italian associations helped on a narrow guesser test

The [Padova norms](https://www.rivisteweb.it/doi/10.1421/1223) provide 294 cue words. Only 203 were in the 30k bank, with 1,775 distinct direct cue-to-card links and 5,788 links after adding reverse associations at reduced weight. On the blind boards they changed just 2 of 128 natural clues when added to the current strategy. On 512 new game boards with the three outside guessers, adding them to Four at 30k won **1,538 of 3,072** direct matches against Four at 30k alone, **50.1%** [49.4%, 50.7%]. Changing only the deployed guesser's ranking moved the result by 0 to +0.0011 correct cards per turn across four comparisons.

On [GhigliottinAI](https://huggingface.co/datasets/sapienzanlp/ghigliottinai), the guesser used puzzle solutions as clues and two eligible prompts as targets. Individual target recall rose from 15.89% to 16.93% (+1.04 percentage points, 95% interval +0.42 to +1.76). Finding both remained rare, 1.34% to 1.52%, with an interval spanning zero. There were 195 eligible puzzles, 189 distinct solution cues, 365 target sets and 2,920 layouts. The separate 128 authored examples went from 51.09% to 51.56%, also inconclusive. The [external checks](external.json) used no games from the reserved 62-stimulus survey.

### 2c. Two further checks

Using Four just once per side and returning to the current strategy won 52.0% of games with outside guessers and 39.3% with the deployed one ([switch matches](duels.json)).

On [another 512 openings and 256 game boards](extension.json), predicting missing association grades from the first 10k entries helped 30k find 0.061 more cards on fixed pairs. It left outside full-game pace almost unchanged. A version combining those predicted grades with Four and a penalty for likely passes raised outside second-pick success from 58.7% to 64.0% across games. It still lost ground with Italian SBERT. Adding a learned Padova component to that same strategy changed opening hits by −0.005 [−0.027, +0.018]. On held-out cue groups, its weighted share of recorded associations in the top ten moved from 36.50% to 37.22% [change −1.81 to +3.31 points]. These exploratory variants had no further Astra or Sol calls.

## 3. Performance and evidence

### 3a. Runtime

With an already loaded index and prepared board vectors, the current [warm median search](index-timing.json) took 88 ms at 10k and 273 ms at 30k on an Apple M5 Pro. The expansion adds about 6.90 MB compressed across the two payloads. The [offline lookup tables](fixed-timing.json) gave identical decisions on the 32 timing boards at 10.5 and 27.3 ms. Four at 30k took 24.6 ms with precomputed scores. Four float32 tables for 800 cards and 30,000 clues alone need 384 MB before overhead. The timings exclude startup and say nothing about phone memory or latency.

### 3b. How to read the evidence

- The [frozen selection](selection.json) from `1f4095c` is preserved at `4e75ada`. The study used the app at `2bf27f3`. The control reproduced 100 historical opening decisions. Italian Four uses multilingual E5-small, EmbeddingGemma 2, multilingual MPNet and multilingual MiniLM-L12. It scores candidate clues with all four models and rejects dangerous choices. Models used by the scorer differ from the three outside guessers. Italian SBERT and DistilUSE informed development. BGE-M3 stayed out of this round of selection.
- The [opening scores](openings.json) use 512 paired boards. Four primary contrasts use Bonferroni-adjusted intervals. Other intervals are descriptive 95% intervals. The analysis uses 10,000 paired resamples of boards, keeping guessers and color swaps together. Puzzle intervals resample solution cues. These intervals describe board or cue variation and do not estimate variation across real players.
- The [blind check](blind.json) uses 464 unique requests for public selections after deduplicating 2,048 offers. Astra and Sol each answered all 464 cases in 58 batches. There were no invalid responses, retries, fallbacks or new metered charges. All four records share the same 116 included subscription calls.
- The [audit](audit.json) covers 40,960 completed simulation games across the initial tests and follow-ups. The board counts above are the relevant sample sizes. The [full combination](duels.json) was selected before the initial duel, the [six additional matchups](additional-duels.json) used the same boards, and the [follow-up](replication-plan.json) fixed three matches before scoring a separate board set. Keep private model tables and speaker data out of the shipped assets.

### 3c. Detailed records

[Four](it-four-report.html) · [30k expansion](it-wide-report.html) · [Padova](it-padova-report.html) · [All three](it-combined-report.html)
