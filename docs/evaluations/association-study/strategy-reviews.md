# Independent review of English strategies

**Decision.** The two reviewers identified a hidden target-pool restriction and challenged the transfer evidence. Keep the existing BGE partner. New human tests must precede any human gameplay claim. The reviewers examined code, plans and available aggregates read-only. They did not inspect private rows or run the experiments. The experiment author verified the findings and performed the checks described here.

Both review rounds used Claude Opus 5.5 (`claude-opus-5-5`) and Gemini Neon (requested `gemini-4-neon`, resolved `gemini-4-neon-xhigh`). Each received the same evidence as the other reviewer within a round. Section 1 covers design, section 2 covers the initial implementation. Later experiments are the author's work.

## 1a. Claude/claude-opus-5-5 pre-implementation second opinion

**Verdict.** Revise the measurement plan before evaluating strategies.

### ✅ Claude verified as already correct

Claude checked the study documentation and fixture path, distinguished interpretation from generation, and confirmed the recorded cross-model results justified testing a broader set of partners. It made no claim about new results.

### 🛠️ Claude findings and current dispositions

- 🔴 Critical ✅ Fixed: The original Owner screen leaned on weak listeners. The [matrix](strategy-screens.json) uses several partners and separates models in the search from those used for development. Human validity remains open.
- 🔴 Critical ✅ Fixed: The earlier target test used hidden roles. Both retrieval programs now rank all remaining words, even when the scoring key omits some.
- 🟠 High ✅ Fixed: Maximizing over 30k clues exploits a single model's errors. Compare the joint search with single, pooled and utility controls and measure transfer.
- 🟠 High ✅ Fixed: The recorded human prefix recovered 83.10%. The comparison uses the same intended count and retains missing guesses. It is an empirical reference with different stopping conditions.
- 🟠 High ✅ Fixed: Opening scores failed to predict some prior game results. Complete games and two-sided duels now accompany the opening experiments.
- 🟠 High ✅ Fixed: Forty-eight boards were insufficient for rare Vet outcomes. Use 512 paired boards, report event counts and intervals and track modeled risk separately.
- 🟡 Medium ✅ Fixed: Strategy's 74.42% describes target recovery. The corrected report also gives guess overlap separately.
- 🟡 Medium ⏸️ Deferred: The reused sources cannot become untouched test data. Report family and board sensitivity plus simulations on fresh boards. No promotion.

### 📌 Still open

Human guesses from new clues, new independent decks and authorization to distribute any fitted data are outside the evidence collected. Nested selection on genuinely new players has not taken place.

## 1b. Gemini Neon pre-implementation second opinion

**Verdict.** Proceed conditionally. Focus on reliable links, uncertainty and worst-case danger.

| ID | Finding | What the author checked |
|---|---|---|
| 1b1 | Critical. Averages can hide a Vet conflict. | Any model may veto. The search counts rescue singles and the simulator reports realized Vet losses. |
| 1b2 | Critical. Circular evaluation and tiny safety samples. | Select separately from 512 new paired boards. Disclose the role of each guesser. |
| 1b3 | High. Weak models can dilute strong guessers. | Compare models separately, including the actual compact cache and uncached replay. |
| 1b4 | High. Dense walks amplify generic associations. A mandatory shared sense rejects useful clues. | Test linear smoothing, nonlinear neighbors and pair interactions. Use externally observed links for the main candidate. |
| 1b5 | High. A sum of log probabilities can preserve exactly the same ordering as a linear blend. | Test arithmetic probability pooling and reciprocal ranks separately on development. |
| 1b6 | Medium. Fixture centering, related clues and repeated boards can exaggerate confidence. | Use the static 30k prefix for centering and density. Compare opening, related-clue and card-group exclusions. |

Claude prioritized a learned low-rank correction. Neon prioritized the likelihood of one word given another. Both signals were tested separately and together. The ordering is source-dependent. See [the combination results](combination.json).

## 2a. Claude/claude-opus-5-5 post-implementation second opinion

**Verdict.** No invalidating label leak identified. Narrow the claim to safer simulations with unfamiliar guessing models.

### ✅ Claude verified as already correct

The reviewer traced the public-word ranking boundary, label-masking checks and split assertions. It inspected the stopping recursion, permitted Owner access to the key, paired boards, fresh offsets and color-swapped bootstrap design. The primary evidence showed the two partner safety checks passed. It did not receive the completed duel or historical blend file.

### 🛠️ Claude findings and current dispositions

- 🟠 High ✅ Fixed: H1. Report turns per game and multi-card frequency beside correct cards and safety. Rates improved mainly through fewer mistakes. Games only shortened modestly.
- 🟠 High ✅ Fixed: H2. [Scale and pass controls](sensitivity-games.json) agree across three partners. Requiring all guesses up to a mistake or the declared count kept a +0.215 card per turn gain for Cohere. Matching its scale to BGE kept +0.240.
- 🟠 High ✅ Fixed: H3. MPNet and Voyage influenced selection. The label is now `nonInputDevelopmentPartner`. Cohere was outside search and selection. Its opening diagnostic was seen before the new [full games](sensitivity-games.json) and [duels](cohere-duels.json). No inference about shared training data is needed.
- 🟠 High ✅ Fixed: H4. Keep the known BGE pair. In the added BGE duel the proposed search won only 115 of 1,024 games.
- 🟡 Medium ✅ Fixed: M1. The preliminary artifact omitted the historical blend and duel evidence. The [final aggregation](strategy-games.json) checks both, including the reason each game ended.
- 🟡 Medium ✅ Fixed: M2. Lead with links. Retain the card-word stress test, label reused folds and document that the prepared dataset lacks player IDs.
- 🟡 Medium ✅ Fixed: M3. The 7,703-turn full-precision cross-check and 1,414-turn binary test have different controls despite the same rounded 73.74%.
- 🟡 Medium ✅ Fixed: M4. Remove fitted scores from the partially trained all-turn buckets. Keep the explicitly cross-fitted comparisons in separate files.
- 🟡 Medium ✅ Fixed: M5. Report no clear external gain on Connector or Strategy for the Gemini links and rank-16 candidates, plus the separate Gemma and Qwen results.
- 🟡 Medium ✅ Fixed: M6. The development-selected confidence adjustment exceeded its neutral-hit control on confirmation. Record the failure. Keep the conservative ranking experiment separate and do not select a new confidence weight on confirmation.
- 🟡 Medium ✅ Fixed: M7. The [controlled timing](fixed-speed.json) compares live and precomputed BGE, four precomputed models and four compressed tables. It separates setup and warm selection, with no network in any timing.
- 🟢 Low ✅ Fixed: L1. The original truncated before checking legality. The [earlier filter](sensitivity-games.json) agreed on 510 of 512 opening decisions. Use it for future studies. The original numbers remain attached to their original rule.
- 🟢 Low ✅ Fixed: L2. Preserve the protocol with source hashes and the exact protocol code in Git before the next confirmation.
- 🟢 Low ✅ Fixed: L3. Replace the matched-disagreement draft pilot with separate boards, singletons, later situations and natural clue counts. It remains a small tuning exercise.

### 📌 Still open

No new human players have guessed from the generated clues. The follow-up computer simulations and local device-size checks cannot resolve this. The experiment author verified the revisions. The reviewers did not assess the later results.

## 2b. Gemini Neon post-implementation second opinion

**Verdict.** The concept-link gain is credible. The initial reviewer packet lacked complete duel and blend evidence. Treat the learned projection and the multi-model Owner as conditional candidates.

| ID | Finding | Author's disposition and evidence |
|---|---|---|
| 2b1 | High. The preliminary report lacked several promised cells. | The [complete games](strategy-games.json) and [compulsory openings](pressure.json) now include the promised controls. |
| 2b2 | High. Two partners influenced selection. | Labeled both development partners. A [Cohere duel](cohere-duels.json) used a third partner outside selection. |
| 2b3 | High. The projection may fit the 100-word Cultural Codes deck. | The additional effect shrank on held-out card words, with fewer training examples. This suggests deck dependence. It does not establish memorization. Show the original opening overlap, uncertainty on both other sources, and the 0/2,250 complete Connector boards supported by the actual binary. |
| 2b4 | High. Thresholds, count preferences, shortlist size, game state and casing differ. | Report the whole policy. The [scale, pass and count controls](sensitivity-games.json) include the Fun Index and clue count distribution. The main report describes casing and the BGE regression. |
| 2b5 | Medium. Precomputation, late filtering and ordered recursion. | [Measured precomputation and storage](fixed-speed.json) separately. Tested earlier filtering. The exact recursion covers up to four picks and nine friendly cards. |
| 2b6 | Medium. The compact replay omits score pressure and originally clustered only by opening. | The code defaults to dynamic aggression and no noise. There are no matching per-team scores. Keep this a replay, report the failed neutral constraint and add family intervals. |
| 2b7 | Low to medium. Small validation and split issues. | The pressure replay sorts numeric chunks and separates stopped intended hits from ranked recall. Reject ambiguous duel fallback counts. The revised forms avoid confirmation boards. Strict relation grouping changed recall by at most 0.065 points. |

Both reviewers raised selection dependence, missing evidence in the preliminary packet, timing scope and passing thresholds. The pilot has no human results. Neither reviewer verified changes made after their own pass.
