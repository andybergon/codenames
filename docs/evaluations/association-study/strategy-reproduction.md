# Reproduce the English strategy study

Use an isolated checkout with the same private cache. These scripts replace local experimental outputs. Use a single checkout per run with distinct command outputs and at most six simultaneous workers. All offsets are zero-based, while reported board IDs start at one. Everything in this guide is offline after acquiring the pinned inputs.

## 1. Inputs

Use the [original term preparation](reproduce.md#1-prepare-and-validate-the-term-list), the [cloud comparison](cloud.md#4-reproduction) and the [dimensions study](dimensions.md). This run reused the existing English banks. Recreating missing provider banks is a separate, potentially paid operation. Do not fetch them as a side effect of verification. No token, private dataset row, fitted coefficient file or model binary belongs in Git.

* Node 26.15.1, Python 3.12.13, NumPy 2.5.5 and SciPy 1.18.1. Raw Cultural Codes, Connector, Strategy and Structure, and CodeNamesAgent revisions come from [the pinned loader](../../../scripts/human-embedding-benchmark.mjs). No demographic columns are used. Player IDs are absent from the prepared turn records.
* The 31,294 shared terms must match the [term and model hashes](public-boards.json). The first 30,000 are the ordered clue bank. Inputs include the local BGE-small, MPNet and MiniLM vectors, EmbeddingGemma 2, Gemini Embedding 2 at 768 and 3,072 dimensions, cached Voyage 4 Large 1,024 expanded and Cohere Embed v4 1,536. Cohere covers the common bank and uppercase Core forms, with older partial fixture coverage. Never fill a missing similarity with a different model.
* The [Google pack preparation](../../cloud-play.md) supplies the original private `.cache/play-packs/google.bin`. It is only needed for the binary comparison. The word association features use the project's pinned `.cache/nltk_data/corpora/wordnet.zip`.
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

The [second protocol](sensitivity-protocol.json) pins the code and banks for fresh comparisons. The optional `--partner-policy` switch activates a fixed English Core BGE table for BGE turns. Its native mode must match normal gameplay exactly. Matched mode adjusts the cross-model guesser's scores using the same sample and scale calculation as the calibration utility. Compulsory mode takes the highest remaining score until the declared number, first error or game end. The experiment runner verifies the frozen hashes before and after each run. Each batch is private and can be resumed.

```bash
node scripts/scoring-bounds-smoke.mjs
node scripts/benchmark-statistics-smoke.mjs
node "$S/fixed-speed.mjs"
"$PY" "$S/sensitivity.py" preflight
"$PY" "$S/sensitivity.py" pace transfer duel
```

The timing run requires the saved first 128 original openings and the byte table. It compares all four selectors on every board, verifies the original opening choices against the game records, and checks full BGE suggestions on 16 partial boards with prior clues. Its load timings exclude the common BGE index and board embeddings. Run without simultaneous simulation work.

## 4. Offline pilot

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
