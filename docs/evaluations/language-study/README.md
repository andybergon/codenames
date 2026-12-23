# Treats language tests · 2026-12-21

[Offline charts](comparison.html) · [Italian meaning filter](meaning.md) · [Extra Italian clues](italian-quality/README.md) · [English detail](english.md) · [How to reproduce](../../../scripts/language-study/README.md)

**Italian Play and Train now search 30,000 clues.** The [current setup](../../clue-engine.md#italian) uses revised scores for a human teammate and the original 30k scores for a pair of bots. The first three experiments below used a 10,000-clue baseline with a separate 30,000-word dictionary for guesses. The third version passed the [six checks](meaning-confirmation.json) chosen before the final test. BGE-M3 was the main exception to the overall improvement. The English defaults stay the same.

| ID | Decision | Evidence |
|---|---|---|
| 1a | Separate Italian clue giving from guessing | One shared score improved self-play but lost against BGE-M3. The second version passed all six checks. |
| 1b | Use associations when interpreting Italian clues | Target recall improved from 26.5% to 51.1% on authored cases. The benefit depended on vocabulary coverage. |
| [1c](meaning.md) | Check the meaning of Italian clues before giving them | On 96 unseen boards Astra and Sol went from 0.55 correct picks with E5 to 1.08 with separate scores and 1.65 after filtering spelling matches. |
| [1d](italian-plus/README.md) | Distinguish built-in and outside guessers | The original extension to 30k won 87.0% against 10k with the existing bot, but its extra words were hard for Astra and Sol. |
| [1e](italian-quality/README.md) | Check meanings on the extra 20k words | In a fresh blind comparison, exact recovery rose from 19.4% to 56.9% when both clue givers had to use those words. |
| 2a | Keep Combined + SWOW for English guesses | It led on mixed clues. Astra's lead on triples narrowed on the second sample. |
| 2b | Keep Four for English clues | Sol and Astra did well with other GPTs. That advantage did not carry over to unrelated guessers. |

The games below use simulated partners. The Italian human evidence concerns word associations outside the game. The English test replays human clues and checks new opening moves. None of these tests establishes a human win rate.

## 1a. Italian clue giving

### First round · Why the shared score failed

The [development study](italian-development.json) screened 85 configurations on 160 openings and played 47 of them on 64 boards with each of three guessers. These covered encoder mixtures, translation, conditional token likelihood, score calibration, spelling filters, pair ratings and generated word associations. On 72 additional openings, three GPTs saw only the clue, number and shuffled public words. They found 1.56 correct cards on average for the selected table, 1.40 for the faster alternative and 0.56 for E5. This helped select a candidate. It was not a confirmation test.

The [locked table](selection.json) improved self-play from 1.30 to 1.54 friendly cards per turn. On the [reserved 256 boards](italian-confirmation.json), BGE-M3 fell from 1.139 to 1.078. The difference was −0.061 [−0.095, −0.026]. Vet losses rose from 14.1% to 22.7%. The challenger won only 98 of 256 side-swapped games. That ruled out applying the same scores to both jobs.

### Second round · Predict what a teammate could mistake for a target

The [second protocol](owner-protocol.json) fixed the first guesser byte for byte. The Owner separately scores how well a clue supports a target and how strongly a dangerous card might attract a guess. It treats high danger in either the E5 or association score as a warning, charges an additional cost for the Vet and keeps all card roles inside the Owner. The [runtime formulas](../../clue-engine.md) describe the two lookups.

[Development](owner-development.json) includes 65 opening comparisons, 43 tests on partially revealed positions, 24 complete policies on 128 boards plus two transfer-only variants, and three finalists on 300 boards. These screens reuse boards. The [frozen selection](owner-selection.json) records the inputs and reasons for preferring transfer over the highest score with the same bot.

**Confirmation at 10,000 candidates.** The primary result averages the two new partners' rates on the same 320 boards. Before each guess they see the public words, clue and number. Transfer guessers must pick through that number or the first miss. In self-play the normal dynamic policy can pass. “Vet” is the percentage of games ending immediately when either side picks the Vet. Lower is better. “Multi” counts clues for two or more cards.

| Partner | Boards | Correct per turn, E5 → new | Change [95%] | Vet | Turns per game | Multi |
|---|---:|---:|---:|---:|---:|---:|
| **New partners, mean** | **320** | **0.649 → 0.909** | **+0.260 [0.238, 0.283]** | **60.5% → 42.3%** | **11.81 → 11.29** | **45.6% → 47.0%** |
| Italian SBERT | 320 | 0.591 → 0.863 | +0.272 [0.243, 0.302] | 64.4% → 48.8% | 11.86 → 11.24 | 45.8% → 47.7% |
| DistilUSE | 320 | 0.707 → 0.954 | +0.247 [0.218, 0.278] | 56.6% → 35.9% | 11.76 → 11.34 | 45.4% → 46.3% |
| BGE-M3 | 320 | 1.124 → 1.207 | +0.083 [0.061, 0.106] | 15.9% → 10.3% | 11.61 → 10.96 | 41.4% → 45.7% |
| Qwen3 Embedding 0.6B | 160 | 0.873 → 1.121 | +0.248 [0.212, 0.285] | 33.1% → 19.4% | 11.92 → 10.91 | 42.2% → 44.7% |
| LaBSE | 160 | 0.881 → 1.126 | +0.245 [0.206, 0.285] | 45.0% → 18.8% | 11.04 → 10.96 | 44.8% → 46.5% |
| Self-play | 320 | 1.310 → 1.362 | +0.052 [0.031, 0.074] | 0% → 0% | 11.87 → 11.38 | 40.2% → 43.9% |

**Tradeoffs.** The two new guessers made fewer opponent and neutral picks per turn. For BGE-M3, opponent hits went from 0.081 to 0.086 [difference −0.007 to +0.016]. Self-play neutral picks rose from 0.0008 to 0.0091 [difference +0.0052 to +0.0116]. At 3,000 candidates the two new partners improved from 0.605 to 0.834, but multi-card clues fell from 33.2% to 30.5% and turns increased from 12.22 to 12.30. The smaller bank's self-play gain was inconclusive. The [paired results](owner-confirmation.json) include all rates and counts.

**Head-to-head.** For each partner the two versions exchanged colors on 160 further boards. Out of 320 games per partner the new Owner won 188 with BGE-M3 (58.8%, interval 53.4–64.1%), 209 with Italian SBERT (65.3%, 60.3–70.0%) and 220 with DistilUSE (68.8%, 63.8–73.8%). With BGE-M3 the Vet cost each side 15 games. On the other 290 the new version won 173 by completing its cards.

**Speed.** On 64 openings the median warm 10k search went from 60.4 to 64.9 ms, with 95th percentiles of 64.9 and 69.6 ms. Both repeated all 64 choices exactly. [Node timings](owner-performance.json) exclude the model, downloads and browser startup. The table adds 2.70 MB, 1.86 MB gzipped. All inference during Italian play runs in the browser.

## 1b. Italian guessing

Each of the [128 authored clues](../../../scripts/language-study/italian-cues.tsv) has eight boards with different distractors. Recall measures the fraction of intended cards ranked within the declared number. The paired intervals resample all eight boards as one clue. The authors knew E5's behavior, so the diagnostic may favor a fix.

| Vocabulary | Clues | E5 | Associations | Gain in percentage points [95%] |
|---|---:|---:|---:|---:|
| All | 128 | 26.5% | **51.1%** | +24.6 [19.7, 29.7] |
| First 10,000 | 62 | 27.6% | 64.0% | +36.4 [29.0, 43.6] |
| Next 20,000 | 33 | 32.4% | 59.5% | +27.0 [18.4, 36.1] |
| Outside the bank | 33 | 18.4% | 18.4% | 0 [0, 0] |

**An independent check with people’s words.** The [Italian file](https://doi.org/10.17605/OSF.IO/XZCBG) from a [multilingual free-association study](https://doi.org/10.5334/jopd.140) contains 56 participants and 62 cues. Of 9,190 responses, 2,064 matched a legal deck card exactly after case and accent normalization. Ranking the entire legal deck for each cue recovered 3.65% of eligible responses in the first ten with E5 and 23.77% with associations. The gain was +20.13 points [14.75, 25.71]. Using first responses only gave 3.77% and 25.67%. The [plan](italian-human-plan.json) weights cues equally, includes bilingual participants and keeps responses outside the ranking code. The [intervals](italian-human.json) reflect cue variation conditional on these participants. The stimuli cover a narrow set of colors, emotions and nouns.

The guesser uses a 30,000-word dictionary. The first 10,000 entries combine native Italian and English translations, generated responses to individual words and independent pair ratings from a separate prompt. The extra 20,000 use native embeddings. No player responses, target roles or hidden keys enter the dictionary. For example, on a board containing both **ombrello** and **spiaggia**, the clue **pioggia** changes the leading card from the beach to the umbrella.

## 1c. Italian clue meaning

The [third round](meaning.md) tested whether a tempting link still made sense after translation and in Italian word associations. On 256 fresh boards with five simulated partners, average correct picks per turn rose from 0.845 with E5 to 1.057 with split scores and 1.074 with the filter. Games ending on the Vet fell from 41.2% to 25.9% to 23.1%. The filter also improved the two language models’ ability to identify intended cards, from 46.6% with split scores to 74.7%.

The improvement over split scores varied by partner. Italian SBERT and DistilUSE gained the most. BGE-M3 did worse even against E5 and won only 40.2% when paired with the filter against E5. The [full results](meaning.md#1c2-complete-games) include these regressions, clue counts, the 3,000-word comparison and timing.

## 1d. Italian Four, 30,000 clues and speaker associations

The [eight-way comparison](italian-plus/README.md) tested all combinations with the same 800 cards. The larger bank won 891 of 1,024 follow-up games with the existing bot, but Astra and Sol recovered only 29.3% of intended pairs against 52.7% with the 10k baseline. Four improved play with some other embedding models. The Padova data had too little coverage to establish a gameplay gain. Keep the current meaning filter for clues shown to people. The [interactive chart](italian-plus/comparison.html) separates the different guessers.

## 1e. Meaning checks on all 30,000 Italian clues

The [rerun](italian-quality/README.md) changed only the clue giver's scores for the extra 20,000 words. On 240 fresh boards, Astra and Sol found 1.57 correct cards per opening with the revision, 1.21 with the previous 30k and 1.58 with the 10k baseline. The previous 30k remains stronger with the built-in guesser. The [interactive chart](italian-quality/comparison.html) separates normal openings, extra-only clues, identical targets and complete games.

## 2. English

The [English comparison](english.md) covers 328 recorded turns, 64 openings, exact model selectors, public input constraints, invalid responses, timings and sensitivity to the guesser. [Reproduction notes](../../../scripts/language-study/README.md) identify the controls, inputs and limitations.

### Reading the evidence

All stated 95% intervals are paired percentile bootstrap intervals with 10,000 resamples. Full games resample boards, recompute rates from totals and use the same resampled boards across partners in a combined result. Duels keep the two colors together. A board interval does not measure uncertainty across different people or models. All screening results remain exploratory. Individual partner comparisons are descriptive and have no correction for multiple testing.
