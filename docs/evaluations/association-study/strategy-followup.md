# Which strategy fits each Treats partner?

**2026-12-19 · English Core study.** The most effective change was to choose a strategy for the partner. The bot that planned the fewest turns with a known teammate also made far more fatal mistakes when that teammate changed. The experiments below leave the published game and Play defaults unchanged.

| ID | Situation | Decision |
|---|---|---|
| [1](#1-practice-against-a-bge-team) | A known BGE bot guesses | Plan the groups left for later turns for maximum difficulty. Try the greedy version for a less abrupt game. |
| [2](#2-an-unfamiliar-partner) | An unfamiliar partner guesses | Test clues that several models agree on. Favor this method in a blinded player trial. |
| [2e](#2e-can-human-associations-find-better-clues) | Combined + SWOW generates clues | Keep Four as the research reference. Its judge rescues much of the loss, but its own shortlist works better. |
| [3](#3-understanding-a-persons-clue) | A person gives the clue | Add human associations and phrases. Score likely responses in both directions. |
| [3c](#3c-guess-or-pass) | Deciding whether to pick another card | Use the same overall number of attempts more selectively on human clues. |
| [3d](#3d-new-associations-and-new-clues) | How well the method travels | Adding responses from Small World of Words helped recover pairs. Matching the first word a person picked is still difficult. |
| [3e](#3e-the-12-mb-trial) | A person gives a clue on the phone | Try the 12 MB score table. It decides when to pass and works offline within the Core bank. |
| [3f](#3f-when-a-bot-gives-the-clue) | A bot gives the clue | Keep the BGE teammate. The compact guesser lost both full-game contests against direct Gemini. |
| [3g](#3g-try-your-own-clues) | Compare both guessers on your own words | Choose the cards you meant before you see any guesses. Finish after one clue or try all 12 boards. |
| [4](#4-practical-size-and-speed) | Memory, startup and timing | Compare the cost of the different tables, including the first load. |
| [5](#5-what-vocabulary-buys) | Choosing a vocabulary | Keep 30k. Planning adds over ten times the gain of expanding from 30k to 100k. |

[Interactive results](strategy-results.html) · [Initial study and failed ideas](strategies.md) · [Reproduction](strategy-reproduction.md) · [Review findings](strategy-reviews.md) · [Benchmark ledger](ledger.md)

## 1. Practice against a BGE team

### 1a. Save groups for later

The Owner knows the card roles. The guessing bot can only rank public cards. Predict which words its standard BGE settings will pick, including the point where it might pass. Exclude illegal and repeated clues. Keep each plausible group of friendly cards as a set. A dynamic program estimates how few turns it would take to clear the remaining groups without counting a card twice. Replan on every turn.

The estimate holds hazards fixed and allows different pass thresholds on a finishing turn. A clue with the best immediate count can break up tomorrow's pairs. The search reserves a minimum lead over the Vet. Its internal binary success flags are deterministic predictions. Only observed mistakes count as safety evidence.

On board 10401, both the current strategy and greedy selection give **INDONESIA 3** for Turkey, Palm and Australia. Planning chooses **GOLD 2** for Copper and Millionaire. If the partner hits exactly the intended cards and the other team changes nothing, the greedy route takes six clues and planning takes four. This is an illustration of the grouping logic. On board 10424 the planner uses **HADES 2** for Spider and Pyramid, a useful warning about optimizing for one bot.

### 1b. Whole games with a known partner

Freeze the rule after [96 development boards](partner-screen.json). Use both sides with the same Owner policy for each of the following comparisons on 512 new boards. The primary condition embeds each distinct clue again using the local BGE model in Node, while the Owner plans from its quantized index. No evaluator scores enter selection. Count a wrong-team, neutral or Vet hit at the point it occurs.

| Owner | Correct/turn ↑ | Turns/game | Multi-card | Wrong | Neutral | Vet | Fun Index |
|---|---:|---:|---:|---:|---:|---:|---:|
| Current BGE | 1.625 | 9.62 | 65.7% | 1 | 3 | 0 | 96.6 |
| Greedy, up to 4 | 2.007 | 7.69 | 86.7% | 0 | 4 | 0 | 97.3 |
| Plan, up to 4 | 2.142 | 6.99 | 92.7% | 1 | 3 | 0 | 90.9 |
| Plan, up to 6 | **2.146** | **6.96** | **92.6%** | 2 | 3 | 0 | 90.7 |

The chosen plan gained **0.521 correct cards/turn [0.501, 0.542]**, up 32.1%, and saved **2.66 turns [2.54, 2.77]**, down 27.6%. Early passes fell from 4.90% to 0.88% of pre-count decisions. At the same four-card limit, planning beat greedy selection by 0.135 cards/turn [0.120, 0.151]. Most of the advantage came from recognizing useful groups and the rest from saving groups for later. The extra room above four rarely mattered. Only 14 of 3,566 clues were for five, none for six.

The repository's [Fun Index](../../../scripts/play-fun-score.mjs) rewards games lasting 8 to 12 turns, so an effective but fast team can score lower. It has no player ratings. Both the unmodified BGE and selected plan had zero Vet hits on 512 boards each. The Wilson 95% upper limit is still 0.74% per game. Neither needed a fallback or stalled. These observations cannot establish zero risk.

In direct competition, the planner won **958/1,024 (93.55%, 95% interval 92.09% to 95.02%)**. It won both colors on 446 boards and split the other 66. All games ended by completing the cards. With native cached clues the separate rate comparison was 1.650 to 2.176. With standard seeded noise it was 1.652 to 2.130. That last run used cached clues. These are separate stress cases.

### 1c. Where planning fails

With a scale-matched Cohere guesser, the same planner dropped from 0.926 to 0.914 correct/turn relative to current BGE. Wrong-team hits rose from 455 to 731, neutral hits from 749 to 886, and Vet endings from **98 to 156** per 512 games. The Vet rate difference was +11.33 percentage points [6.64, 16.02]. Keep this specialist away from unknown partners and people.

[Selection protocol](partner-protocol.json) · [Games, uncertainty and duels](partner-games.json) · [Full benchmark](partner-report.html)

## 2. An unfamiliar partner

### 2a. Change the guesser, scale and stopping rule

The [four-model search](strategies.md#3a-search-for-clues-another-guesser-can-interpret) considers BGE, Gemini, MiniLM-L12 and Gemma predictions, scores correct guesses before mistakes and vetoes high Vet risk in any one model. It keeps the original BGE guesser out of the role of judge for this question. MPNet and Voyage influenced early development. Cohere was outside search and selection. Its opening diagnostic was seen before the new simulations. The models may share training material.

Each cell compares current BGE with the four-model Owner on the same 512 boards. Matched scores align the guesser's cosine scale to BGE using a fixed sample. Compulsory guesses remove passing and stop on error, completion or reaching the declared count. **All nine comparisons improved the rate and passed the simulator's safety checks.**

| Guesser | Policy | Correct/turn ↑ | Vet games ↓ | Turns/game |
|---|---|---:|---:|---:|
| MPNet | Native | 0.849 → 1.006 | 88 → 5 | 14.75 → 14.81 |
| MPNet | Matched | 0.897 → 1.056 | 93 → 9 | 13.83 → 14.11 |
| MPNet | Compulsory | 1.183 → 1.364 | 150 → 31 | 9.33 → 10.36 |
| Voyage | Native | 0.917 → 1.127 | 63 → 5 | 14.37 → 13.61 |
| Voyage | Matched | 0.932 → 1.152 | 68 → 5 | 14.11 → 13.31 |
| Voyage | Compulsory | 1.237 → 1.452 | 112 → 10 | 9.61 → 10.39 |
| Cohere | Native | 0.780 → 0.987 | 55 → 3 | 16.33 → 15.22 |
| **Cohere** | **Matched** | **0.911 → 1.151** | **86 → 6** | **13.43 → 13.14** |
| Cohere | Compulsory | 1.192 → 1.408 | 133 → 16 | 9.43 → 10.45 |

The primary Cohere comparison gained **0.240 cards/turn [0.224, 0.256]**. Wrong-team hits fell from 513 to 72, neutral hits from 782 to 170, and multi-card clues from **67.4% to 46.8%**. The turn difference of −0.29 [−0.64, +0.06] is inconclusive. Compulsory games can last longer because fewer end on the Vet.

### 2b. Competition and independent associations

The four-model Owner won **822/1,024 games** with matched Cohere (80.27% [77.93%, 82.52%]). It won 745 by finishing, 77 when the other team hit the Vet. It lost 197 by finishing order and five to the Vet. With native Cohere it won 843/1,024 (82.32%). Using it against the current policy with BGE guessing on both teams produced only 115/1,024 wins. The choice of partner changes the decision.

For another check we trained a guesser using only word links and Qwen associations, excluding every generated clue family and exact visible board from its fit. It used 3,222 recorded first guesses. On a separate 1,414-turn set it matched 63.79% of available first guesses, against BGE's 51.79% and Gemini's 65.86%. Then it ranked every card on the same 512 new opening positions for all four policies. The key was used after sorting to stop on the first error.

| Owner | Declared number | Correct before stopping | Vet hits |
|---|---:|---:|---:|
| Current BGE | 2.25 | 1.406 | 14 |
| BGE greedy | 2.59 | 1.445 | 25 |
| BGE planner | 2.47 | 1.324 | 23 |
| Four predicted guessers | 2.31 | **1.846** | **8** |

The four-model gain was +0.439 [0.357, 0.521] correct cards on the opening. The Vet difference is inconclusive. The proxy uses different signals from the four search tables. These are predictions on generated openings, with no passing, prior clues or human responses. The same boards appear in section 5.

### 2c. Which tradeoffs survived?

* **Count alone.** Removing BGE's preference for multi-card clues gave a similar roughly 47% multi-card rate. Four still gained 0.103, 0.175 and 0.134 cards/turn with native MPNet, Voyage and Cohere respectively.
* **Earlier legality checks.** Filtering before truncation matched 510 of 512 full opening decisions. It changed the rate by less than 0.0002 in either direction. Prefer early filtering for correctness.
* **Compression.** The byte table matched 498/512 opening clues, counts and ordered targets. Rate differences were +0.0004, +0.0012 and +0.0024, all with intervals spanning zero. All three passed the safety checks.
* **All-local search.** Dropping Gemini cost 0.012, 0.018 and 0.020 cards/turn, respectively.
* **Taking more risks when behind.** A score-aware bonus restored multi-card clues to 64% to 66% but failed the neutral-hit criterion for every partner. MPNet neutral hits rose from 159 to 298, Voyage from 99 to 171, and Cohere from 78 to 164 per 512 games. Leave it out.

[Scale and passing protocol](sensitivity-protocol.json) · [All controls](sensitivity-games.json) · [Cohere duels](cohere-duels.json) · [Association proxy](association-openings.json) · [Pace screen](pace-screen.json) · [Pace confirmation](pace-confirmation.json) · [Full benchmark](transfer-report.html)

### 2d. Does a better guesser make a better clue giver?

**Keep the four-model search for the human trial.** On 512 new openings, neither a future grouping estimate nor a fifth opinion from the association guesser in [3e](#3e-the-12-mb-trial) helped. All three alternatives reduced the mean number of correct cards in each of the three evaluation models. None met the [frozen requirement](portable-protocol.json) for a full game experiment.

| Clue selection | Changed choices out of 512 | Correct/turn ↑ | Change and 95% interval | Wrong | Neutral | Vet |
|---|---:|---:|---:|---:|---:|---:|
| Four models | 0 | **2.073** | reference | 130 | 147 | 3 |
| Preserve future groups | 121 | 1.954 | −0.118 [−0.151, −0.089] | 103 | 113 | 4 |
| Add the association guesser | 149 | 2.040 | −0.033 [−0.063, −0.004] | 118 | 142 | 5 |
| Both changes | 194 | 1.936 | −0.137 [−0.175, −0.102] | 95 | 117 | 5 |

These are forced opening turns. Error counts sum over 1,536 decisions per method. Average the three results on each board before resampling. MPNet, Voyage and Cohere do not enter the search, but all informed earlier experiments. This screen can reject a proposed opening tradeoff. It cannot measure later benefits from saving a pair. The small number of Vet hits cannot establish a change in fatal risk.

[Opening comparisons and every criterion](portable-openings.json)

### 2e. Can human associations find better clues?

**Keep Four for the unfamiliar-partner trial.** Having Combined + SWOW search for clues and Four judge them beat using Combined + SWOW alone. Both lost to Four. These are research policies. The Human-like setting in Play uses a different scoring rule.

The [frozen screen](clue-protocol.json) separated finding a clue from deciding whether to give it. Each search considered the same 30,000 English clues. It excluded illegal and repeated clues before retaining 64 candidates for each number from one through four. A candidate includes its intended cards. For the same board state and history, both new policies saw the same proposals before any safety veto. Later turns could diverge. The judge estimates how many friendly cards a Pet will pick before a miss. Any of its models can veto a clue that looks too close to the Vet.

**2e.1. Complete games** · Cohere was the primary guesser. Each row covers the same 256 fresh boards with one strategy playing both teams. Wrong, neutral and Vet are counts. A pass before the declared number counts once per turn. [Change the guesser or metric in the interactive chart](strategy-results.html#clues).

| Proposes → judges | Correct/turn ↑ | Paired change vs Four, 95% interval | Turns/game | Multi-card | Early pass | Wrong | Neutral | Vet |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Four → Four | **1.156** | reference | 13.11 | 47.1% | 28.5% | 50 | 72 | 1 |
| Combined + SWOW → Four | 1.131 | −0.026 [−0.036, −0.015] | 13.43 | 38.4% | 22.2% | 47 | 70 | 3 |
| Combined + SWOW alone | 1.054 | −0.102 [−0.125, −0.080] | 12.35 | 88.4% | 60.1% | 193 | 301 | 36 |
| Both lists → Four | 1.156 | −0.0003 [−0.0026, +0.0022] | 13.11 | 47.2% | 28.5% | 50 | 73 | 1 |

With the same Combined + SWOW proposals, switching to Four's judge gained **0.077 correct/turn [0.055, 0.099]**. It also reduced neutral picks from 301 to 70. The hybrid improved on Four's early passes and ordinary mistakes but gave fewer multi-card clues. One versus three Vet endings is too little evidence to distinguish their fatal risk.

**2e.2. Other guessers** · Correct cards per turn. The partners' pass thresholds use the original fixed scale matching. Direct BGE is a separate diagnostic because it is one of Four's own models. None of the three other partners enters the search, although all informed earlier work.

| Search | Cohere | MPNet | Voyage | Direct BGE |
|---|---:|---:|---:|---:|
| Four | 1.156 | 1.060 | 1.158 | 1.225 |
| Hybrid | 1.131 | 1.057 | 1.140 | 1.192 |
| Standalone | 1.054 | 0.892 | 1.097 | 0.958 |
| Union | 1.156 | 1.059 | 1.157 | 1.225 |
| Four with twice the shortlist | 1.156 | 1.060 | 1.155 | 1.225 |
| Four proposes, Combined + SWOW judges | 1.127 | 0.949 | 1.151 | 1.079 |
| Combined alone without SWOW | 1.040 | 0.880 | 1.097 | 0.932 |
| Combined without SWOW proposes, Four judges | 1.130 | 1.056 | 1.139 | 1.187 |

Hybrid trailed Four by 0.018 correct cards per turn with Voyage [0.008, 0.028]. MPNet’s gap of 0.003 [−0.007, +0.012] was too small to call.

Pooling the three external partners gives **1.123, 1.108 and 1.010** correct/turn for Four, hybrid and standalone. With normal passing, hybrid beat standalone by 0.099 [0.085, 0.112]. Their Vet counts were **4, 6 and 94** per 768 games. The standalone games that ended on the Vet averaged 8.70 turns. Its games ending by clearing cards averaged 13.86 turns versus Four's 13.62. This descriptive split explains why counting all short games as a success is misleading.

Adding SWOW to Combined changed the pooled rate by +0.008 [−0.003, +0.019] alone and +0.001 [−0.003, +0.004] with the Four judge. Neither isolates a reliable benefit from SWOW. The comparison isolates replacing the judge as a whole. It cannot separate how much of the loss came from training on intended cards, rounding, score calibration or having only one model to veto risky clues. The learned pass thresholds from the human-clue guesser never entered the Owner search.

**2e.3. What the search found** · On 512 other boards, require each external partner to guess to the declared number or its first miss. This isolates opening decisions from pass thresholds.

| Search | Changed clue or count | Clue absent from Four's list | Correct per opening | Full successes / 1,536 | Vet |
|---|---:|---:|---:|---:|---:|
| Four | reference | 0 | 2.046 | 1,226 | 8 |
| Hybrid | 140 | 2 | 2.004 | 1,272 | 7 |
| Standalone | 498 | 173 | 2.095 | 641 | 36 |
| Union | 0 | 0 | 2.046 | 1,226 | 8 |

The two lists shared only 75.6 of 256 clue-number pairs on average. Yet the Four judge rarely selected a new clue. The two hybrid exceptions, WOUND 2 and GRAPHIC 2, yielded three fewer friendly picks in total across six partner decisions. The union changed one intended group without changing the public clue or number. Against a wider Four-only list, its pooled full-game difference was +0.0002 [−0.0010, +0.0015].

Standalone called three or four on 434 of 512 openings, versus 131 for Four. With compulsory guesses, standalone gained 0.091 correct picks per opening [0.027, 0.156] against hybrid. It also hit the Vet 36 times versus 7 and finished only half as many declarations. Its opening gain over Four was uncertain at +0.049 [−0.015, +0.112]. Its selected clues carried a mean modeled Vet risk of 0.66%, but 2.34% of forced openings actually hit the Vet. The model's estimate is a search heuristic, not a probability calibrated to these other guessers.

- **Board 16102** · INTERNET 2 got two friendly picks with all three partners. BROADCAST 3 got three with all three. Friendly picks can include cards outside the intended set.
- **Board 16113** · BRASS 3 got all three picks with every partner. On METAL 4, Cohere picked neutral MAIL first, MPNet picked the Vet SUB third and Voyage found four friendly cards.

**2e.4. Cost and limits** · Warm median opening search took 10.52 ms for Four, 10.23 ms for hybrid, 6.25 ms for standalone and 19.99 ms for the union. Timing uses 64 rotated, single-process boards. These are in-memory Node timings. Four's four float32 tables use 192 MB, with an additional 192 MB of cached mean and disagreement values in this harness. The hybrid judges a supplied shortlist and can skip those summaries. The standalone scoring table needs 12 MB plus the index. The test process also loaded other arms and guessers.

All 8,192 games completed. Each arm saw the same boards, no added noise and no bonus guesses. Intervals use 10,000 paired board draws, preserving partners together in pooled results. They describe variation over boards only, with no multiple-comparison adjustment. No method passed the [advance rule](clue-protocol.json). Confirmation and duel boards stayed unused. No new people played, no paid inference ran and Play stayed unchanged.

[Full tables and gates](clue-screen.json) · [Hybrid](clue-hybrid-report.html) · [Standalone](clue-standalone-report.html) · [Union](clue-union-report.html) · [Reproduce the screen](reproduce.md#4-replay-the-clue-search-screen)

## 3. Understanding a person's clue

### 3a. Test new associations without changing the board

Use the [corrected public-board evaluation](strategies.md#1a-correct-the-question-first). The old target-recall fixture left out untargeted friendly cards on 7,676 of 7,703 turns. All results here sort every remaining card. With no separate declared count in the export, N is the number of intended targets. Recall averages the fraction recovered among the first N predictions, giving each turn the same weight.

| Guesser | Recall ↑ | Multi-target ↑ | First guess match ↑ | Black in top N ↓ |
|---|---:|---:|---:|---:|
| Plain Gemma | 68.22% | 59.69% | 63.55% | 5.62% |
| Plain Gemini | 70.25% | 62.26% | 64.87% | 5.48% |
| Gemini + word links | 72.69% | 64.19% | 67.19% | 5.04% |
| Gemini + word links + rank 16 | 73.74% | 65.06% | 67.90% | 4.73% |
| Local Gemma, links, Qwen and rank 16 | **73.95%** | 65.70% | 68.38% | 4.73% |
| Both embeddings, links, Qwen and rank 16 | **74.71%** | 65.99% | 69.29% | 4.70% |
| Same without completion overlap | 74.83% | 66.22% | 69.26% | 4.60% |

The final local language step asks Qwen3 8B for likely responses to a cue and likely target nouns in a word game. It uses the probability of the first token in both directions, plus a prior. A shared first token can conflate words. The overlap version also compares each word's 256 most likely single-token associations. Calculating these scores once for 30,000 clues avoids running Qwen on a phone.

The portable combination gained **0.97 points [0.35, 1.60]** over Gemini with links and rank 16. It gained **4.46 [3.51, 5.48]** against plain Gemini. Agreement with the first recorded pick rose 4.42 points [3.45, 5.43]. The chance of putting a black card in the ranked prefix dropped 0.78 points [0.37, 1.23]. The 0.12-point difference favoring the simpler version without overlap is inconclusive. The earlier full-word method also tied within uncertainty.

The all-local version gained **5.73 points [4.69, 6.86]** over Gemma and 3.70 [2.68, 4.77] over plain Gemini. On Connector, the gain over Gemma was 3.73 points [1.64, 5.73] on 2,250 turns. On Strategy, +1.42 [−0.51, 3.58] on 400 turns was inconclusive. For the combined version versus Gemini, neither external source established a gain. The off-deck Connector test used full feature scoring. No complete Connector board fits the Core-only binary.

We also asked Qwen to grade each clue-card pair independently on a scale from 0 to 5. On 14,753 distinct pairs over 1,381 development turns, standalone recovery was 49.90%. Adding its grade to the combined method gave +0.39 points [−0.57, 1.37], below the 0.50-point screening threshold. The larger run was dropped.

### 3b. What happens when a clue is missing?

7,097 public turns had a cached clue. On those, the combined ranking recovered 74.88%. The following alternatives cover all 7,703 turns in the crossed evaluation. They simulate missing-clue behavior separately from the actual binary test.

| Ranking on a hit | Fallback | Recall on 606 misses | Overall recall |
|---|---|---:|---:|
| Combined | Direct Gemini | 68.89% | 74.41% |
| Combined | Direct BGE | 43.45% | 72.41% |
| All-local | Direct Gemma | 62.07% | 73.41% |
| All-local | Direct BGE | 43.45% | 71.94% |

A **155,200-byte** extra table maps BGE clues to Core card scores. It learns a linear correction from the 30k bank's Gemma and Gemini similarities without game labels. On the 606 misses this raised BGE to **47.21%** (+3.75 points [0.80, 6.72]). Looking up the eight nearest BGE clues and averaging teacher scores reached 48.50% but also needs the teacher scores. Both still require an embedding for the new clue. The projection is a prototype. The offline demo explicitly rejects uncached clues.

[Crossed fits, controls and fallback](mobile-signals.json) · [Missing clues](unknown-clues.json) · [Ordinal grade screen](grade-screen.json) · [Full benchmark](mobile-report.html)

### 3c. Guess or pass

The earlier confidence transfer missed its neutral-hit target. This separate experiment stores **one score byte per card**, so the bot can compare the strongest words with every other visible word. When the clue covers two cards, it considers plausible pairs. A second pick needs more evidence than the first. On training boards, set the two cutoffs to match the original guesser's overall number of first and later attempts. No card color enters that decision.

On the 7,703 public-board replays the new rule found **4.7% more friendly cards** at nearly the same planned activity. The matched rule used 25 outer fits and 100 additional fits for calibration. All 606 uncached turns used the original Gemini decisions. Every method stopped on the first neutral or black hit. These are isolated turns from a cooperative game, without bonus guesses, opponent roles or score pressure.

| Policy | Planned guesses | Friendly/turn ↑ | Intended/turn ↑ | Neutral hits ↓ | Black hits ↓ | Pass immediately |
|---|---:|---:|---:|---:|---:|---:|
| Current Gemini | 1.023 | 0.817 | 0.756 | 16.37% | 3.70% | 1.51% |
| New ranking, same count on each turn | 1.023 | 0.849 | 0.797 | 13.77% | 3.08% | 1.51% |
| New ranking, matched activity | 1.024 | **0.855** | **0.804** | **13.58%** | **2.95%** | **1.43%** |
| Always try the full count on hits | 1.217 | 0.930 | 0.864 | 19.81% | 4.23% | 0.43% |

Most of the gain came from ranking. Reallocating guesses added another 0.006 friendly cards/turn [0.001, 0.011]. Relative to the original, the matched policy gained 0.038 [0.028, 0.049], cut neutral hits by 2.79 points [2.01, 3.61] and cut black hits by 0.75 points [0.39, 1.15]. On the 1,491 multi-target turns, friendly cards rose from 0.944 to 1.001. These intervals resample clue families. Resampling boards gave the same direction. Trying every guess raised both hazards.

**The actual one-fit binary did not clear the full criterion.** On the separate 1,414-turn split the single file gained 0.016 friendly cards/turn [−0.001, 0.036] by clue family. The 95% board interval was [0.001, 0.032]. Both hazard rates fell in the point estimates. That split has overlapping openings, 1,229 cache hits and 185 direct Gemini fallbacks. The two evaluations reuse data.

The 30k × 400 table is **12,000,000 bytes** plus the dictionary. Across 7,097 cached turns, score rounding shifted target recall by +0.065 points [−0.040, 0.169] compared with full precision. Node and Python matched every top-N order and attempt count with the single file. Reversing the words left each decision unchanged. Median in-memory lookup and decision time was 4.0 µs in Node. The private 16.35 MB HTML includes the encoded table and runs offline. It explains when to stop and rejects uncached clues. The model's confidence is a decision score, separate from a measured probability of winning.

[Frozen rule](decision-protocol.json) · [Activity and safety](decisions.json) · [JavaScript parity](decision-node.json) · [Benchmark record](stopping-report.md)

### 3d. New associations and new clues

The [next test](transfer-clues-protocol.json) added three signals from [Small World of Words](https://smallworldofwords.org/en/project/research) (SWOW). They measure how often one word prompted the other in either direction and how strongly both words prompted the same less common responses. The comparison used the R123 matrix from the [Connector research files](https://github.com/hawkrobe/lexical-search-and-pragmatics/tree/8d824794d623adf4dd19cbff13d987d539b19c5e/data). We retained the other features, regularization and 16-dimensional correction.

On Cultural Codes, the all-local method with SWOW gained **6.16 points** [5.05, 7.33] over Gemma. The combined method gained **4.89 points** [3.88, 5.99] over Gemini. Of that combined gain, the new graph contributed **0.43 points** [0.07, 0.79]. Multi-target recall reached 66.48%, first-guess agreement 69.42%, and black-card exposure 4.69%. The intervals group by clue family. These are crossed estimates on reused data. All provider embeddings were already cached.

| Human clue source | Clues | Gemma | Local mix | Local + SWOW | Gemini | Combined mix | Combined + SWOW |
|---|---:|---:|---:|---:|---:|---:|---:|
| Cultural Codes | 7,703 | 68.22% | 73.95% | 74.38% | 70.25% | 74.71% | **75.14%** |
| Connector 1 | 2,250 | 62.60% | 66.33% | **67.64%** | 64.76% | 66.27% | 67.60% |
| Strategy | 400 | 73.08% | 74.50% | 75.83% | 74.42% | 75.83% | **77.17%** |
| Connector 2, every clue | 240 | 57.71% | 61.67% | **63.33%** | n/a | n/a | n/a |
| Connector 2, shared coverage | 239 | 57.74% | 61.72% | 63.39% | 60.25% | 62.13% | **63.60%** |
| Connector 4, every clue | 1,444 | 63.64% | 65.62% | **67.62%** | n/a | n/a | n/a |
| Connector 4, shared coverage | 1,400 | 64.14% | 66.04% | 68.11% | 65.29% | 66.46% | **68.18%** |

Each cell is mean target recall. All methods on one row saw identical boards. Local means Gemma, the existing associative features, Qwen and the learned correction. Combined also uses Gemini. Only Cultural Codes contributes training labels. The remaining rows used a single 4,450-turn fit. The external test includes all 20 cards, uses two targets and needs no role information. It tests full scoring outside the 400-card Core table.

**The primary transfer test was inconclusive.** On Connector 4, before adding SWOW, local minus Gemma was +1.97 points by clue family [−0.83, 4.52] and by board [0.03, 4.30]. The frozen criterion required both lower limits above zero. The separate graph test added **2.01 points** over local alone [0.60, 3.58] by family and [0.98, 3.04] by board. Exact pairs rose from 37.26% with Gemma to 37.47% with local and 40.65% with the extra graph. On the 1,400 shared clues, combined plus SWOW gained 2.89 points [0.74, 5.15] over Gemini.

**Only six boards per experiment were absent from the earlier fixtures.** On those 919 Connector 4 clues, Gemma, local and local plus SWOW recovered 65.61%, 66.16% and 68.28%. The last difference versus Gemma just touched zero by family. The extra graph over local alone gained 2.12 points [0.05, 4.48]. On 72 Connector 2 clues with different boards, the same methods reached 59.03%, 60.42% and 61.81%. That difference was inconclusive. The two additional experiments share nine boards overall, including five of the six new boards. Only 30 target pairs appear in experiment 4. Association norms informed the experiment design, which may favor a norm-based method. No claim rests on treating all clues or all responses as independent.

**Predicting people's choices is a different task.** We matched 232 of 240 experiment 2 clues by exact normalized clue and pair. The 32 eligible listeners gave 7,424 complete two-word responses. Their own target recall was 48.53%, with 20.43% exact pairs. Matching an individual's first guess was 46.47% for Gemma, 46.98% for local plus SWOW, 47.91% for Gemini and 47.44% for combined plus SWOW. Neither first-choice difference was conclusive. The local method with SWOW raised overlap with both guesses from 50.59% to 52.73% [gain 0.77, 3.53 points by family]. A stricter reading of the accuracy filter retained 31 listeners and left the first-choice conclusion unchanged. Intervals describe variation across prompts and boards, without modeling participant effects. Nobody in these records guessed from our generated clues.

[Crossed results](extra-associations.json) · [Additional experiments, exact pairs and all intervals](transfer-clues.json) · [Frozen test](transfer-clues-protocol.json) · [Benchmark record](external-report.md)

### 3e. The 12 MB trial

**This is the version to try offline.** The extra associations in [3d](#3d-new-associations-and-new-clues) fit the same 12,000,000-byte format as the first pass experiment. Refit both thresholds inside the training folds using the same planned-activity rule. Every cache miss kept the original Gemini ranking and attempt count in the replay. The actual standalone exercise accepts only known clues and Core cards.

| Comparison | Target recall before stopping | Friendly/turn ↑ | Neutral ↓ | Black ↓ | Attempts planned |
|---|---:|---:|---:|---:|---:|
| Current Gemini, 7,703 turns | 70.25% | 0.817 | 16.37% | 3.70% | 1.023 |
| Crossed predictions, 7,703 turns | **74.82%** | **0.858** | **13.22%** | **2.91%** | 1.024 |
| Current Gemini, 1,414 turns | 70.55% | 0.818 | 15.42% | 3.68% | 1.015 |
| One file with fallback, 1,414 turns | **74.59%** | **0.844** | **13.93%** | **2.26%** | 1.006 |

The crossed estimate gained **5.1%** friendly cards/turn, +0.0415 [0.0309, 0.0528] by family and [0.0342, 0.0489] by opening. Keeping the original planned counts on every turn reached 0.851. Moving guesses between turns gained another 0.0073 [0.0023, 0.0125]. Immediate passes stayed at 1.51%. On multi-card turns the gain was 0.944 to 1.005. Forcing all declared guesses on hits reached 0.933 but raised neutral hits to 19.51% and black hits to 4.26%.

The one-file test gained **3.1%**, +0.0255 [0.0059, 0.0481] by family and [0.0097, 0.0412] by opening. The neutral hit difference was inconclusive [−3.14, +0.20 points]. Both evaluations cleared the frozen criteria, which checked the direction of hazard rates. Relative to the earlier byte table, SWOW added 0.0035 [0.0003, 0.0069] friendly cards/turn on crossed fits and 0.0092 [0.0007, 0.0198] in the one-file test. These are sensitivity analyses on reused data. The smaller split still shares openings with training.

The 7,097 cached predictions gave 75.33% recall, +0.02 points [−0.12, +0.16] over full-precision scores on those turns. That rounding is a different test from quantizing the 768-dimensional vectors themselves. The other 606 turns needed Gemini. Node matched Python on all in-bank prefixes and stopping decisions for the single file in both board orders. In-memory lookup took about 4 µs at the median in Node. The 16.35 MB HTML includes the dictionary, base64 encoding and interface. Offline Chromium and WebKit checks cover viewport widths from 320 to 1,280 pixels. No physical phone performance was measured.

[Decision results](portable-decisions.json) · [Reader checks](portable-node.json) · [Benchmark record](portable-report.md) · [Build the exercise](strategy-reproduction.md#3h-try-the-12-mb-table)

### 3f. When a bot gives the clue

**Keep the human-clue method separate.** A synthetic clue giver searches for words that work with particular models. A person may choose a phrase or cultural connection that the models rarely suggest. Success on one source did not predict success on the other.

The [frozen test](guesser-games-protocol.json) forced the two human-clue readers to play complete competitive games. Both teams used the same clue-giving method and guesser in each of 512 paired games per row. The BGE clue giver was the primary test. The four-model clue giver already uses the two Google models. Its result is supporting evidence only. Direct BGE is a cached server control. It differs from the fresh local BGE in [1](#1-practice-against-a-bge-team).

| Clue giver | Guesser | Correct/turn ↑ | Turns/game | Multi-card | Early pass | Wrong | Neutral | Vet |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| BGE | BGE | **1.620** | 9.62 | 65.3% | 8.7% | 0 | 0 | 0 |
| BGE | Gemini | 0.911 | 14.76 | 65.0% | 50.1% | 279 | 503 | 53 |
| BGE | 12 MB | 0.900 | 14.79 | 65.7% | 51.4% | 348 | 603 | 57 |
| Four-model | BGE | **1.229** | 12.64 | 44.5% | 24.2% | 1 | 9 | 0 |
| Four-model | Gemini | 1.121 | 13.91 | 43.6% | 32.8% | 0 | 2 | 0 |
| Four-model | 12 MB | 1.049 | 14.95 | 43.2% | 38.7% | 4 | 10 | 0 |

Early passes here count turns that ended in a pass before the declared number. The direct readers used the public score to adjust their thresholds. The compact file used fixed thresholds trained on cooperative turns. This compares the complete policies. The simulator forced progress after two consecutive passes 12 times for Gemini on BGE clues and zero times in the other five rows. All games finished without fallback clues.

* With **BGE clues**, the file lost 0.011 correct cards/turn [−0.022, −0.001] against Gemini. Neutral hits rose by 0.195 per game [0.082, 0.307], exceeding the allowed 0.15 at the point estimate. The wrong-team result was inconclusive against that margin. Vet endings rose by four, with an uncertain difference of +0.78 percentage points [−2.34, +4.10].
* With **four-model clues**, it lost 0.072 correct cards/turn [−0.079, −0.065] and added 1.04 turns/game [0.92, 1.16]. Both arms had zero Vet endings. The lower pace persisted even when the mistakes were rare.

On 512 different boards, both sides kept the same clue giver and swapped guessers for a return game. The compact method won **484/1,024 (47.27%, 95% interval 44.92% to 49.61%)** on BGE clues. It won 442 games by clearing the board and 42 from opponent Vet hits, and lost 488 and 52 respectively. On four-model clues it won **330/1,024 (32.23%, 29.98% to 34.47%)**. All of these games ended by completing the cards. Neither comparison cleared the win criterion. These tests give no estimate of a win rate with people.

The [interactive comparison](strategy-results.html#decisions) lets you pick a card on four constructed boards. For ROYAL 2, Gemini plans KING and QUEEN. The file chooses CROWN, then passes with PRINCESS next. These [examples](decision-examples.json) have no answer keys.

[Full game counts, intervals and checks](guesser-games.json) · [Benchmark record](games-report.md) · [Reproduction](strategy-reproduction.md#3i-stress-test-guessers-in-competitive-games)

### 3g. Try your own clues

Open `.cache/strategy-study/clue-trial/compare.html` in a browser. Select any of your nine cards, enter a word, then choose **Next board**. **Finish and score** reveals both bots' picks for all saved clues. It also works after a single clue. Both methods see the same visible cards, clue and count. The person writing the clue can see the key.

The file compares direct Gemini with the 12 MB strategy using the same score and pass rules as [3f](#3f-when-a-bot-gives-the-clue). It covers 12 fixed, previously unused English Core openings. The results list intended cards found before the turn ended, all friendly hits, mistakes and passes. The separate target-recall row ignores stopping. The file indicates when a word is missing. Keeping the original missing word records a coverage failure for both bots. Skipped boards and missing words never enter the performance denominators.

This is a private exercise. The optional JSON download includes your clues and target words. Nothing uploads them. The file contains precomputed answers for those boards, so keep it private. See the [build and scoring instructions](strategy-reproduction.md#4a-write-clues-for-both-bots) for verification. A personal session can uncover examples and failures. Repeated attempts on the same boards do not provide independent validation.

## 4. Practical size and speed

### 4a. Guesser lookup

On [512 identical 25-card inputs](guesser-speed.json), the median time for a first pick or pass was **117.5 µs for cached Gemini and 4.8 µs for the compact file**. The 95th percentiles were 152.6 and 7.1 µs. Each method made 4,096 timed calls in Node after a warmup. These arbitrary queries test speed only. The difference saves about 0.11 ms per opening decision. Neither timing includes file loading, network or rendering.

Store the sorted indices of the 400 English Core cards in 9 bits each. One 450-byte row answers a cached clue. A complete table takes **13,500,000 bytes** plus a 317,936-byte shared dictionary. The local comparison page contains two base64-encoded tables for side-by-side testing, so it is 36.39 MB. The decoder reproduced all 7,474 covered ordered prefixes in each of three methods, including reversed board order. The warmed Node median was 3.5 µs for the combined row lookup. This excludes transfer, startup, validation of the full file and rendering.

The actual table uses the original 4,450-turn fit. On 1,414 family-held turns it covered 1,229 clues. With direct Gemini on the remaining 185, recall rose from 70.55% to **73.77%**. With BGE fallback it reached **70.00%** against plain BGE at 54.52%. The 1.08 MB top-32 version with BGE filling the tail reached 69.62%. Prefix truncation can lose more on different decks or small boards. The binary ranks words only. It cannot decide when a guesser should pass.

### 4b. Clue selection

For the original four-model search, 128 matched openings with eight warmups gave these Node measurements. Setup runs once and excludes common BGE asset and board hydration. All four policies use 30,000 clues. The fixed BGE control matched 128 opening choices, 16 partial-board full analyses and the 100 turns of eight replayed games.

| Selector | One-time setup | Median opening | p95 |
|---|---:|---:|---:|
| Current BGE with live scores | n/a | 175.27 ms | 229.48 ms |
| BGE with 48 MB fixed scores | 10.41 s | 32.31 ms | 37.31 ms |
| Four models, 192 MB | 345 ms | 16.14 ms | 17.47 ms |
| Four models, 48.02 MB | 2.58 ms | 20.51 ms | 23.85 ms |

The 10.41 s includes building a local BGE table. The other tables were already built. The byte method loads the needed rows as part of each turn and retains surviving rows. All storage figures are uncompressed. The tables, fitted parameters and source rows stay local. Model and dataset rights require review before distributing any derivatives.

For the [known-partner timing test](practice-speed.json), the offline planner prepared the 25 rows in blocks of eight cards and reused them on smaller boards. Fresh-board figures include the 25 rows. Fixed-table figures isolate selection with both score tables ready. Both paths reproduced the three selectors' clue, number and ordered intended words from all 128 openings, with eight warmups. These are Node measurements on an Apple M5 Pro, with the embeddings ready. They exclude downloading, rendering and showing the later hypothetical turns.

| 30k BGE selection | Current, median | Planner, median | Current, p95 | Planner, p95 |
|---|---:|---:|---:|---:|
| Fresh board | 173.60 ms | **138.13 ms** | 190.73 ms | 139.69 ms |
| Fixed table | 31.54 ms | **1.94 ms** | 36.93 ms | 2.13 ms |

The private practice comparison is 16.73 MB including the index, board embeddings and code. Neither private comparison requires an inference server. Each ran offline in Chromium and WebKit at five viewport sizes. The timings above do not measure a phone.

[Mobile binary checks](mobile-pack.json) · [Node reader](mobile-node.json) · [Timing controls](fixed-speed.json) · [Owner tables](owner-pack.json) · [Practice run](partner-report.md) · [Transfer run](transfer-report.md) · [Mobile run](mobile-report.md)

## 5. What vocabulary buys

**Keep the 30k bank.** On the same boards, changing the decision rule at 30k added **0.509** correct cards per turn [0.488, 0.530]. Going from 30k to 100k with the planner added **0.048** [0.036, 0.059], or 2.23%. The extra 70k adds 36.97 MB of uncompressed JSON shards to the existing 15.82 MB. The current strategy on 100k still trails the planner on 3k.

The [frozen comparison](vocabulary-protocol.json) used 512 additional boards for each of 15 combinations, a total of 7,680 games. BGE embedded each distinct clue afresh for guessing. All arms used the same boards and retained 30k centering. The 20k point is a diagnostic prefix. The 100k point is the existing experimental tier. Section 1 uses separate confirmation boards, so the two 30k estimates differ slightly.

| Clues | Current, correct/turn | Greedy, correct/turn | Planner, correct/turn | Planner turns/game | Planner multi-card | Planner Vet hits |
|---:|---:|---:|---:|---:|---:|---:|
| 3k | 1.331 | 1.596 | 1.729 | 8.70 | 64.9% | 0 |
| 10k | 1.533 | 1.888 | 2.025 | 7.42 | 86.5% | 1 |
| 20k | 1.619 | 1.987 | 2.125 | 7.05 | 92.1% | 0 |
| **30k** | **1.634** | **2.011** | **2.143** | **7.00** | **93.1%** | **0** |
| 100k | 1.659 | 2.049 | 2.191 | 6.85 | 95.5% | 0 |

With 30k, neutral hits rose from 2 to 9, an extra 0.014 per game [0.002, 0.027]. Opponent hits went from 1 to 4. Both remained within the predeclared tolerances. No Vet hit in 512 games leaves an upper Wilson bound of 0.74%. The current strategy, greedy and planner scored 96.4, 97.6 and 91.0 on the project's Fun Index. This heuristic penalizes short games. It does not measure people's enjoyment.

The [timing replay](vocabulary-speed.json) reproduced all 1,920 opening decisions across these sizes (128 boards × 5 sizes × 3 policies). Node on an M5 Pro measured fresh boards with the embeddings ready. Each policy includes preparing its own scores. The measured median rose **3.33×** from 30k to 100k for the planner.

| Clues | Current median | Greedy median | Planner median | Planner p95 |
|---:|---:|---:|---:|---:|
| 3k | 23.8 ms | 13.9 ms | 13.8 ms | 14.2 ms |
| 10k | 64.9 ms | 46.3 ms | 46.2 ms | 47.0 ms |
| 20k | 122.9 ms | 92.5 ms | 92.3 ms | 94.0 ms |
| **30k** | **176.9 ms** | **138.6 ms** | **138.3 ms** | **141.3 ms** |
| 100k | 597.5 ms | 462.8 ms | 461.2 ms | 467.5 ms |

[Paired vocabulary results and intervals](vocabulary-games.json) · [Opening-only scores with other partners](pressure.json) · [Full size comparison](vocabulary-report.md)

## 6. Evidence limits

All comparisons are local. The Google, Voyage and Cohere vectors came from existing caches. The extra language-model computations ran locally. No new paid calls, human recruitment, publishing or deployment were part of this study. The five stages totaled **61,440 simulated games**. We ran 18,688 for the initial search, 21,632 for transfer and sensitivity, 8,320 for known partners, 7,680 for vocabulary and 5,120 for guesser transfer. These include repeated boards under different conditions, development screens and side swaps. They exclude preflights and opening-only tests.

For simulated games, each interval resamples 512 entire boards with replacement 10,000 times, preserving both color assignments in duels. For recorded targets, the main check uses 25 crossed fits with both initial board and approximate clue family held out. The 7,703 turns contain 793 openings and only 100 card words. Intervals use 5,000 paired family resamples. The reports also include board intervals. First-pick agreement has 7,625 observed turns. The recorded human prefix recovered 83.10% under different stopping conditions.

These are reused research fixtures, with exploratory methods and nominal intervals per comparison. The prepared Cultural Codes turns lack player IDs. The separate Connector panel check in [3d](#3d-new-associations-and-new-clues) applied the eligibility rule per participant. The aggregate report retains no identities. Development observations informed which methods to test. No user has guessed from the generated clues. The [blinded forms](strategy-reproduction.md#4b-guess-from-two-clue-givers) provide a small prospective test, with separate scoring keys and no communication to participants.
