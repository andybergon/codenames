# Treats association study · 2026-12-19

Start with the [partner-specific results](strategy-followup.md) and [interactive vocabulary, speed and accuracy charts](strategy-results.html).

**The [follow-up strategy study](strategies.md) supersedes this initial screen.** It compares the blend with a search that predicts several different guessers. It also reruns retrieval with all visible words. The Cultural Codes target metrics below use a historical restricted pool that omitted untargeted goal cards. The first-guess measures already used all remaining words.

This earlier screen kept the Play defaults and identified a 50/50 BGE-small and MiniLM-L12 clue giver for further study. Google's [EmbeddingGemma 2](https://huggingface.co/google/embeddinggemma-2) was the strongest local model here for interpreting a human clue. No new human responses were collected.

[Cloud provider comparison and vocabulary scaling](cloud.md) · [1. Full games](#1-full-games) · [2. Recorded clues](#2-recorded-clues) · [3. Opening decisions](#3-opening-decisions) · [4. Human evaluation](#4-human-evaluation) · [5. Scope](#5-scope) · [Reproduction](reproduce.md)

## 1. Full games

### 1a. Additional 48 boards

All rows use the same calibration boards. Each side gives clues with the indicated policy. Each guesser sees only public information. In self-play the guesser changes with the clue giver. Correct cards per turn is a ratio of total friendly hits to total turns. The intervals resample paired boards 10,000 times. Error columns are counts over 48 games.

| Guesser | Clue giver | Correct/turn | Change vs BGE, 95% interval | Opponent | Neutral | Vet | Turns/game |
|---|---|---:|---|---:|---:|---:|---:|
| MiniLM-L6 | BGE | 1.043 | reference | 16 | 33 | 0 | 14.08 |
| MiniLM-L6 | BGE + L12 | 1.168 | +0.125 [+0.091, +0.162] | 3 | 20 | 0 | 13.04 |
| MiniLM-L6 | BGE reviewed by Gemma | 1.035 | -0.008 [-0.034, +0.019] | 21 | 40 | 0 | 14.17 |
| MPNet | BGE | 0.834 | reference | 39 | 84 | 2 | 16.02 |
| MPNet | BGE + L12 | 0.914 | +0.080 [+0.042, +0.119] | 24 | 49 | 3 | 15.19 |
| Self | BGE | 1.649 | reference | 0 | 0 | 0 | 9.50 |
| Self | BGE + L12 | 1.667 | +0.018 [-0.048, +0.084] | 0 | 0 | 0 | 9.40 |

The blend gained 12.0% with MiniLM-L6 and 9.6% with MPNet. MiniLM-L6 shares a model family with the blend. The MPNet gain matters because it does not share either component. The extra MPNet Veterinarian loss leaves the risk difference uncertain at +2.1 percentage points [−6.3, +12.5]. That upper bound exceeds the project's +5 point safety limit. Zero events in the other cells cannot establish safety. The MPNet control needed one forced guess after two passes. No calibration games stalled or needed fallback clues.

### 1b. Initial 20 boards

The opening screen ran 16 configurations on 20 smoke boards. The continuation ran seven configurations on 48 calibration boards, for **656 full-game simulations on 68 distinct boards**, excluding setup checks. Keep the two stages separate because the first informed selection. The comparator can block a variant even with a higher Fun Index. This index combines ambition, momentum, suspense and flow and has no player ratings.

| Configuration | Correct/turn | Opponent | Neutral | Vet | Forced | Multi % | Fun | Verdict |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| base | 1.712 | 0 | 1 | 0 | 0 | 69.0 | 93.5 | reference |
| gemma2-same | 1.596 | 0 | 0 | 0 | 0 | 61.6 | 94.4 | block |
| blend-gemma2-same | 1.607 | 0 | 0 | 0 | 0 | 63.4 | 91.7 | block |
| blend-minilm-l12-same | 1.642 | 0 | 0 | 0 | 0 | 64.8 | 93.5 | block |
| review-same | 1.737 | 0 | 0 | 0 | 0 | 72.1 | 94.8 | needs-more-data |
| transfer | 1.049 | 6 | 17 | 1 | 0 | 70.9 | 58.5 | reference |
| gemma2-minilm-l6 | 0.898 | 12 | 33 | 3 | 0 | 62.0 | 51.7 | block |
| blend-gemma2-minilm-l6 | 1.098 | 5 | 14 | 0 | 0 | 60.4 | 61.9 | needs-more-data |
| blend-minilm-l12-minilm-l6 | 1.191 | 2 | 6 | 0 | 0 | 62.1 | 72.3 | needs-more-data |
| review-minilm-l6 | 1.037 | 4 | 17 | 2 | 0 | 70.6 | 59.4 | needs-more-data |
| conservative | 1.052 | 2 | 13 | 0 | 0 | 45.0 | 48.9 | needs-more-data |
| bold | 1.007 | 7 | 24 | 1 | 0 | 82.6 | 59.7 | block |
| bge-small-mpnet | 0.830 | 14 | 21 | 6 | 1 | 72.3 | 42.8 | reference |
| gemma2-mpnet | 0.851 | 8 | 34 | 2 | 2 | 62.2 | 49.7 | block |
| blend-minilm-l12-mpnet | 0.922 | 9 | 16 | 2 | 0 | 61.5 | 48.9 | needs-more-data |
| review-mpnet-base | 0.862 | 13 | 20 | 5 | 0 | 68.6 | 42.6 | needs-more-data |

The three controls are base (self), transfer (MiniLM-L6) and bge-small-mpnet. The prefix identifies the clue giver. Review means a Gemma second opinion, blend means equal weight with BGE. Conservative and bold vary only multi-clue tolerance from 10 to 0 and 20 with MiniLM-L6 guessing. Raising it pushed multi-card clues above 82% but cost correct guesses. The blend gave fewer multi-card clues. On board 21, BGE chose LASER for GLASS, GOLD and FIRE. The blend chose LASERS for GLASS and FIRE. This illustrates the different target counts without proving which a human would prefer.

The blend's self-play smoke delta was −0.069 [−0.168, +0.023], failing the project's non-inferiority gate. The additional self-play result was inconclusive. The latter does not erase the first. The review experiment improved opening decisions but its complete MiniLM games had more errors. [Game metrics and fingerprints](games.json) · [MiniLM transfer record](transfer.html) · [Ledger](ledger.md)

## 2. Recorded clues

### 2a. Source-specific results

All values below are percentages. CC denotes Cultural Codes (7,703 turns, 7,625 usable first guesses). Target recall credits partial recovery at the intended number. Avoid measures turns containing at least one black card among those picks. Connector measures exact recovery of both targets on 2,250 tasks. The last three columns measure overlap at the actual guess count, separately for Strategy and Structure human clues (4,009 responses), GPT clues (2,327) and CodeNamesAgent (443). They cover 14,404 recorded guess sequences together with CC. The formats and stakes differ.

| Method | CC target | CC first | CC avoid ↓ | Connector pair | Human | GPT | Co-occurrence |
|---|---:|---:|---:|---:|---:|---:|---:|
| BGE | 58.81 | 52.42 | 9.27 | 23.91 | 61.47 | 62.64 | 42.13 |
| MiniLM6 | 57.94 | 51.93 | 9.46 | 24.27 | 62.37 | 63.89 | 43.66 |
| MiniLM12 | 58.19 | 52.00 | 10.37 | 28.18 | 62.06 | 64.79 | 43.63 |
| MPNet | 55.83 | 49.86 | 10.67 | 19.82 | 59.52 | 61.44 | 40.97 |
| Gemma raw | 68.57 | 61.46 | 7.18 | 35.96 | 68.06 | 68.80 | 45.74 |
| Gemma | 71.02 | 63.55 | 6.69 | 36.71 | 70.19 | 69.70 | 46.92 |
| Gemma 128 | 62.59 | 56.42 | 8.58 | 32.36 | 64.41 | 66.51 | 41.59 |
| Gemma 256 | 68.61 | 61.30 | 6.97 | 34.98 | 69.09 | 69.49 | 45.33 |
| Gemma 512 | 70.32 | 63.11 | 6.91 | 36.67 | 70.07 | 70.18 | 46.85 |
| BGE+MiniLM12 | 62.06 | 55.37 | 8.83 | 29.07 | 64.70 | 65.12 | 45.03 |
| BGE+Gemma | 68.75 | 61.64 | 7.37 | 34.62 | 68.45 | 69.19 | 47.71 |
| Voyage | 66.61 | 59.59 | 7.92 | 36.27 | 68.71 | 69.40 | 47.47 |
| Gemma+Voyage | 71.02 | 63.69 | 6.87 | 37.11 | 71.96 | 70.96 | 49.62 |
| Gemma scaled | 71.40 | 63.99 | 6.69 | 36.93 | 70.45 | 70.25 | 46.20 |
| Gemma coherent | 71.05 | 63.55 | 6.69 | 36.13 | 70.59 | 70.13 | 47.96 |
| Gemma contrast | 71.07 | 63.75 | 6.74 | 35.51 | 69.06 | 68.89 | 46.28 |

Gemma improved CC target recall by 12.21 percentage points [10.52, 14.10], first-guess agreement by 11.13 [9.30, 12.99] and avoid rate by −2.58 [−3.34, −1.83]. The 95% intervals resample whole clue strings within each source 2,000 times. Repeated boards and players can still be correlated. The historical benchmark encoded evaluation terms in separate batches and reported 58.72% BGE recall. A separate-batch recheck gave 58.73%. The matched run used one ordered term list per model and gave 58.81%. All paired deltas above use that fresh control.

### 2b. Why the distinction matters

Train uses MiniLM-L6. Play uses BGE-small with a 30k clue bank, legal-word filtering, hybrid scoring and guarded WordNet help on weak multi-card clues. A guesser ranks a fixed clue. A clue giver searches thousands of words and may exploit associations peculiar to its own model. Gemma's 71.02% target recovery coexisted with a drop from 1.049 to 0.898 cards per turn when MiniLM interpreted its generated clues. A direct embedding score cannot establish the quality of that search.

Each local model was centered on the same 30k words and normalized unless labeled raw. Gemma 128, 256 and 512 truncate before normalizing and centering. At 512 the CC recall loss was 0.70 points. Scaled divides cosine by the card's root mean square similarity over the vocabulary. Coherent and contrast add or subtract 0.20 times a weighted average of similarity to the other cards, weighted by exp(12 × clue similarity). These exploratory adjustments gave small, inconsistent gains. Voyage used cached vectors only. The best exact-pair blend improved little over local Gemma and would require another model.

The two local blends concatenate centered unit vectors at equal weight, then recenter and normalize. Full-game external indexes quantize clues and board vectors to int8 and match BGE's sampled similarity mean and deviation before scoring. Production BGE uses runtime board vectors and supports concept bridges in self-play. Cross-model runs use direct ranking. These are configured-system comparisons. The blend's 768-dimensional clue table alone requires 23.04 MB before encoding versus 11.52 MB for BGE. Browser inference, download and device latency were not measured. On this Mac the 31,294-term embedding batches took 12.6 s for BGE, 8.1 s for L6, 14.1 s for L12, 33.6 s for MPNet and 17.1 s for Gemma on MPS, excluding model loading. Different runtimes and concurrent jobs limit speed comparisons.

[All metrics, dataset commits and uncertainty](retrieval.json)

## 3. Opening decisions

On 128 development boards, each side proposed up to six legal alternatives of the original clue size. The reviewer either added 100 times the weakest target's cosine margin over the strongest other card to the Play score, or used only that margin. Each independent listener ranked public words, guessed up to the number and stopped on its first miss. This isolates opening decisions and excludes dynamic passes. Cells show correct cards / opponent / neutral / Vet across 256 sides.

| Owner | Reviewer rule | Changed | MiniLM-L6 | MPNet | Voyage |
|---|---|---:|---|---|---|
| bge-small | original | 0 | 439 / 37 / 52 / 1 | 374 / 57 / 67 / 5 | 398 / 44 / 56 / 7 |
| bge-small | weighted | 78 | 462 / 31 / 39 / 1 | 403 / 47 / 60 / 3 | 444 / 36 / 31 / 6 |
| bge-small | margin | 164 | 472 / 27 / 33 / 2 | 403 / 51 / 54 / 6 | 454 / 37 / 31 / 4 |
| gemma2 | original | 0 | 392 / 62 / 46 / 7 | 399 / 53 / 56 / 4 | 515 / 17 / 14 / 0 |
| gemma2 | weighted | 83 | 418 / 54 / 34 / 6 | 421 / 42 / 50 / 2 | 509 / 22 / 14 / 1 |
| gemma2 | margin | 160 | 435 / 45 / 42 / 2 | 403 / 38 / 59 / 5 | 510 / 19 / 18 / 0 |

Gemma reviewed BGE and BGE reviewed Gemma. Weighted Gemma review increased friendly hits for all three listeners without raising Vet counts on these openings. Margin alone increased Vet hits for two listeners. The reverse review hurt Voyage. [All paired intervals by board](openings.json)

## 4. Human evaluation

The [36 synthetic challenges](challenge.json) deliberately pair plausible alternatives with intended targets. BGE matched 8 pairs, Gemma 6. Neither matched any of the six polysemy or six indirect cases. For BANK both picked LOAN and WALLET instead of LOAN and RIVER. Those alternatives are defensible. Use this set to inspect ambiguity, never as human ground truth.

The [blinded form generator](../../../scripts/association-study/blind.mjs) found 22 equal-count opening disagreements on the 48 calibration boards. Each form contains 11 clues per model. The same board gets the opposite model on the other form. Human guesses, ratings, long-term training benefit and actual enjoyment remain unknown. A reviewed blinded round and an authorized held-out run are required before promotion.

## 5. Scope

The first trainer commit was 2026-07-10. The prior broad embedding report was generated 2026-07-26 and committed 2026-07-29. The multi-clue change was 2026-08-05, the scoring and API fixes 2026-09-06 and the last pre-study commit 2026-09-07. The dates are Git and report evidence. They cannot establish the last time anyone played.

The experiment started from d3a7369 and rebuilt the current controls because the July baseline uses tolerance 5. English only. No user analytics, new provider charges, production changes or held-out boards. No raw third-party research rows or weights are distributed. [Methods and exact commands](reproduce.md)
