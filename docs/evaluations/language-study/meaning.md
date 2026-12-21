# 1c. Italian clues that survive a change in spelling

[Study overview](README.md) · [Charts](comparison.html) · [Protocol](meaning-protocol.json) · [Frozen candidate](meaning-selection.json)

**Use the meaning filter at 10,000 clues.** It made the clearest difference when a different kind of model had to interpret the clues. It also improved self-play. The result depends on the guesser. Humans have yet to test the generated clues in a game.

### 1c.0. Blind opening test

On [96 new boards](meaning-confirmation.json), Astra and Sol saw only the clue, its number and 25 shuffled words. The score counts friendly cards up to the first mistake or the declared number. The two models received the same 248 unique questions in separate sessions. When two versions chose the same clue and number on a board, both received the same answer. All answers were valid. Each model made 31 subscription requests of eight questions, with no retries or metered charges.

| Guesser | E5 | Split scores | Meaning filter | Filter vs split [paired 95% interval] |
|---|---:|---:|---:|---:|
| Astra | 0.542 | 1.073 | 1.708 | +0.635 [0.458, 0.813] |
| Sol | 0.563 | 1.094 | 1.594 | +0.500 [0.313, 0.688] |
| **Mean** | **0.552** | **1.083** | **1.651** | **+0.568 [0.391, 0.745]** |

The filter gained 1.099 correct cards over E5 [0.911, 1.276]. Both follow-up comparisons passed the preregistered rule. The two guessers come from the same model family. The intervals reflect board variation and keep both responses together.

| Opening metric, averaged over both guessers | E5 | Split scores | Meaning filter |
|---|---:|---:|---:|
| Declared cards | 2.04 | 2.09 | 2.08 |
| First pick friendly | 39.1% | 69.8% | 94.3% |
| All picks friendly | 15.1% | 34.4% | 64.1% |
| Intended cards recovered | 15.8% | 46.6% | 74.7% |
| Exact intended set | 2.1% | 20.8% | 52.6% |
| First error was the Vet | 6.8% | 4.7% | 0% |

The clue numbers stayed near two, so the gain did not come from switching to singles. A friendly pick can differ from what the clue giver intended. Counting the exact set separately shows that the filter helped both measures. Zero Vet picks on these openings still leaves uncertainty about rarer mistakes.

### 1c.1. Why change the clue giver again?

On one diagnostic board, E5 and the second version both chose **CHIUDE** for **CHIODO** and **SCUDO**. The words resemble each other, but the clue gives a player little reason to choose those two cards. A second embedding model can share the same mistake.

The earlier Owner used separate scores for helpful and dangerous cards. The filter keeps that distinction. It asks whether a link still looks plausible in translation and in a list of Italian word associations. When both disagree, it discounts the suspicious target. The warning for a tempting wrong card remains high. For example, on one development board **BOTTA** for **BOCCA** and **GROTTA** became **GORILLA** for **ORCO** and **SCIMMIA**. On another, **PELLE** for **PETTINE** and **PEPE** became **MARITTIMO** for **CANOTTO**, **ARCIPELAGO** and **DELFINO**. It still makes weak choices such as **ZANZARA** for **ZUCCA** and **FARFALLA**. These are selected examples from development.

The [development data](meaning-development.json) cover 43 variants plus the two controls on 160 openings. Fifteen variants and both controls also played 128 games with each of four partners. Of the 333 intended pairs for the prior Owner, 100 shared conspicuous spelling and had weak similarity in translation. The filter reduced that to 16 of 341. The diagnostic helped choose the rule and cannot establish improvement on its own. The 30,000-clue guesser stayed identical in the last two versions.

### 1c.2. Complete games

The [confirmation](meaning-games.json) covers 6,528 games. Each version played 256 new boards with six partners at 10k, then 96 of those boards with four partners at 3k. Another 128 boards supplied 768 games with the colors reversed. Every comparison uses identical boards and player roles. The five transfer partners were already known before this round. They guess until the clue number or the first miss. Self-play uses normal passing. Neither group represents people.

| Guesser at 10k | E5 correct/turn | Split scores | Meaning filter | Filter vs E5, paired 95% interval | Vet losses, E5 → filter |
|---|---:|---:|---:|---:|---:|
| **Five transfer models, mean** | **0.845** | **1.057** | **1.074** | **+0.229 [0.211, 0.247]** | **41.2% → 23.1%** |
| Italian SBERT | 0.594 | 0.844 | 0.996 | +0.403 [0.368, 0.438] | 68.4% → 32.4% |
| DistilUSE | 0.698 | 0.942 | 1.033 | +0.335 [0.302, 0.367] | 55.5% → 32.4% |
| Qwen3 Embedding 0.6B | 0.881 | 1.132 | 1.100 | +0.218 [0.187, 0.250] | 34.4% → 19.5% |
| LaBSE | 0.919 | 1.151 | 1.141 | +0.222 [0.190, 0.255] | 33.2% → 15.6% |
| BGE-M3 | 1.133 | 1.217 | 1.098 | −0.035 [−0.067, −0.002] | 14.5% → 15.6% |
| Self-play | 1.312 | 1.361 | 1.429 | +0.117 [0.092, 0.143] | 0% → 0% |

**Most of the gain came from splitting the scores.** Compared with that version, the filter added 0.016 correct cards per turn [0.001, 0.031]. It improved on two of five transfer partners. The other three had lower point estimates. Vet losses fell by 2.8 percentage points [−5.6, +0.1]. The interval includes a tie. The mean gives each guesser equal weight. The 10,000 bootstrap samples resample boards together across all guessers and recompute each ratio of totals.

Compared with E5, transfer games averaged 11.13 turns instead of 11.65. Multi-card clues rose from 44.3% to 45.2%. Opponent picks fell from 0.191 to 0.128 per turn and neutral picks from 0.232 to 0.170. In self-play games shortened from 11.84 to 10.89 turns, multi-card clues rose from 40.1% to 43.2% and neutral hits fell from six to five. Both versions recorded two opponent hits in total.

**Partner choice matters.** The filter won 193 of 256 head-to-head games with Italian SBERT (75.4%, interval 70.3–80.1%) and 188 with DistilUSE (73.4%, 68.4–78.9%). It won only 103 with BGE-M3 (40.2%, 34.8–45.7%). With BGE-M3 it lost 26 games by picking the Vet and won 13 when the opponent did so. The remaining 90 wins and 127 losses came from completing cards. Each pair of color swaps counts as one board.

### 1c.3. Does a larger search help?

For the same 96 boards, 3k → 10k with the filter changed self-play from 1.276 to 1.422 correct cards per turn, a gain of 0.145 [0.121, 0.171]. The mean across BGE-M3, DistilUSE and Italian SBERT rose from 0.942 to 1.023, a gain of 0.082 [0.061, 0.103]. The share of multi-card clues rose from 29.1% to 43.7%. The extra reach came with a tradeoff. Vet losses averaged 23.6% at 3k and 27.1% at 10k. Self-play recorded none at either size.

The [timing test](meaning-performance.json) alternated the three versions on the same 64 openings twice in one Node process. Median warm search times were 68.3 ms for E5, 76.0 ms for split scores and 74.9 ms for the filter. All 64 decisions repeated for each version. The filter's table takes 2.70 MB or 1.86 MB gzipped. These measurements exclude model startup, embedding and downloads. One of the 2,688 games with the new Owner needed a legal one-card fallback, on a 10k board with Qwen3.

### 1c.4. Do the intended links resemble human associations?

In the [Italian free-association data](https://doi.org/10.17605/OSF.IO/XZCBG) from [Jonauskaite and colleagues](https://doi.org/10.5334/jopd.140), 44 of the 62 prompts occur in the 10k clue bank. There were 1,432 eligible responses to these prompts. The target score recovered 4.35% of those responses in the first ten legal cards for E5, 22.46% for split scores and 25.69% for the filter, weighting each prompt equally. The improvement over split scores was 3.23 points [1.43, 5.46]. On the 572 eligible first responses, recovery rose from 24.85% to 28.27%.

The separate warning score improved by 0.76 points [−1.15, 3.02], an inconclusive result. This [supplementary check](meaning-human.json) compares individual links with reported associations. It does not evaluate generated multi-card clues or game choices. Only the stimulus names reach the ranker. The ranking order and settings were frozen before comparison, and no response was used for selection.

### 1c.5. What happens with normal passing?

The [app comparison](app-comparison.json) uses the current hybrid policy and the same 100 standard boards at both clue limits. These familiar boards test the implementation and the effect of normal passing. They are separate from the new board sets above. Self-play applies each version to both roles. English MiniLM-L6 always guesses by itself. Counts for wrong, neutral and Vet picks are totals across 100 games.

| Partner | Limit | Version | Correct per turn | Turns per game | Multi | Wrong | Neutral | Vet |
|---|---:|---|---:|---:|---:|---:|---:|---:|
| Same bot | 10k | E5 | 1.261 | 12.21 | 36.5% | 3 | 2 | 0 |
| Same bot | 10k | Split scores | 1.362 | 11.29 | 43.3% | 0 | 8 | 0 |
| Same bot | 10k | Meaning filter | **1.419** | **10.93** | 42.0% | 0 | 1 | 0 |
| Same bot | 3k | E5 | 1.164 | 13.33 | 25.7% | 0 | 1 | 0 |
| Same bot | 3k | Split scores | 1.222 | 12.58 | 29.3% | 3 | 11 | 0 |
| Same bot | 3k | Meaning filter | 1.286 | 11.99 | 28.9% | 0 | 0 | 0 |
| MiniLM-L6 | 10k | E5 | 0.614 | 13.51 | 43.3% | 245 | 335 | 59 |
| MiniLM-L6 | 10k | Split scores | 0.624 | 13.36 | 46.6% | 276 | 327 | 49 |
| MiniLM-L6 | 10k | Meaning filter | 0.537 | 12.69 | 47.3% | 321 | 310 | 61 |
| MiniLM-L6 | 3k | E5 | 0.566 | 13.60 | 32.1% | 285 | 341 | 58 |
| MiniLM-L6 | 3k | Split scores | 0.582 | 13.90 | 31.5% | 294 | 331 | 59 |
| MiniLM-L6 | 3k | Meaning filter | 0.508 | 12.63 | 33.7% | 314 | 313 | 70 |

With normal passing at 10k, [self-play](../../../scripts/generated/italian-play-policy-benchmark.md) gained 0.158 correct cards per turn [0.119, 0.198] over E5 and finished 1.28 turns sooner [0.90, 1.66]. Each version completed all 100 boards. With 3k the improvement was 0.122 [0.094, 0.150]. The filter needed a fallback once at 3k, on board 80. The last clue **CARTA** led to **COLLA**. It needed none at 10k.

The [English MiniLM stress test](../../../scripts/generated/italian-play-minilm-transfer-benchmark.md) regressed at both vocabulary sizes. Shorter games with that partner coincided with more Vet losses. Its compact reports retain totals only. These results rule out a claim of universal improvement, even though its language mismatch limits what it tells us about Italian speakers.

### 1c.6. Verification

The browser loaded the same SHA-256 digest as the frozen table. With cached E5 files, Chromium chose **OMBRELLO** for **PIOGGIA** with **SPIAGGIA** visible, retrieved hints only on request, played a 10k bot opening and calculated Train rankings. These checks cover 390, 1,440, 360 and 1,280 pixel widths respectively. They do not measure first-time mobile network performance.

The resumed second-round runner initially looked for the board number before the vocabulary size and repeated 96 saved local simulations. The corrected lookup validates the original names and uses exclusive creation for new batches. No hosted request was repeated. The original comparison used 540 subscription requests. This final test added 62, for 602 total and zero metered API charges.

### 1c.7. Blind player test

The [calibration tool](../../../scripts/language-study/README.md#1b-blind-italian-player-test) has two optional Italian forms. They are ready to use. **No human trial responses are included in these results.** The app stores answers locally, separately from ordinary calibration. Ordinary games never fetch a trial.

Use one form per player. Each person sees only one clue for each of 100 new boards. Both forms put the same words in the same positions. Where form A uses the original E5 clue, form B uses the new clue and vice versa. Every block of ten has five of each. The clue number is the one the bot chose, including any singles. The form allows fewer guesses or an explicit pass.

For scoring, compare only openings answered on both forms. Count friendly picks before the first error. Record the type of the first miss separately. Measure recall of intended targets over all submitted picks up to the clue number. An explicit pass scores zero and an unanswered item is excluded. Report paired board counts and the distribution of versions by form, since incomplete answers can disturb the balance. A pair of participants can flag problems but cannot establish a general human win rate.
