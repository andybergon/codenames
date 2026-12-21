# English model comparison · 2026-12-21

[Study overview](README.md) · [Protocol](protocol.json) · [Execution record](execution.json)

**2a. Keep Combined + SWOW for guesses.** Sol matched it closely on mixed clues. Astra led on three-card Strategy and Structure clues. Its lead narrowed on a second sample.

**2b. Keep Four for clues.** Sol and Astra wrote stronger opening clues for other GPTs. That advantage disappeared with unrelated guessers. A new game with a person is the missing test.

## 2a. Which targets did the guesser recover?

Every model saw a shuffled list of all remaining cards, the clue and the declared number. The score for a clue is the fraction of the author's targets in the first declared number of guesses. An invalid list scores zero. Each clue gets the same weight. Higher is better.

| Guesser | Cultural Codes, 160 | Singles, 64 | Doubles, 64 | Triples, 32 | Strategy triples, 80 | New Strategy triples, 56 |
|---|---:|---:|---:|---:|---:|---:|
| Combined + SWOW | **66.6%** | **67.2%** | **71.1%** | 56.3% | 76.3% | 76.2% |
| Astra | 64.9% | 59.4% | 69.5% | **66.7%** | **83.8%** | **81.0%** |
| Sol | 66.3% | 62.5% | 70.3% | 65.6% | 80.8% | 79.2% |
| Terra | 60.1% | 59.4% | 61.7% | 58.3% | 77.1% | 75.0% |
| Gemini Embedding 2 | 60.2% | 59.4% | 64.1% | 54.2% | 75.0% | 72.6% |
| EmbeddingGemma 2 | 58.1% | 54.7% | 62.5% | 56.3% | 73.8% | 72.6% |
| BGE-small with concept bridges | 46.6% | 43.8% | 47.7% | 50.0% | 62.1% | 64.3% |
| BGE-small alone | 42.2% | 40.6% | 41.4% | 46.9% | 61.3% | 61.9% |

The next three columns break down the same 160 Cultural Codes turns. The recorded players recovered 70.9% of those targets. This describes the observed guesses, which could stop early. It sets no ceiling. The 80 Strategy turns come from another collection. Compare models within each column.

### 2a.1. How reliable are the differences?

Paired 95% intervals below are in percentage points relative to Combined + SWOW. They cover variation among the sampled clues. They do not account for shared players, repeated model sampling or the number of comparisons.

| Model | Cultural Codes | Strategy | New Strategy |
|---|---:|---:|---:|
| Astra | −1.7 [−7.2, +3.6] | +7.5 [+3.3, +11.7] | +4.8 [−0.6, +10.1] |
| Sol | −0.3 [−5.8, +5.2] | +4.6 [0.0, +9.2] | +3.0 [−3.0, +8.9] |
| Terra | −6.5 [−12.4, −0.5] | +0.8 [−5.8, +7.1] | −1.2 [−7.7, +5.4] |

Against a single embedding, Sol and Astra beat EmbeddingGemma 2 on Cultural Codes by 8.1 and 6.8 points. Against Gemini Embedding 2 their gains of 6.0 and 4.7 points still include zero in the paired intervals. Both beat Gemini Embedding 2 on the first Strategy sample.

Using Astra for triples only and leaving everything else with Combined would have lifted Cultural Codes from 66.6% to 68.6%. That rule was chosen after seeing these data. The [additional sample](english-triples-plan.json) tested Astra on different clue families and public boards. It did not establish a clear gain. It also came from Strategy, so it cannot validate this rule on Cultural Codes. Sol and Terra were secondary comparisons.

**Coverage.** A separate 32 Cultural Codes clues lay outside the 30,000-word table. Terra recovered 77.1%, Sol 72.4%, Gemini Embedding 2 70.8%, Astra 67.7% and EmbeddingGemma 2 56.8%. There is no packed baseline there. This is a small sample.

**Reliability.** In the original 272 turns Terra produced 17 invalid answers, including 14 on Cultural Codes. Its score on just those 146 valid Cultural Codes answers was 65.9% against 68.3% for Combined on the same turns. It missed the output contract twice more in the 56 new turns. Astra and Sol had no invalid answers in either set. On 32 repeated cases the same set of words came back 78% of the time for Astra and Sol and 91% for Terra. Reversing the public board order gave 81%, 88% and 84% agreement respectively.

[Human clue scores](english-human-scores.json) · [New triples](english-triples.json) · [Stability](english-stability.json) · [Sensitivity](english-sensitivity.json)

### 2a.2. Do raw embeddings or a vote change the conclusion?

The [additional controls](english-followup.json) use the same 56 triples in the same order as the follow-up. Both Google embedding models found 122 of 168 targets. Astra found 136, an 8.3-point gain over Gemini Embedding 2 [1.2, 16.1] and EmbeddingGemma 2 [1.2, 15.5]. Sol found 133 and Terra found 126. These comparisons were added after seeing the original results. The planned Astra comparison against Combined + SWOW remains inconclusive.

A vote across Combined + SWOW, Astra and Sol recovered 68.1% of targets on mixed Cultural Codes clues, up 1.6 points [−3.1, +6.0] over Combined. On Strategy triples it reached 82.5% in the first sample and 80.4% in the second, up 6.3 [2.1, 10.4] and 4.2 [−0.6, 8.9] points. Each proposed card got one vote from each list containing it. Rank sum broke ties, followed by Combined's rank and the shuffled public order. A vote using the two Google embeddings alongside Combined reached 62.0%, 76.3% and 76.2%, respectively. This exploratory replay used saved answers. The extra model calls a live vote would require have no established advantage over the current guesser.

## 2b. How well did the clues work?

On 64 fresh English Core openings the Owner got the full key and one chance to offer a legal clue, a number and its intended targets. Four and the local BGE-small policy used their 30,000 candidates. The three language models could generate a new word. Guesser requests contained just the public clue, number and remaining cards. The score counts friendly cards in order, stopping at the first miss or the declared number. Illegal clues and malformed guesses score zero.

| Guesser | Four | Astra | Sol | Terra | BGE-small Owner |
|---|---:|---:|---:|---:|---:|
| Local BGE-small | **2.38** | 1.56 | 1.63 | 1.34 | 2.30 |
| Combined with local fallback approximation | **2.23** | 2.08 | 2.22 | 1.50 | 1.58 |
| Qwen3 Embedding 0.6B | **2.19** | 1.63 | 1.52 | 1.22 | 1.52 |
| Qwen3 8B instruction model | **1.69** | 1.61 | 1.56 | 1.28 | 1.14 |

For 12 of the 279 distinct public questions the Combined table lacked the clue. Those cells used a local EmbeddingGemma 2 approximation to the fallback. On just the openings where both candidates were covered, the difference was −0.15 cards for Astra (60 boards) and −0.02 for Sol (58). Both intervals included a tie. The Qwen3 instruction check was order-sensitive, so it is supporting evidence only.

### 2b.1. What changes if other GPTs guess?

Each comparison keeps exactly the same two voters for Four and its challenger. Within a board the voters' scores get averaged before resampling. No author grades its own clue. Models from one provider can still share biases.

| Owner | Voters | Four | Challenger | Paired difference [95%] |
|---|---|---:|---:|---:|
| Astra | Sol and Terra | 1.93 | 2.29 | +0.36 [+0.14, +0.56] |
| Sol | Astra and Terra | 1.93 | 2.34 | +0.41 [+0.19, +0.64] |
| Terra | Astra and Sol | 2.06 | 1.47 | −0.59 [−0.85, −0.34] |

Astra and Sol supplied 64 valid openings each. Terra missed seven, including three illegal clues and four bad target lists. Even excluding malformed votes on either side, Astra and Sol retained gains of 0.25 and 0.27. On the smaller subset where both authors gave the same number, neither gain was clear. This test measures one opening, with no passing or bonus picks. It does not measure a win rate.

[All clue comparisons](english-owners-scores.json) · [Restrictions and alternatives](english-sensitivity.json)

## 2c. Latency and provenance

| Owner | Median | 95th percentile |
|---|---:|---:|
| Four, warm Node | 22 ms | 24 ms |
| BGE-small, warm Node | 218 ms | 245 ms |
| Astra, subscription CLI | 5.44 s | 7.06 s |
| Sol, subscription CLI | 5.05 s | 7.62 s |
| Terra, subscription CLI | 3.42 s | 4.22 s |

Node timings exclude cold starts and network delivery. A CLI call includes startup, transport and model generation. These timings describe the tested paths and cannot predict Vercel latency. A warm Combined lookup took 0.048 ms at the median. Guessers generally received eight distinct boards per request. Clue givers received one.

The [initial run](execution.json) used 540 included subscription requests on Codex CLI 0.179.0 with low reasoning effort, no tools, no retries and no model substitution. Each selector used 157 calls for English including the initial probe, plus 23 for Italian. There was no new metered API charge. Generating embeddings previously, owning a subscription and running the local computer have separate costs.

The Cultural Codes cases came from the existing confirmation split. Strategy and the previously fitted Combined pack have appeared in earlier work. No new turns were added to the fitted pack here. The language model training corpora are unknown. Offline work used cached vectors and the actual packed scores. Private fixtures, association weights, requests and individual answers stay out of version control.

[GPT-6.3 Astra](en-astra-report.md) · [GPT-6.2 Sol](en-sol-report.md) · [GPT-6.1 Terra](en-terra-report.md) · [Harness](../../../scripts/language-study/README.md)
