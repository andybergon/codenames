# Reproduce the English strategy study

Use an isolated checkout with the same private cache. These scripts replace local experimental outputs. Use a single checkout per run with distinct command outputs and at most six simultaneous workers. All offsets are zero-based, while reported board IDs start at one. Everything in this guide is offline after acquiring the pinned inputs.

## 1. Inputs

Use the [original term preparation](reproduce.md#1-prepare-and-validate-the-term-list), the [cloud comparison](cloud.md#4-reproduction) and the [dimensions study](dimensions.md). This run reused the existing English banks. Recreating missing provider banks is a separate, potentially paid operation. Do not fetch them as a side effect of verification. No token, private dataset row, fitted coefficient file or model binary belongs in Git.

* Node 26.15.1, Python 3.12.13, NumPy 2.5.5 and SciPy 1.18.1. Raw Cultural Codes, Connector, Strategy and Structure, and CodeNamesAgent revisions come from [the pinned loader](../../../scripts/human-embedding-benchmark.mjs). No demographic columns are used. Player IDs are absent from the prepared turn records.
* The 31,294 shared terms must match the [term and model hashes](public-boards.json). The first 30,000 are the ordered clue bank. Inputs include the local BGE-small, MPNet and MiniLM vectors, EmbeddingGemma 2, Gemini Embedding 2 at 768 and 3,072 dimensions, cached Voyage 4 Large 1,024 expanded and Cohere Embed v4 1,536. Cohere covers the common bank and uppercase Core forms, with older partial fixture coverage. Never fill a missing similarity with a different model.
* The [Google pack preparation](../../cloud-play.md) supplies the original private `.cache/play-packs/google.bin` for direct Gemini decisions, the binary comparison and the paired exercise. The word association features use the project's pinned `.cache/nltk_data/corpora/wordnet.zip`.
* Place [ConceptNet 5.7](https://s3.amazonaws.com/conceptnet/downloads/2019/edges/conceptnet-assertions-5.7.0.csv.gz) at `$D/conceptnet.gz`, the [Edinburgh JSON](https://raw.githubusercontent.com/dariusk/ea-thesaurus/36c4bb066ba270a2b207c1938b24be3b7348722b/ea-thesaurus.json) at `$D/edinburgh.json`, and the [USF norms](https://raw.githubusercontent.com/teonbrooks/free_association/ae69057740258e9514f7fac9681976151b601e41/free/free_association.txt) at `$D/usf.txt`. The loader checks SHA-256 before building sparse rows. The USF file uses Latin-1. Confirm upstream terms before redistributing any derivatives.
* For the local language experiments use [the pinned MLX Qwen3 8B 4-bit checkpoint](https://huggingface.co/mlx-community/Qwen3-8B-4bit/tree/545dc4251c05440727734bcd94334791f6ab0192) in the default Hugging Face cache. The Apple silicon environment at `$D/mlx` used mlx-lm 0.32.2, mlx 0.33.0, transformers 5.27.1, numpy 2.5.5 and scipy 1.18.1. The board prompts use two opposite word orders. Directional likelihoods use an empty-cue prior and teacher forcing. The [screen](language-screen.json) keeps only aggregate scores.

```bash
S=scripts/association-study
E=.cache/embedding-experiments
D=.cache/strategy-study
PY=.cache/treats-study/env/bin/python
MLX="$D/mlx/bin/python"
mkdir -p "$D"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export TOKENIZERS_PARALLELISM=false HF_HUB_OFFLINE=1
```

## 2. Reproduce interpretation

The first three programs evaluate all visible cards. Target metrics exclude two GPT clue rows with a target missing from the public list and retain their valid guess records. None of the 7,703 Cultural Codes or 2,250 Connector turns is missing a target. The legacy `guessRecall` field uses the actual guess count retrospectively. For evidence at the intended number use [the additional guess analysis](other-guesses.json).

```bash
"$PY" "$S/score.py"
"$PY" "$S/compare-human.py"
"$PY" "$S/compare-human.py" --dimensions
"$PY" "$S/public_board.py"
"$PY" "$S/association_graph.py"
"$PY" "$S/public_features.py"
"$PY" "$S/interpretation.py"
"$PY" "$S/residual.py"
```

When the private score files are already available, skip model execution. The archived runs used the following commands. Changing batch size or model revision can affect likelihoods.

```bash
"$MLX" "$S/board_language.py" --phase preflight
"$MLX" "$S/board_language.py" --phase screen --orders 2
"$MLX" "$S/word_language.py" --phase preflight
"$MLX" "$S/word_language.py" --phase development
"$MLX" "$S/word_language.py" --phase all --batch 48
"$MLX" "$S/context-words.py" --phase screen --orders 2
"$MLX" "$S/other-guesses.py" --collect
```

Then run the comparators in order. The primary confirmation comparison uses a fixed split by approximate clue stem with exclusion of identical visible boards. The more demanding checks also exclude the original board, held-out card sets or related clue strings. The 25-way estimates reuse earlier development turns. A sensitivity analysis cannot turn those into new data.

```bash
"$PY" "$S/interpretation.py" --lm
"$PY" "$S/validate-interpretation.py"
"$PY" "$S/generalization.py"
"$PY" "$S/combination.py"
"$PY" "$S/strict-families.py"
"$PY" "$S/byte-check.py"
"$PY" "$S/language-screen.py"
"$PY" "$S/other-guesses.py"
"$PY" "$S/pairs.py"
"$PY" "$S/history.py"
"$PY" "$S/replay-guesses.py"
"$PY" "$S/owner_tables.py"
"$PY" "$S/graph-pack.py"
"$PY" "$S/compact-study.py"
```

The compact bank starts with `TRINT801` so the production v1 loader rejects it. A cache miss is replayed with the original provider row, with the original centering and no graph bonus. The Node checker gives only sorted display words, the clue and number to each guesser. It compares all four ordered-prefix hashes across all 7,703 turns. It never uses live provider credentials.

## 3. Reproduce game selection and confirmation

Start with the precomputed Voyage and Cohere caches. Each experimental index must contain the same 30,000 clues, in the same order. Keep the generated indexes outside `public`. The symlinks below refer to immutable private vector caches in a new run directory. The older cohort used only Voyage in full games.

```bash
for pair in voyage:voyage-4-large-1024-expanded cohere:cohere-embed-v4-1536; do
  label=${pair%%:*}
  bank=${pair#*:}
  mkdir -p "$D/$label"
  cp "$E/$bank/terms.json" "$E/$bank/vector-metadata.json" "$D/$label/"
  ln -s "$PWD/$E/$bank/vectors" "$D/$label/vectors"
  node scripts/finalize-embedding-candidate.mjs --experiment-dir "$D/$label" --candidates 30000
done
node "$S/listener-search-smoke.mjs"
node scripts/benchmark-statistics-smoke.mjs
node scripts/benchmark-play-policy.mjs --comparison-only --split custom --board-offset 5200 --boards 2 --operative-model gemini2 --output "$D/pre1.json"
node scripts/benchmark-play-policy.mjs --comparison-only --split custom --board-offset 5200 --boards 1 --model gemini2 --index-dir "$E/gemini2/index" --output "$D/gemini2-cal.json"
node scripts/derive-similarity-calibration.mjs --reference "$D/pre1.json" --candidate "$D/gemini2-cal.json" --output "$D/gemini2-scale.json"
```

The earlier `games.sh candidate` steps provide Gemma and the BGE plus L12 transform. The [screen archive](strategy-screens.json) specifies every owner and listener cell, including which ones were eliminated early. Run `strategy-games.py` with `--stage matrix`, `--stage screen` or `--stage development` and the corresponding `--owners` and `--listeners` lists. To replay exactly the archived cells, from the repository root run the following Bash commands. Regenerated code or configuration fingerprints can differ from historical screening fingerprints when only provenance checks were added before the freeze.

```bash
for stage in matrix screen development; do
  while read -r owner listeners; do
    "$PY" "$S/strategy-games.py" --stage "$stage" --owners "$owner" --listeners $listeners
  done < <(jq -r --arg stage "$stage" '.[$stage] | to_entries[] | [.key, (.value | keys[])] | join(" ")' docs/evaluations/association-study/strategy-screens.json)
done
node "$S/summarize-strategies.mjs" --screen
```

The [frozen protocol](strategy-protocol.json) defines the primary comparison. Use revision `da4a150` to recreate the original simulation artifacts below. The scripts reject mismatched board keys, controls, behavior fingerprints and hash drift. The additional BGE duel was a post-review stress test.

```bash
"$PY" "$S/strategy-games.py" --stage confirmation --owners bge-small four --listeners mpnet-base voyage-4-large same gemma2 minilm-l6
"$PY" "$S/strategy-games.py" --stage confirmation --owners blend-minilm-l12 three local-gemma --listeners mpnet-base voyage-4-large
"$PY" "$S/strategy-games.py" --stage duel --owners four --listeners mpnet-base voyage-4-large same
node "$S/summarize-strategies.mjs"
node "$S/budget-openings.mjs"
"$PY" "$S/pressure.py"
node "$S/owner-speed.mjs"
node "$S/owner-pack.mjs"
node "$S/owner-pack-smoke.mjs"
```

The first command runs with each Owner on both sides. The duel uses the candidate on one side at a time. Neither stage consumes reserved test offsets. Compare native, matched and compulsory guesses only within their own experiment. Opening vocabulary caps exclude words beyond a prefix without changing the model or the centering mean.

### 3a. Sensitivity checks after independent review

Use the adapter and configuration from `de744b6` for the simulations in this section. The aggregation scripts from the latest study can read stored game files from all stages. Preserve the private cache when moving between study revisions. The initial protocol versions intentionally differ, so a newer adapter will fail the old fingerprint check.

The [second protocol](sensitivity-protocol.json) pins the code and banks for fresh comparisons. The optional `--partner-policy` switch activates a fixed English Core BGE table for BGE turns. Its native mode must match normal gameplay exactly. Matched mode adjusts the cross-model guesser's scores using the same sample and scale calculation as the calibration utility. Compulsory mode takes the highest remaining score until the declared number, first error or game end. The experiment runner verifies the frozen hashes before and after each run. Each batch is private and can be resumed.

```bash
node scripts/scoring-bounds-smoke.mjs
node scripts/benchmark-statistics-smoke.mjs
node "$S/fixed-speed.mjs"
ALLOW_REMOTE_MODELS=0 node scripts/benchmark-play-policy.mjs --comparison-only --split custom \
  --board-offset 7600 --boards 8 --operative-model mpnet-base --output "$D/parity-live.json"
"$PY" "$S/sensitivity.py" preflight
"$PY" "$S/sensitivity.py" pace transfer duel
node "$S/summarize-sensitivity.mjs" preflight screen
"$PY" "$S/sensitivity.py" paceConfirmation
node "$S/summarize-sensitivity.mjs" transfer duel confirmation
```

The timing run requires the saved first 128 original openings and the byte table. It compares all four selectors on every board, verifies the original opening choices against the game records, and checks full BGE suggestions on 16 partial boards with prior clues. Its load timings exclude the common BGE index and board embeddings. Run without simultaneous simulation work. The summarizer is available starting at `c95c91f`. For an isolated reproduction on the preceding revision, copy `scripts/association-study/summarize-{sensitivity,strategies}.mjs` from that commit into the disposable study checkout before running these commands.

### 3b. Known-partner strategy

Use `c95c91f` for the [BGE protocol](partner-protocol.json) and its private table. Keep the 30k control and its original manifest present for the vocabulary stage. The first run compares five candidates on both native cached BGE and fresh Node embeddings. The screen selects exactly one by the frozen criteria. The other modes evaluate standard variation and a different embedding family.

```bash
node "$S/partner-table.mjs"
node "$S/partner-smoke.mjs" --private
"$PY" "$S/sensitivity.py" --known preflight screen
node "$S/summarize-partner.mjs" screen
"$PY" "$S/sensitivity.py" --known confirmation duel stress
node "$S/summarize-partner.mjs" final
```

### 3c. Five vocabulary sizes

Use the [pinned adapters](vocabulary-protocol.json) from `c17711a` with the latest reporting scripts. The table builder checks all 12 million entries in the existing 30k control against the corresponding part of the 100k table. It leaves the control untouched. The other sizes have separate private tables. The ordinary 100k control scores live. Its first harness run incorrectly described it as precomputed. The metadata was corrected and all preflights were rerun before the main games. Where present, the earlier local preflight files are checked for identical outcomes.

```bash
node "$S/partner-table.mjs" --tiers
for size in 3000 10000 20000 30000 100000; do
  "$PY" "$S/sensitivity.py" --tier "$size" preflight
done
node "$S/summarize-vocabulary.mjs" preflight
for size in 3000 10000 20000 30000 100000; do
  "$PY" "$S/sensitivity.py" --tier "$size" --workers 4 confirmation
done
node "$S/summarize-vocabulary.mjs" confirmation
```

### 3d. Portable clue interpretation

Return to the latest study scripts. The directional runs use a cached local Qwen3 checkpoint and fixed English prompts. The per-word model scores and the graph inputs stay in the private cache. The independent grade screen failed its threshold. Only the preflight and development rows were scored for that screen.

```bash
export HF_HUB_OFFLINE=1
"$MLX" "$S/association-tokens.py" --prompt free --preflight
"$MLX" "$S/association-tokens.py" --prompt free --batch 96
"$MLX" "$S/association-tokens.py" --prompt link --batch 96 --preflight
"$MLX" "$S/association-tokens.py" --prompt link --batch 96
"$PY" "$S/mobile_associations.py"
"$PY" "$S/mobile-pack.py"
"$PY" "$S/unknown-clues.py"
"$MLX" "$S/grade-pair.py" preflight
"$MLX" "$S/grade-pair.py" development
"$PY" "$S/grade-evaluate.py"
node "$S/interpret-openings.mjs"
"$PY" "$S/interpret-openings.py"
```

The last pair of commands needs the vocabulary stage's 30k results. It applies the four-model search to the same 512 boards and tests all four policies against a guesser fit on other first picks. The public ranker receives only a clue and the remaining words.

### 3e. Try the methods offline

The private exercises embed their own inputs. The first uses compiled score tables. The second runs the live BGE algorithm and two planners in a worker. It keeps only one hand's prepared rows. Browser tests reject remote requests. They cover Chromium and WebKit with five viewport sizes and simulated touch. Run the Node timing script separately on an otherwise idle machine.

```bash
node "$S/build-mobile.mjs"
node "$S/mobile-smoke.mjs"
node "$S/build-practice.mjs"
node "$S/practice-smoke.mjs"
node "$S/practice-speed.mjs"
node "$S/vocabulary-speed.mjs"
```

Open `.cache/strategy-study/mobile/compare.html` to test a clue or `.cache/strategy-study/partner/compare.html` to edit the Owner's hand. Keep them private. The comparison pages contain real indexes or fitted orders, require no server and never change the game settings.

### 3f. Replay guess and pass decisions

The [decision protocol](decision-protocol.json) predates the new calibration results. Build the original Google pack, compact research reader and mobile assets first. The current mobile pack script also writes `decision.bin`. The two excluded partitions in each inner fit keep both the outer test rows and each calibration row out of fitting. The inner and outer splits are by clue family and initial board. The actual one-fit table uses the earlier, less strict training split and the development partition for both activity thresholds.

```bash
"$PY" "$S/decision_policy.py"
"$PY" "$S/decision-scores.py"
"$PY" "$S/evaluate-decisions.py"
node "$S/build-decisions.mjs"
node "$S/decision-smoke.mjs"
```

Open `.cache/strategy-study/mobile/decide.html` for the private exercise. Only the serving simulation replays uncached embeddings. The standalone file has no fallback outside its vocabulary or the Core deck.

### 3g. Test the frozen methods on more human clues

Use the [pinned research archive](https://github.com/hawkrobe/lexical-search-and-pragmatics/tree/8d824794d623adf4dd19cbff13d987d539b19c5e) and the [fixed protocol](transfer-clues-protocol.json). Only the first command needs public network access. It verifies source blob hashes, keeps word lists and counts in the private cache, and drops participant fields. Keep source records, SWOW strengths, model parameters and their derivatives private. The remaining steps reuse Gemma, Qwen, the original training features and the original local dictionary and graphs. Never request additional hosted rows.

```bash
umask 077
"$PY" "$S/transfer_inputs.py"
"$PY" "$S/transfer-extend.py" graphs
"$PY" "$S/transfer-extend.py" gemma
"$MLX" "$S/transfer-extend.py" qwen
"$PY" "$S/transfer_models.py"
"$PY" "$S/transfer-clues.py"
```

Gemma adds 40 queries. Qwen uses the expanded inventory of 31,334 words and 388 potential cards with the original 30k completion vocabulary. The script rechecks the old graph features on shared pairs and scores the two experiments a second time with reversed board and row order. The original methods must reproduce published recall on all three earlier fixtures. The 25 crossed fits and original one-fit trial differ in their training data. All model fits use Cultural Codes only.

The source analysis excludes listeners below 10% exact pairs. One person scored exactly 24/240. Keeping them gives 32 listeners, while the comment in the analysis lists 31. Both first-agreement figures are reported. Eight prompts could not be matched by exact normalized clue and pair. We keep them for target scoring only. No person, demographic field, raw prompt or answer log enters the aggregate output.

### 3h. Try the 12 MB table

Use the [frozen follow-up test](portable-protocol.json) after sections 3f and 3g. It leaves the original files intact. The scorer reconstructs the original replay, including the original ordering on cache misses, and requires identical aggregate results before comparing the two strategies.

```bash
"$PY" "$S/portable_score.py"
"$PY" "$S/evaluate-portable.py"
node "$S/build-decisions.mjs" --norms
node "$S/decision-smoke.mjs" --norms
node "$S/portable-owner.mjs"
"$PY" "$S/portable-openings.py"
node "$S/decision-examples.mjs" --examples
```

Open `.cache/strategy-study/mobile/norms/decide.html` to try the strongest compact guesser. It has no network access. The Owner screen uses board IDs 13001 to 13512, the legality-first four-model control and the same shortlist in every comparison. The fifth opinion uses the new byte scores with one fifth of the utility weight and the same Vet veto. The future-turn estimate values disjoint target groups, discounting the remaining savings by 0.65. The exported JSON contains aggregates only. The [screen](portable-openings.json) rejected all three alternatives.

### 3i. Stress-test guessers in competitive games

The [game protocol](guesser-games-protocol.json) fixes the two clue givers, direct BGE server control, direct Gemini, compact guesser, private pack hashes, server implementation and game rules. This is separate from changing the clue-giving method. The harness forces both human-clue guessers to interpret simulated clues. Nothing sends a real player request.

```bash
set -e
node "$S/guesser-games.mjs" preflight
node "$S/summarize-guesser-games.mjs" --preflight
for id in 0 1 2 3 4 5; do
  node "$S/guesser-games.mjs" "$id"
done
node "$S/summarize-guesser-games.mjs"
node "$S/decision-examples.mjs" --timing
node "$S/strategy-chart.mjs"
node "$S/chart-smoke.mjs"
```

The six partitions can run concurrently. Run all of them after preflight. Preflight checks 24 regular and accelerated BGE analyses for exact agreement, then repeats one game per configuration and checks the full action digest. Ordinary games use board IDs 14001 to 14512. Head-to-head games reverse the guesser assignment on boards 14601 to 15112. The harness rejects any clue outside the 30k bank and any method that needs a fallback clue. All scoring uses the same game state and the original forced-progress rule after two passes. Only scores from already revealed play reach the dynamic server thresholds. The compact guesser takes only a clue, word list and count.

Run the timing command on an idle machine. It uses 512 seeded sets of 25 cards and unrelated two-card clues to time only the first pick or pass. Both readers warm up on all queries, alternate order and repeat each decision eight times. The chart uses the full-game aggregates and the four hand-written cases from section 3h.

Try a constructed case from the chart on the two readers without a hosted request. This command prints a single comparison. It never writes the supplied board to the public example file.

```bash
echo '{"clue":"apple","number":2,"words":["MAPLE","PIE","ORANGE","BERRY","KIWI","ROBOT","MOON","SHARK","KING"]}' | node "$S/decision-examples.mjs"
```

## 4. Offline pilot

### 4a. Write clues for both bots

After building the table in section 3h, use the same local pack and pinned code as in 3i. The preparation step builds a versioned set of private predictions. The rendering step creates the standalone file. Neither step needs a server.

```bash
node "$S/build-clue-trial.mjs" --prepare
node "$S/build-clue-trial.mjs" --render
node "$S/clue-trial-smoke.mjs"
```

Open `.cache/strategy-study/clue-trial/compare.html`. The 8.99 MB file supports one to nine intended targets on 12 fixed English Core opening boards. The seeds run from 15201 to 15212 in order, without checking the output of either bot to select boards. Each side starts from the same public 9-to-8 score. All 25 words compete, sorted independently of roles. Each model sees only the words, count and clue. The opening scores inform Gemini's threshold. The compact guesser uses its original fixed thresholds. No bonus or forced guesses. After the user finishes, the file applies both decisions to the key and stops at the first incorrect pick, a pass or the declared number.

For each legal board and clue pair, each method uses nine bytes to store its nine highest words and how many picks it planned at every possible count. The builder checks every count against the original reader, including order and passing, and samples reversed public inputs on each board. It verified 6,456,492 decisions over 358,694 legal pairs. These are storage and implementation checks, excluded from game and human evidence totals. The regular English Play legality filter blocks in-bank conflicts. A clue outside the bank can be recorded as uncovered, without a legality or accuracy judgment. Only scored clues contribute to target recall and hit counts.

**Save my clues** exports just the file version and ordered responses. The optional local check below validates the targets, version and clues and recomputes both bots' decisions from the original sources. It rejects altered fields and invalid targets. It cannot verify who wrote the clues or whether the participant had seen a board before.

```bash
node "$S/build-clue-trial.mjs" --score /path/to/treats-my-clues.json
```

The smoke test writes only synthetic exports under the ignored cache. At 320×568, 360×800, 390×844, 768×1024 and 1280×820, Chromium and WebKit covered early finish, 12 boards, invalid and missing words, skips, backtracking, keyboard focus, touch input, clearing, reload and rescoring. Every aggregate matched a fresh calculation. WebKit's offline flag also blocked local file reloads. The test disabled that flag only for WebKit reloads while keeping HTTP and HTTPS blocked. Neither engine sent a web request. These checks do not measure a physical phone.

### 4b. Guess from two clue givers

After building the tables and the benchmark board-vector cache, run these from the root.

```bash
node "$S/blind-trial.mjs"
node "$S/blind-smoke.mjs"
```

Open exactly one `.cache/strategy-study/blind/form-A.html` or `form-B.html` per player in a browser. Use the other form with a different player. Responses stay on that device until the participant chooses to share a saved JSON file. Keep `answer-key.json` separate. Synthetic test responses are labeled as such. Score a returned file with `node scripts/association-study/blind-trial.mjs /path/to/response.json`.

Each form uses the same sixteen person-independent synthetic situations from IDs 9001 through 9016. The first eight seeds have 25 cards, the next four have 16, and the last four have eight. Later situations remove cards in layout order to fixed role quotas without inventing a prior clue history. The actual order is shuffled deterministically across forms. Every situation keeps the clue and number naturally selected by each Owner. The method assignment is balanced within size. Versioning covers both forms. The test scorer enforces a valid version, order, IDs, count and unique public picks. An empty list means pass. Neither form contains the scoring key.

Two quick examples use the same local experiment files. The guesser rejects unknown cards, unknown clues without a saved embedding, hidden fields and duplicate words. The Owner accepts the separate private key.

```bash
echo '{"clue":"apple","number":2,"words":["MAPLE","PIE","ORANGE","BERRY","KIWI","ROBOT","MOON","SHARK","KING"]}' | node "$S/try-strategy.mjs" guess
echo '{"vet":"SPIDER","friendly":["MOON","SATELLITE"],"neutral":["MOUSE","STAR"],"enemy":["SHIP","RING"]}' | node "$S/try-strategy.mjs" give
```
