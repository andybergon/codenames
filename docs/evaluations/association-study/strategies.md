# Which associations actually help in Treats?

**2026-12-19 · English research.** Keep the 30,000 clues. The [follow-up experiments](strategy-followup.md) found a strong planner for BGE pairs, confirmed transfer of the four-model search with a new guesser and produced a [12 MB score table](strategy-followup.md#3e-the-12-mb-trial) for human clues. The compact guesser lost ground when forced to play on bot clues. No production settings, model assets or hosted services changed. All new inference used local files, including cached outputs from the earlier paid runs.

| ID | Decision | Evidence |
|---|---|---|
| [1](#1-understanding-a-clue) | Try concept links first | Gemini recovered 70.25% of intended cards on visible boards. Links raised that to 72.69%. The gain persisted on unseen card words. |
| [2](#2-cost-and-portability) | Keep 768 dimensions and test int8 | On the same public boards, the loss from rounding Gemini was 0.03 points. Quadrupling dimensions did not improve recall. |
| [3](#3-giving-a-clue) | Use four predicted guessers for a human pilot | Fewer mistakes in simulation, with fewer multi-card clues. With BGE as the actual guesser, this policy lost almost nine games out of ten to the current one. |
| [4](#4-test-with-players) | Check with people before adoption | The new forms are ready. No one has supplied guesses for these generated clues. |

[Reproduce the study](strategy-reproduction.md) · [Independent reviews](strategy-reviews.md) · [Benchmark ledger](ledger.md)

## 1. Understanding a clue

### 1a. Correct the question first

Earlier Cultural Codes target tests ranked intended targets, neutral cards and black cards. That dropped other goal cards on **7,676 of 7,703 turns**. The resulting 72.91% for Gemini and 71.02% for Gemma overstated what a guesser could recover. The corrected pipeline sorts **every remaining word** by score with lexical tie breaking. Only the scorer gets the key. Recorded first-guess comparisons already used this public pool.

For N intended targets, recall is the number found among the first N predictions divided by N, averaged equally over turns. The source export has no separate declared count, so N is a proxy. The headline ranking ignores stopping. The recorded players recovered 83.10% using their first N actual guesses, including turns with too few guesses. This is a reference for the fixture. The human players and algorithms faced different information and stopping conditions.

[Corrected Google comparison](cloud-public.json) · [Corrected local and blend results](retrieval-public.json) · [Source and split checks](public-boards.json)

### 1b. Associations that carry information

On a constructed board with MAPLE, PIE, ORANGE, BERRY, KIWI, ROBOT, MOON, SHARK and KING, direct Gemini ranked MAPLE and BERRY first for **APPLE 2**. Links moved PIE and ORANGE to the top. On a second example, **CHEESE 2**, the links method chose LEMON and HAM ahead of MOUSE. These examples illustrate behavior, including a failure. Neither contributes to the measured gains.

* **Links** combine [ConceptNet](https://github.com/commonsense/conceptnet5/wiki/Downloads), forward and reverse [Edinburgh associations](https://github.com/dariusk/ea-thesaurus), common neighbors weighted toward rarer concepts, and compounds from the pinned WordNet data and the clue bank. Treating an association as useful in only one sense would miss cross-sense clues such as BAT for baseball and vampire.
* **Rank 16** learns a small correction. From training turns only, compare the predicted distribution to the intended cards. Retain the 16 strongest directions of that difference, with a fixed 0.05 step. The two projection matrices occupy 98,304 bytes. They are specific to their embedding model.
* **Qwen** scores the likelihood of each word given its cue and the reverse direction, including adjustments for common words and token length. The full recipe includes [South Florida norms](https://github.com/teonbrooks/free_association). [Qwen3 8B, 4-bit](https://huggingface.co/mlx-community/Qwen3-8B-4bit) ran locally on the Mac. It did not receive roles or intended targets.

The main trained comparison was links. In the 1,414-turn clue-family confirmation subset, Gemini rose from **70.55% to 72.94%**, +2.39 points [0.78, 4.12]. Rank 16 was secondary. Its additional gain there was uncertain.

### 1c. Can the methods generalize?

The initial split excluded exact remaining-board matches. We found that **1,390 of 1,414** confirmation turns still shared an opening with training. The table therefore uses a stricter cross-check. For every Cultural Codes turn, fit without its clue-family partition or initial-board partition. Across 25 fits, every turn is scored once. Connector and Strategy use only the original 4,450 Cultural Codes training rows for fitting.

| Guesser | Cultural Codes, 7,703 | Multi-card, 1,491 | Matches first guess, 7,625 | Black in top N ↓ | Connector, 2,250 | Strategy, 400 |
|---|---:|---:|---:|---:|---:|---:|
| EmbeddingGemma 2 | 68.22% | 59.69% | 63.55% | 5.62% | 62.60% | 73.08% |
| Gemma + links | 71.65% | 63.43% | 66.33% | 5.18% | 64.47% | 73.92% |
| Gemma + links + rank 16 | **72.21%** | 63.29% | 67.02% | 5.06% | **64.84%** | 74.17% |
| Gemini Embedding 2 | 70.25% | 62.26% | 64.87% | 5.48% | 64.76% | 74.42% |
| Gemini + links | 72.69% | 64.19% | 67.19% | 5.04% | 64.96% | 75.17% |
| Gemini + links + rank 16 | 73.74% | 65.06% | 67.90% | 4.73% | 64.53% | 74.92% |
| Gemini + links + Florida + rank 16 | 73.99% | 65.35% | 68.20% | 4.75% | 64.29% | 75.75% |
| Gemini + links + Florida + Qwen | 74.20% | 65.66% | 68.39% | 4.61% | **65.56%** | 76.50% |
| Same + rank 16 | **74.64%** | **66.03%** | **68.72%** | **4.53%** | 65.24% | **76.75%** |

**Interpretation.** External links added 2.44 points [1.60, 3.36] to Gemini. With card words also excluded from fitting, links still gave 72.58% against 70.25%. Rank 16 added 1.05 points [0.60, 1.58] in the opening test and 0.40 [0.08, 0.74] when holding out card words. It may depend on the deck. That stress test has less training data and can use different fits for different targets on one turn. It excludes card words from fitting, while the pretrained vectors and graph still know them.

**Local use.** Gemma plus links and rank 16 beat plain Gemini by 1.96 points [0.90, 3.08] on Cultural Codes. Relative to plain Gemma it gained 2.24 points [0.77, 3.78] on Connector and an uncertain 1.08 points on Strategy. Neither Gemini links nor its rank-16 extension had a clear gain over plain Gemini on those two sources. The full Qwen variant improved Strategy by 2.33 points [0.45, 4.44]. Its +0.49 on Connector was inconclusive. The extra computation bought only 0.90 points [0.36, 1.45] over Gemini with links and rank 16 on Cultural Codes.

**Uncertainty.** The 7,703 turns reuse a 100-word deck, 793 initial boards and 1,949 approximate clue families. Model selection saw development data within these turns. The cross-checks are exploratory sensitivity analyses. Intervals are nominal paired 95% percentile bootstraps by clue family, with 5,000 draws and separate board intervals in the files. There is no adjustment for multiple trials or retraining in each bootstrap. The prepared fixture has no player identifier. A stricter grouping joined all 24 relation pairs crossing folds in the project's limited WordNet map. The largest change in recall was 0.065 points. Shuffled test targets gave about 5.8% recall against 5.55% chance. Masking non-training labels did not change scores.

[25 opening fits and 125 card stress fits](generalization.json) · [Combinations and paired intervals](combination.json) · [Stricter word families](strict-families.json)

### 1d. Which ideas failed?

* On the 1,381-turn development set, plain Gemini scored 70.29%. Inverse rank gave 70.67%, shared nearest neighbors 70.22%, density correction 69.68%, and smoothing over the existing vocabulary 67.64%. Whitening reached 71.87% on development but trailed plain Gemini on confirmation. Compounds alone gave 72.26% on development. The [full screening table](public-boards.json) includes probability pooling and rank fusion.
* When Qwen saw the entire board, reversing the word order changed its top letter on 149 of 300 development turns. Averaging both orders gave 54.87% for letters and 51.87% for word strings. Plain Gemini got 76.70% on the same turns. Directional association likelihood with links reached 80.76%. [Prompt checks](language-screen.json)
* Enforcing similarity between targets lowered recall from 65.12% to 64.39% on 205 two-target confirmation turns. A learned interaction gave 65.37% with wide uncertainty. Earlier unresolved clues changed plain Gemini by −0.14 points. [Pair effects](pair-study.json) · [History](history.json)
* Matching what players guessed is a different task. On 400 human Strategy clues, 74.42% is plain Gemini's **target recovery**. Its recorded guess overlap was 72.10%. On 443 CodeNamesAgent responses, overlap rose from 45.16% to 48.52% with Qwen plus links. These datasets have different rules. [Recorded guesses by source](other-guesses.json)

## 2. Cost and portability

### 2a. Dimensions and rounding

| Gemini representation | Intent recall | Change vs float32 768, points |
|---|---:|---:|
| 128 float32 | 59.61% | −10.64 |
| 256 float32 | 65.81% | −4.44 |
| 512 float32 | 68.59% | −1.66 |
| 768 float32 | 70.25% | reference |
| 768 int8 | 70.22% | −0.03 [−0.08, +0.01] |
| 1,536 float32 | 70.28% | +0.03 [−0.37, +0.41] |
| 3,072 float32 | 70.21% | −0.04 [−0.41, +0.31] |

[Recomputed on all remaining cards](dimensions-public.json). These intervals use 2,000 resamples by exact clue, matching the earlier dimensions study. The new scoring strategies have a larger effect than vector length here.

### 2b. Compact guesser and passing

The [25-fit simulation](byte-check.json) scored 7,703 turns, 7,097 with cached clues. Per-row int8 by itself changed Gemma by +0.026 and Gemini by −0.033 points. Including compact links and rank 16 yielded 72.10% with Gemma and 73.59% with Gemini. Those figures include 606 misses where the replayed embedding gets no graph bonus. Actual misses need an embedding provider or a local model.

The separate **Node prototype** uses a single fitted Gemini pack and the original **1,414-turn** confirmation split. It went from 70.55% with v1 to 70.48% with int8, 73.04% with int8 and links, then 73.74% with rank 16 as well. The last increment was +0.70 points [−0.35, 1.85]. Python and Node matched every ordered top-N prefix across 7,703 rows and four paths. The original binary is 153,925,720 bytes. The int8 copy, compressed pages and correction matrices total **88,484,826 bytes**, 42.5% smaller. This includes the original BGE section. It excludes process overhead and the separate Owner tables. Links cover all 400 Core and 788 of 801 pack words. No Connector board is fully covered by this binary. Transfer results use the offline feature implementation.

Keep ranking and willingness to guess separate. The development-selected confidence adjustment increased goal cards from 0.818 to 0.857 per replayed turn, but neutral hits rose from 15.42% to 16.55%, +1.13 points [−0.34, +2.54]. It missed its point-estimate safety target. Keeping the original ranked confidence values instead gave 0.833 goals, 14.99% neutral and 2.62% black, versus 3.68% black for v1. The goal gain in that comparison is uncertain. This replay uses dynamic aggression with no score pressure, no guess noise or bonus guesses, and stops on a non-goal. The data do not contain a matching two-team score. This is a single-turn test.

[Binary layout and recall](graph-pack.json) · [Node measurements](compact-node.json) · [Single-turn replay](public-turns.json) · [Benchmark record](compact-report.md)

## 3. Giving a clue

### 3a. Search for clues another guesser can interpret

The Owner considers 30,000 English words. The first implementation shortlists up to 64 candidates per count from one through four, then removes illegal words. For each candidate, BGE-small, Gemini, MiniLM-L12 and Gemma predict how a guesser might order the remaining cards. Only the Owner uses the key. Each model gets its own temperature fitted on recorded first guesses, followed by a fixed sharpness multiplier of 1.65 for the finalist. Predicted picks proceed without replacement to the declared number or the first miss.

Expected friendly cards earn credit. Opponent, neutral and Vet mistakes cost 1.35, 0.5 and 5.5 respectively. Small terms reward the weakest target connection and its margin above hazards. The final score combines 65% average utility with 35% worst-case utility. A single listener can veto the clue if the modeled Vet probability exceeds 2.5% or the Vet is within 0.7 scaled units of the weakest target. If every legal candidate is vetoed the search can rescue a single with the lowest worst-case Vet probability. This is a model-based constraint. It cannot guarantee the actual outcome.

The search scales utility by 100 and keeps late recovery and the ten-point preference for multi-card clues. These units differ from BGE's scoring units. The first version does not explicitly adjust utility to the remaining score. It predicts compulsory guesses, while the game can pass. The four search tables use lowercase terms. The game passes uppercase display cards and lowercase clues to its embedding layer. Local Transformers normalize terms to lowercase. The external banks use entries for the display forms. Results compare complete policies, including shortlist and calibration differences.

### 3b. Full games and actual tradeoffs

The [choice protocol](strategy-protocol.json) selected the best combined MPNet and Voyage rate among candidates giving at least 40% multi-card clues to each partner on 96 development boards. Neither partner supplies search scores. Both helped select the policy, so the intervals measure transfer to fresh boards only. Model families can share training data. The [screens](strategy-screens.json) include 224 matrix, 5,280 screening and 1,920 development games. Counts are simulations across configurations, not distinct boards.

For each comparison below, both teams used the indicated clue method and the same fixed guesser on **512 matched boards**. Each arrow goes from the current BGE Owner to the four-model search. Correct per turn is total friendly picks divided by total turns. The Vet ends a game. The last column is a software heuristic for ambition, momentum, suspense and flow.

| Guesser | Correct/turn | Vet games | Opponent hits | Neutral hits | Multi-card | Turns/game | Fun index |
|---|---:|---:|---:|---:|---:|---:|---:|
| MPNet | 0.849 → 1.016 | 47 → 10 | 450 → 73 | 696 → 136 | 66.9 → 46.5% | 15.28 → 14.85 | 44.3 → 45.3 |
| Voyage | 0.933 → 1.140 | 71 → 4 | 381 → 29 | 639 → 94 | 66.4 → 45.0% | 14.11 → 13.47 | 50.8 → 57.5 |
| MiniLM-L6 | 1.019 → 1.154 | 34 → 0 | 218 → 20 | 456 → 64 | 65.0 → 45.1% | 13.91 → 13.39 | 54.2 → 57.8 |
| Gemma | 0.886 → 1.086 | 54 → 1 | 325 → 7 | 556 → 12 | 66.2 → 43.8% | 15.01 → 14.32 | 46.4 → 49.6 |
| BGE-small | 1.639 → 1.281 | 0 → 3 | 1 → 57 | 0 → 97 | 65.9 → 46.2% | 9.55 → 11.99 | 96.6 → 70.7 |

Correct cards per turn rose by 0.168 [0.156, 0.179] with MPNet and 0.207 [0.194, 0.220] with Voyage. Games were only 2.8% and 4.5% shorter. The big difference was avoiding mistakes. With BGE the policy failed both correct-card and neutral-card gates. Gemma is an input and MiniLM-L6 is related to one, so they are stress tests.

### 3c. Who wins against the current Owner?

On 512 different boards, both sides used the **same guesser**, with one team using each Owner. Swap sides and replay each board. The 95% intervals resample complete board pairs 10,000 times. They account for the difference between playing first and second. They do not measure variation between people.

| Guesser | Search wins / 1,024 | Win fraction [95%] | Won by clearing cards | Won on opponent Vet | Lost on own Vet |
|---|---:|---:|---:|---:|---:|
| MPNet | 794 | 77.54% [75.20, 79.88] | 726 | 68 | 14 |
| Voyage | 826 | 80.66% [78.42, 82.91] | 761 | 65 | 6 |
| BGE, added after review | 115 | 11.23% [9.38, 13.09] | 115 | 0 | 8 |

The four-model strategy won both assignments on 295 MPNet and 322 Voyage boards. Against BGE it won both on two boards. Keep the existing known-partner policy.

### 3d. Does the vocabulary matter?

A separate test required guesses on 512 openings until the first miss or the clue number. Only the available prefix of the 30k bank changed for the new method. The same candidate selection and calibration were retained. These values are **correct cards per opening**, not full-game rates.

| Partner | BGE at 30k | Search 3k | 10k | 20k | 30k |
|---|---:|---:|---:|---:|---:|
| MPNet | 1.590 | 1.727 | 1.916 | 1.971 | 2.008 |
| Voyage | 1.688 | 1.877 | 2.074 | 2.129 | 2.152 |
| Cohere | 1.563 | 1.830 | 2.025 | 2.076 | 2.082 |

Most of the gain came by 10k. The 30k bank still gave the highest point estimate in all three. This test uses centered float32 vectors and no passes. It differs from the quantized game engine. A same-number diagnostic includes the 361 boards where the two Owners happened to choose equal counts, including identical clues. Conditioning on a selected count can itself bias this comparison.

### 3e. Does the search beat the older blend?

Each cell is **correct cards per turn · Vet games · fraction of multi-card clues** on the same 512 boards. All of these methods include BGE and MiniLM-L12. The two middle rows remove a different Google bank from the four-model search.

| Method | MPNet | Voyage |
|---|---:|---:|
| Historical BGE + MiniLM-L12 blend | 0.948 · 40 · 64.1% | 1.022 · 37 · 64.4% |
| Search, add Gemini | 1.010 · 16 · 52.0% | 1.118 · 5 · 51.2% |
| Search, add Gemma (local) | 1.004 · 12 · 52.1% | 1.126 · 5 · 50.1% |
| Search, add both | 1.016 · 10 · 46.5% | 1.140 · 4 · 45.0% |

Compared with the historical blend, the gain from the full policy was +0.068 [0.058, 0.079] for MPNet and +0.117 [0.106, 0.129] for Voyage. Both passed the simulated safety checks. MPNet games averaged 14.85 turns with the full search versus 14.79 with the blend. The Gemma variant came within 0.014 cards per turn of the full policy on both partners while giving more multi-card clues. A live cloud call is unnecessary for any of the four precomputed methods. The underlying Google banks have different preparation requirements.

### 3f. Storage and selection time

The [first timing run](owner-speed.json) alternated the methods on 128 openings, excluded eight warmups and matched every selected clue, count and ordered target set to the game records. For one team, median and 95th percentile were 175.4 and 188.4 ms with the live BGE math versus 19.4 and 20.7 ms with the new lookup tables. This compares different storage strategies on one Mac. BGE used a 30,000 × 384 byte index and computed card scores as needed. The search had 192 MB of precomputed scores in memory. Loading, embedding and transport were excluded.

The [byte table](owner-pack.json) stores four 400 × 30,000 score banks in 48,019,200 bytes plus a 26,941-byte manifest. Reading and checking 25 fresh rows on a warm filesystem took 3.51 ms median. Those rows use 3,001,200 bytes on disk and decode to 12,000,000 bytes. Only English Core is supported. This table is separate from the 88.48 MB guesser prototype in section 2.

[Full games and duels](strategy-games.json) · [Compulsory openings](pressure.json) · [Run record](owners-report.md). The initial matrix, screens, development, confirmation and duels total 18,688 completed simulated games across configurations, including the additional BGE duel.

## 4. Test with players

To compare how bots interpret your words, [give a clue to both guessers](strategy-followup.md#3g-try-your-own-clues). Choose your intended cards before inspecting the answers. Each guesser receives the same public input.

To compare how bots give clues, the [guessing pilot](strategy-reproduction.md#4b-guess-from-two-clue-givers) has two complementary forms. Each player sees one clue on each of 16 fresh boards, eight per method. The alternate form swaps methods on every board. It includes entire boards and synthetic smaller boards, retaining natural clue numbers and singletons. Earlier drafts used only matching multi-card disagreements and were discarded before any player responses.

The key stays separate. Only ordered public words, clue, number and opaque identifiers go in the form. It can save a local JSON response with passes and ordered picks. The scorer stops credit at the first incorrect pick. No participant has been contacted. The pilot cannot estimate human win rate or enjoyment. A promotion decision requires a separately approved, blinded round on fresh material with uncertainty by player and board.
