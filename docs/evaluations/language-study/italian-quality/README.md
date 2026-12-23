# Italian clues outside the first 10,000 words

**The revised 30k scores helped the two blind readers. The built-in guesser did better with the previous 30k scores.** The study used 10k as the baseline, labeled “current” in the tables. The [subsequent release](../../../clue-engine.md#italian) selected the revised 30k profile for people and the previous 30k profile for bot pairs. The reader tests do not establish how people play.

[Interactive comparison](comparison.html) · [Earlier experiment](../italian-plus/README.md) · [Setup and reproduction](../../../../scripts/language-study/italian-quality/README.md) · [Locked design](protocol.json)

| 🎯 Goal | 🏆 Pick | 💰 Added API spend | 📏 Evidence |
|---|---|---:|---|
| 🧑 Conservative choice at study time | 10k baseline | $0 | No comparison with new human players |
| 🌿 Make the extra words clearer | Revised 30k | $0 | 56.9% exact pairs vs 19.4% on the fresh blind sample |
| 🐾 Use the existing bot to guess | Previous 30k | $0 | 80.3% wins against the revision on fresh boards |

The cost column counts only new metered API charges. Model use consumed the existing subscription. The [full comparison](comparison.html) covers 22 strategies, including the original eight combinations of vocabulary size, Four and Padova.

## 1. Clue quality

### 1a. The extra words are easier to interpret

Both bots saw the same board. In the first test each had to give a two-card clue from words 10,001 through 30,000. They could choose different targets. Astra and Sol saw only the clue, the number and the same 25 shuffled public words. A success required exactly the intended pair in either order. Missing clues and invalid answers counted as misses.

| 🧪 Extra-only test | 📚 Previous 30k | 🌿 Revised 30k | 📐 Difference in percentage points, 97.5% interval |
|---|---:|---:|---:|
| 🔹 First 128 boards | 64/256 (25.0%) | 148/256 (57.8%) | +32.8 pp [+21.9, +43.8] |
| 🔁 Fresh 240 boards | 93/480 (19.4%) | 273/480 (56.9%) | +37.5 pp [+30.2, +45.0] |

On the fresh sample, Astra went from 19.6% to 57.1% and Sol from 19.2% to 56.7%. Both read each board. The two readings are paired observations.

In a normal opening the bot can use its entire vocabulary and choose how many cards to name. We counted friendly cards up to the first mistake, including other friendly cards the clue giver had not intended.

| 🧪 Correct cards per opening | 🏠 Current 10k | 📚 Previous 30k | 🌿 Revised 30k | 📐 Revised vs previous, 97.5% | 📐 Revised vs current, 95% |
|---|---:|---:|---:|---:|---:|
| 🔹 First 128 boards | 1.504 | 1.293 | 1.578 | +0.285 [+0.090, +0.480] | +0.074 [0.000, +0.148] |
| 🔁 Fresh 240 boards | 1.579 | 1.206 | 1.567 | +0.360 [+0.238, +0.481] | −0.013 [−0.081, +0.054] |

The large improvement against previous 30k repeated. We found no clear advantage over current 10k. On the new boards the first pick was correct 86.7% of the time for both revised 30k and current 10k, versus 70.6% previously. The revision used an extra word on 81 of 240 openings (33.8%), compared with 175 (72.9%) for previous 30k.

The [first sample](blind.json) used 128 boards. The [repeat](repeat.json) used 240 new boards. On the first sample, the 95% interval for the gain over current 10k reached zero. We [specified the repeat](repeat-plan.json) to check that difference. Both samples used the same locked scorers and readers, GPT-6.3 Astra and GPT-6.2 Sol. We kept the results separate.

### 1b. The bot is more selective

On the first 128 boards, previous 30k used extra words 88 times. The revision used them 35 times, averaging 2.20 requested cards instead of 2.47 across all openings. On the 28 boards where both chose an extra word, correct picks rose from 1.02 to 1.86. That subset depends on the strategies' decisions.

Two checks help separate the effects.

- **Same number.** With exactly two targets and the entire vocabulary, Astra and Sol recovered both on 30.5% of readings for previous 30k, 44.9% for revised 30k and 43.4% for current 10k. The change against previous 30k was +14.5 percentage points [7.0, 21.9].
- **Same access to the extra words.** Previous and revised 30k found an extra-only clue for two on 128 and 127 of the first 128 boards, respectively. The increase in section 1a holds when the bot cannot switch back to the first 10k words.

All 20,000 words stayed eligible. On [512 other boards](exposure.json) the revised bot used 154 distinct extra words in normal play, including 32 from the last 5,000. The previous version used 351.

### 1c. What if the targets cannot change?

The [matched test](matched.json) on [224 fresh boards](matched-plan.json) asks whether the bot can describe the **same two cards** better. The 10k bot chose the pair before either 30k strategy saw the assignment. It found no pair on one board, leaving 223 assignments. The clue givers could use only the extra words. For the search, other friendly cards became neutral distractors. All 25 words stayed visible to both readers.

On 223 assigned boards, Astra and Sol recovered both targets on **36.8% of readings with previous 30k and 41.3% with the revision**. The change was +4.5 pp [0.0, +9.2]. The three outside embeddings on exactly these boards went from 35.1% to 32.3%.

The previous bot found a clue on 202 boards and the revised bot on 155. Both found one on 153 boards. On that subset, recovery with Astra and Sol went from 51.3% to 60.1%. The two bots offered different clues on 100 of those boards. More readers found the pair on 25 boards, fewer on 11, and the same number on 64. These subsets exclude missing clues.

The interval on **all assigned pairs** reaches zero. The much larger gain in section 1a suggests that the freedom to choose better targets matters too. In a secondary check the bot tried the previous clue when the revised scores produced no offer. This raised recovery to 42.8% across all assignments, up 6.1 points [1.8, 10.3] over previous 30k.

In the [earlier fixed-target test](fixed-pairs.json), the three outside embeddings went from 33.3% to 31.3% on 512 assignments. The revised bot offered a clue for only 345 assignments, compared with 453 previously. When both found a clue, the scores were 43.4% and 46.5% on 341 assignments. That subset was selected by both strategies finding an acceptable clue.

In the [separate fallback test](fallback.json) with outside embeddings on 1,024 other assignments, this rule raised exact recovery from 31.2% to 36.9%. Its advantage over previous 30k was uncertain at +1.2 points [−0.2, +2.5]. Vet hits rose from 0.8% with the revision alone to 1.8% with fallback. This constrained search differs from normal games, where the bot can select another pair.

### 1d. Do other sources agree?

On the [512 opening boards](openings.json), outside embeddings recovered both targets from an extra-only clue on 34.6% of readings with previous 30k and 41.7% with revised 30k. The average improvement was +7.2 points [4.0, 10.2]. Italian SBERT improved from 17.2% to 42.4% and DistilUSE from 25.6% to 42.6%. BGE-M3 fell from 60.9% to 40.2%. On regular openings the pooled change was small at +0.009 correct cards [−0.044, +0.063].

The [word association check](lexical-validation.json) excluded the Padova bonus from both scores. For 38 Italian cue words with 307 recorded links, top-five recall of the associated cards rose from 8.7% to 17.0%. Searching in reverse for extra words associated with a card, top-20 recall rose from 5.6% to 12.8% across 129 cues and 920 links. The separate GhigliottinAI test showed no top-five gain for puzzle hints, 5.8% on both versions. These are associations and puzzles. They do not measure how people play.

## 2. Full games

### 2a. Results depend on the guessing partner

Both teams used the same guesser. Each strategy played both colors on each of 256 [initial boards](duels.json) and 256 [fresh boards](replication.json). The table shows the revision's share of wins. Each row has 512 games per set, except the outside average, which pools 1,536 games with the three outside readers.

| 🎲 Guesser | 🥇 vs previous 30k, first | 🔁 vs previous 30k, fresh [95%] | 🏠 vs current 10k, first | 🔁 vs current 10k, fresh [95%] |
|---|---:|---:|---:|---:|
| 🐾 Built-in bot | 15.0% | 19.7% [16.6%, 22.9%] | 55.9% | 56.8% [54.1%, 59.6%] |
| 🇮🇹 Italian SBERT | 67.6% | 66.4% [62.7%, 70.3%] | 53.5% | 51.0% [47.7%, 54.3%] |
| 🌍 DistilUSE | 61.5% | 58.8% [54.9%, 62.7%] | 51.0% | 50.2% [46.7%, 53.7%] |
| 🧠 BGE-M3 | 27.9% | 29.7% [26.0%, 33.4%] | 49.0% | 53.3% [50.0%, 56.6%] |
| 🧭 Outside average | 52.3% | 51.6% [49.4%, 53.8%] | 51.2% | 51.5% [49.4%, 53.6%] |

With the built-in guesser, revised 30k beat current 10k in 291 of 512 repeat games. Against previous 30k, it won only 101 of 512. The outside average against previous 30k concealed opposite results for different readers. Of the revision's 793 wins, 248 came when the previous bot hit the Vet. The revision hit the Vet 173 times. In games decided by clearing cards, the revision trailed 545 to 570. The first set showed the same pattern, with 530 wins on cards against 566.

### 2b. Why game length and accuracy differ

These [self-play games](games.json) use the same clue strategy on both sides. Each guessing partner played 256 boards. The Vet ends a game immediately, so fewer turns can reflect early defeats.

| 🤖 Guesser | 📏 Measure | 🏠 Current 10k | 📚 Previous 30k | 🌿 Revised 30k |
|---|---|---:|---:|---:|
| 🐾 Built-in | Correct cards per turn | 1.431 | 1.809 | 1.478 |
| 🐾 Built-in | Turns per game | 10.92 | 8.68 | 10.58 |
| 🐾 Built-in | Multi-card clues | 43.1% | 73.5% | 47.4% |
| 🐾 Built-in | Games ending on the Vet | 0% | 0% | 0% |
| 🧭 Outside | Correct cards per turn | 1.024 | 1.145 | 1.077 |
| 🧭 Outside | Turns per game | 11.17 | 9.26 | 10.97 |
| 🧭 Outside | Multi-card clues | 44.7% | 77.5% | 49.8% |
| 🧭 Outside | Games ending on the Vet | 26.8% | 34.4% | 23.4% |

The outside guessers took the announced number of guesses or stopped at the first mistake. The built-in bot used its dynamic pass thresholds with bonus guesses disabled. The simulator can force a pick after repeated passes. It never needed that override for these three strategies on the self-play boards. The zero Vet count with this bot still allows rare losses.

### 2c. Which changes mattered?

- **Direct ratings.** With just the new ratings, Astra and Sol recovered 54.7% of the extra-only pairs on the first sample. A strategy allowed only to reduce existing scores also reached 54.7%. The full revision's 57.8% did not clearly beat either one. It used the extra words on 27.3% of ordinary openings, compared with 14.8% and 10.9% respectively.
- **Meanings without direct ratings.** Using translations, associates and the learned filter reached 43.8%. In the [supplementary matches](supplement.json) this simpler strategy won 54.7% against the revision with the built-in partner and 49.9% with the outside group on fresh boards. It still won only 24.2% against previous 30k with the built-in partner.
- **Other filters.** The four remaining scoring variants found an extra-only pair on 75.8% to 91.0% of the 512 boards, versus 98.4% for the revision. Their exact recovery rates with outside embeddings ranged from 33.9% to 38.6%. All missing offers stayed in the denominator.

**Four and Padova.** Plain Four combines multilingual E5, EmbeddingGemma 2, MPNet and MiniLM. It ignores the revised scores. It reached 1.605 correct cards per ordinary blind opening at 30k and won 53.0% against 10k with outside readers. With the built-in partner it won 18.0%. Guided Four reads the meaning scores as well. Swapping in the new scores raised ordinary blind openings from 1.434 to 1.563 correct cards. On fresh boards it won 50.3% against the previous guided version with outside readers and 38.3% with the built-in partner. Adding the Padova bonus to revised 30k yielded 49.9% and 49.8% respectively on the first set.

## 3. What changed and how to verify it

### 3a. Which links changed

The [revised rule](../../../../scripts/language-study/italian-quality/scoring.py) changed 419,478 scores across all 20,000 new clue rows. It combines the old score, a prediction from the first 10k words, direct grades, familiarity, English meanings and Italian associations. It discounts weak or contradictory links and limits scores that disagree strongly with the existing guesser. It stores 16 links per word. The first 10k rows, 800 board cards, word order, guesser, legality and spelling rules stay fixed. For the ordinary clue giver, danger scores cannot fall below the previous warnings. Guided Four uses the higher of the two support values for each hazard.

OpenAI's GPT-6.1 Terra generated 19,917 glosses and 79,651 associates offline. It separately graded 219,989 proposed links, with one weak control shuffled into each row. One malformed row received no grades. Missing evidence was treated conservatively. On 1,600 reordered words, 69.7% of ratings matched exactly and 88.8% were within one grade. Only 64% of strong ratings stayed strong after reordering. The models provide imperfect evidence.

### 3b. What the experiment can establish

The [development round](development.json) screened five proposed formulas on 160 openings and 48 full games per partner. Three finalists also played 40 blind openings. Only the selected rule, `pace`, reached all three [eligibility thresholds](method.json) among the five formulas. We [froze](freeze.json) the policies, inputs, readers and code before testing. BGE-M3 stayed out of selection. Astra and Sol appeared in development and testing and belong to the same model family as Terra. New boards test generalization across boards with known readers.

Game and opening intervals use 10,000 paired resamples of entire boards, preserving both colors and all included readers. The lexical check resamples cue words. The two planned contrasts against previous 30k use 97.5% intervals. Other contrasts use 95% and are exploratory unless identified as the primary comparison in a separate plan. Game intervals describe variation across boards with these particular partners.

The [primary checks](checks.json) cover 51,200 games, 69,042 independently scored outside readings and 1,024 blind scoring cases. The additional 16,384 games bring the total to **67,584**. These include 22,528 same-strategy games, 32,768 initial head-to-head games and 12,288 repeat matches. No new human players or reserved survey answers were used.

The study used 1,028 included subscription requests across all variants. Terra handled 472, and Astra and Sol each used 278 of their 300 allowed batches. It incurred $0 in new metered charges. Two allowance checks failed before dispatch. The runners verified completed batches and continued with unsent work. There were no model retries or substitutions. All blind test answers on the 128, 240 and 224 board sets passed validation. [Initial audit](audit.json) · [First repeat](repeat.json) · [Same targets](matched.json)

### 3c. Runtime and storage

On an Apple M5 Pro, [warm searches with the application scorer](timing.json) took 68.9 ms for 10k, 207.2 ms for previous 30k and 223.0 ms for revised 30k at the median. The respective 95th percentiles were 74.9, 214.8 and 234.9 ms. [Precomputed table searches](table-timing.json) used in simulation took 7.3, 19.0 and 18.9 ms at the median. Both paths selected identical clues, numbers and targets on all 32 timing boards across repeated passes.

The experimental adapter keeps both the previous and revised tables to preserve danger warnings. The revision adds 570,144 compressed bytes over previous 30k, for a total of 7,445,328 extra compressed bytes over 10k including the vocabulary shard. These are file sizes. The study did not measure cold start, browser downloads or phone latency.

[Previous 30k comparison](it-semantic30-report.md) · [Current 10k comparison](it-semantic30-control-report.md) · [Meanings without grades](it-meanings30-report.md) · [Guided Four](it-guided-semantic30-report.md)
