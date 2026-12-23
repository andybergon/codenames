# Reproduce the Italian clue quality study

[Results](../../../docs/evaluations/language-study/italian-quality/README.md) · [Study design](../../../docs/evaluations/language-study/italian-quality/protocol.json) · [Selection and controls](../../../docs/evaluations/language-study/italian-quality/method.json) · [Original comparison](../italian-plus/README.md)

## 1. What changes

The clue giver (Owner) can search the same ordered 30,000 words as the earlier experiment. The only adjustable data are the Owner's links from the final 20,000 words to the same 800 cards. The first 10,000 rows, the complete guesser, word order, legality, spelling adjustment and passing rules are fixed. The app at `2bf27f3` offered searches of 3,000 or 10,000 clues. The current default is 30,000.

- [Uniform control](uniform.py) predicts the production meaning scores from direct similarities and the cards' associated words. The published guesser already contains grades and translations on the first 10k rows. Using it to predict similar scores on those rows gives an unfair validation advantage. Reconstruct the ungraded input for all rows first. The model learns from the 9,200 non-card prefix words and validates on the last 1,000 before refitting. No games enter the fit.
- [Lexical evidence](lexicon.py) asks Terra about words in isolation. One pass produces English glosses, Italian associates and familiarity. A separate pass grades 11 candidate links plus a shuffled weak control per word. The control grade stays out of scoring. [Counterbalancing](counterbalance.py) moves every option for 1,600 randomly sampled words. Its results are diagnostic.
- [Features](evidence.py) score translated glosses with cached BGE-small, multilingual MiniLM and multilingual E5. They also compare Italian responses to each card and its response list. Reverse scores reuse the cached EmbeddingGemma 2 and MPNet vectors. Each encoder uses its prefix mean. Missing translations and response lists contribute no independent confirmation.
- [Scoring rules](scoring.py) compare five combinations of those signals. The bilingual variant also tests English free associations between exact translations. Controls isolate grades, glosses, statistical transfer and a restriction that can only lower existing scores. [Packing](pack.py) retains 16 ordered, quantized card IDs per word. It preserves room for high direct scores that need an explicit veto.
- [The ordinary Owner](sparse.mjs) uses the application decoder on two additional chunks. Its warning is at least the previous warning. [Guided Four](binding.mjs) can use revised scores to support friendly cards. For other cards it uses the larger of the old and new values before the monotone transform. Plain Four has no such term and serves as a negative control. The historical sources are hash-checked and remain unchanged on disk.

## 2. Private inputs

For private replay, first [recreate the historical study](../italian-plus/README.md#recreate-the-historical-study). Its pinned inputs include the pre-cache game code. The public verification command in section 8 runs in the current repository without that setup.

Use the repository root, Node with synchronous module hooks, Python 3.12 and the packages from the [prior harness](../italian-plus/README.md), including scikit-learn 1.10.0. Use the private source matrices in `.cache/treats-language/{it,italian-plus}`, the verified board vector cache, cached q8 weights in `.cache/huggingface` and the existing, hash-checked English research file `.cache/strategy-study/external/r123.csv`. The script [encode.mjs](encode.mjs) disables downloads and uses one lightweight encoder per process.

```sh
q=scripts/language-study/italian-quality
export PYTHONPATH="$q:scripts/language-study/italian-plus:scripts/language-study"
if [ -d .cache/treats-language/italian-plus/extra ]; then
  export PYTHONPATH="$PYTHONPATH:.cache/treats-language/italian-plus/extra"
fi
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
export PYTHONDONTWRITEBYTECODE=1 HF_HUB_OFFLINE=1
```

All inputs, generated words, ratings, orders, tables, predictions and individual game records stay in `.cache/treats-language/italian-quality`. Only code, protocols, hashes and aggregates belong in the repository. The historical player surveys remain reserved. Running these scripts in the reconstructed study checkout leaves production files unchanged.

### 2a. Verify and replay the evidence

These commands read existing model answers. Run with the pinned CLI in PATH. Replay does not need to contact a model.

```sh
node "$q/splits.mjs"
node "$q/prepare.mjs" identity
python3 "$q/lexicon.py" columns
python3 "$q/uniform.py"
python3 "$q/pack.py"
python3 "$q/evidence.py" rating
python3 "$q/counterbalance.py"
python3 "$q/evidence.py" meaning
for key in bge mini e5; do
  node "$q/encode.mjs" "$key" prefix
  node "$q/encode.mjs" "$key" extra
done
python3 "$q/evidence.py" grid
python3 "$q/scoring.py" --materialize
python3 -m unittest discover -s "$q"
```

The only subscription entry points are explicitly marked `--collect`. For an authorized fresh collection, run `lexicon.py plan`, then `lexicon.py probe KIND` and `lexicon.py batch KIND` with that flag for both `rating` and `meaning`. `--start` and `--stop` select non-overlapping zero-based batches. The counterbalance and jury scripts require their own flag. All responses are keyed by request content. Review failed or pending dispatches before continuing. Never silently retry a failed request, bypass the allowance checks, change the reader or use a paid key. A regenerated model answer is a different study.

### 2b. Select on development boards

```sh
python3 "$q/jobs.py" dev open --banks identity uniform --arms control wide Identity fourWide guidedOld guideIdentity Uniform guideUniform
python3 "$q/jobs.py" dev games --banks identity uniform --arms control wide Identity Uniform guidedOld
for mode in scores legacy mixed four guided padova; do
  node "$q/parity.mjs" "$mode" identity
done
python3 "$q/selection.py" screen
python3 "$q/jury.py" dev --plan
python3 "$q/jury.py" dev
python3 "$q/selection.py" freeze
```

The [selection rule](selection.py) uses 160 openings and 48 full games per partner with two outside embeddings and the existing bot. The three finalists also receive 40 blind openings. The pilot and confirmation sets use different boards. M3 is excluded from selection. The two blind readers appear in both stages, so confirmation measures new boards with known readers.

## 3. Test the frozen strategies

```sh
bank=$(python3 -c 'from quality_common import DOC,load; print(load(DOC/"freeze.json")["bank"])')
for mode in scores mixed four guided padova; do
  node "$q/parity.mjs" "$mode" "$bank"
done
python3 "$q/jobs.py" test blind
python3 "$q/jury.py" test --plan
python3 "$q/jury.py" test
python3 "$q/summarize.py" blind
python3 "$q/validation.py"
python3 "$q/jobs.py" test open
python3 "$q/summarize.py" openings
for part in games duels replication; do
  python3 "$q/jobs.py" test "$part"
  python3 "$q/summarize.py" "$part"
done
python3 "$q/summarize.py" audit
python3 "$q/verify.py"
node "$q/timing.mjs"
```

[The public panel](jury.py) sends just the clue, count and shuffled visible words. The same public request gets the same answer across policies even if the private targets differ. A single batch cannot contain two versions of one board. Normal openings use the chosen clue and count. The pair test restricts the proposal to two. The extra-word test also blocks the prefix before shortlisting, retaining all original word IDs. Missing proposals or invalid responses earn zero on the assigned board.

[Full games](simulate.mjs) use the ordinary bot's dynamic pass thresholds or an outside reader that takes the declared guesses until an error. Each duel swaps the two strategies' colors. [Intervals](statistics_it.py) keep both colors and all included readers together when resampling a board. Each primary interval has 97.5% coverage to account for the two primary contrasts. Other intervals are descriptive at 95%.

[Verification](verify.py) reconstructs outside guesses from public card columns, scores both primary outcomes from cached public answers, and checks winners and aggregate denominators. [Timing](timing.mjs) uses the application scorer with an already loaded index. It excludes network and model startup. The revised adapter keeps the old table for the warning floor. The two 640,000-byte tables therefore both count toward its footprint.

## 4. Separate word choice from target choice

The [exposure check](exposure.py) counts how many different extra words each strategy actually used. It also splits word IDs into four bands of 5,000 to show whether the changes reach the end of the vocabulary.

The [fixed-target diagnostic](fixed_pairs.py) reuses the 512 embedding opening boards. The 10k baseline chooses two intended cards. Both extensions must use the extra words to describe **those same two cards**. The seven other friendly cards become neutral distractors during clue selection. The guesser still sees the same 25 words. The main denominator for this diagnostic is every board where the 10k strategy offered a pair. A missing new clue counts as a failure. The subset on which both extensions find a clue is descriptive. These checks do not affect selection or the primary conclusions.

```sh
python3 "$q/fixed_pairs.py" dev
python3 "$q/fixed_pairs.py" test
python3 "$q/exposure.py"
```

## 5. Check the development alternatives and a fallback

[Additional games](supplement.py) use the same runner, color pairing and board ranges as the main study. The [coverage sensitivity plan](../../../docs/evaluations/language-study/italian-quality/sensitivity-plan.json) pins the remaining scoring tables. The [meanings-only plan](../../../docs/evaluations/language-study/italian-quality/gloss-plan.json) specifies three more duels on each of the two board sets. Previously scored baselines do not count as additional games. Neither experiment requests more model answers.

The [fixed-pair fallback](fallback.py) addresses a gap observed in the initial fixed-pair check. When the revised strategy finds no clue, try the old scores for the same two targets. The runner first reproduces the initial 512 board comparison. It then uses [1,024 separate boards](../../../docs/evaluations/language-study/italian-quality/fallback-plan.json) to test this one rule. It checks every word set against all previous seed numbers. Missing offers score zero. This targeted search differs from normal games, where the bot can choose any pair.

```sh
python3 "$q/supplement.py" plan
python3 "$q/supplement.py" run --workers 2
python3 "$q/supplement.py" summarize
python3 "$q/fallback.py" fresh
```

## 6. Repeat the blind comparison

[The repeat](repeat.py) addresses the borderline comparison with the 10k baseline. Its [plan](../../../docs/evaluations/language-study/italian-quality/repeat-plan.json) keeps these 240 boards separate. The runner reproduces 36 prior decisions and checks each new board against all earlier seeds before projection. It uses the original public request builder and deducts previous requests from the cap. The commands below work offline with cached responses. Only `repeat.py --collect` can dispatch a new batch.

```sh
python3 "$q/repeat.py" --check
python3 "$q/repeat.py" --plan
python3 "$q/repeat.py"
```

If a quota query fails before dispatch, wait for the worker process to exit and verify each cached response against the expected batch. Confirm there are no outstanding request markers. The runner reads existing responses and dispatches only unseen batches. A stop marker or unresolved request blocks dispatch.

## 7. Hold the two targets fixed for both blind readers

The [matched comparison](matched.py) gives Astra, Sol and the embedding readers the same fixed-target test. The [plan](../../../docs/evaluations/language-study/italian-quality/matched-plan.json) covers 224 new boards. Both clue givers must describe the 10k strategy's pair using only the extra words. The readers see only the clue, the number two and 25 shuffled public words. A missing clue or invalid guess scores zero. The first command checks the scoring against the original fixed-pair diagnostic.

```sh
python3 "$q/matched.py" --check
python3 "$q/matched.py" --plan
python3 "$q/matched.py"
```

Only `matched.py --collect` sends new batches. It checks all three earlier stages against the original 300-request allowance per reader. No request goes to a model for the fallback comparison. The script reuses the saved answer to the previous clue if the revised policy found none.

## 8. Check the report

[Results and decision](../../../docs/evaluations/language-study/italian-quality/README.md) · [Interactive comparison](../../../docs/evaluations/language-study/italian-quality/comparison.html)

Run the timing command after the simulations finish. It isolates each strategy in a separate Node process. For the three ordinary strategies it also requires the chosen clue, number and target IDs to match the application path on every timing board. The other timing results describe the simulator only.

```sh
node "$q/table-timing.mjs"
python3 "$q/chart.py"
python3 "$q/verify-public.py"
node "$q/check-chart.mjs"
python3 "$q/examples.py"
python3 "$q/records.py"
```

- [Aggregate checks](verify-public.py) use the standard library and the repository alone. [Chart checks](check-chart.mjs) require the project's Playwright Chromium installation. They run offline at four widths and verify the selectable samples, readers, matchups and strategy lists.
- The [example generator](examples.py) reads cached responses and writes `.cache/treats-language/italian-quality/italian-clue-examples.md`. It includes changes in both directions, ties and missing clues. The totals must agree with the aggregate results. Keep this file local.
- [Comparison records](records.py) require the `llm-benchmark` skill and update its repository ledger. All four records share a single request budget. Each record shows the study total. Do not add those totals together.
