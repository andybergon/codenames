# Language benchmark harness

[Results](../../docs/evaluations/language-study/README.md) · [English protocol and first Italian test](../../docs/evaluations/language-study/protocol.json) · [Second Italian test](../../docs/evaluations/language-study/owner-protocol.json)

Run commands at the repository root with the usual Node dependencies and Python 3.12 with NumPy and SciPy. A clean checkout can use the installed public table and read all aggregate results. The historical research requires private inputs. The app does not load the research scripts.

## Verify the public build

The [Italian precomputation study](../../docs/evaluations/italian-precompute/README.md) includes the verification commands for the optional spelling table, full-game replay, browser timings and the English BGE versus Four comparison. All timing scripts live in [precompute](precompute/).

```sh
python3 -m unittest discover -s scripts/language-study
python3 scripts/language-study/chart.py --check
npm run verify:italian-checks
node scripts/italian-support-smoke.mjs
npm test
```

With a built static preview running, `node scripts/language-study/italian-browser.mjs http://127.0.0.1:3535` checks the real local E5 pipeline in Chromium. It needs the pinned model and tokenizer in `.cache/huggingface` and uses the installed ONNX Runtime. It blocks other external traffic. It verifies a typed clue, on-demand hints, a smaller saved game, Train and the two 30k profiles on one fixed board. Switching the human between teams must change the opening from MERCANTILE 2 to PAGLIACCIO 3. Screenshots go to the ignored `.cache/treats-language/browser` folder.

`npm run benchmark:play:italian` and `npm run benchmark:play:italian-transfer` refresh the standard 100-board reports. The latter uses an English MiniLM guesser with passing. The experimental transfer games below force picks until the declared number or first miss. Compare each condition only with the same condition.

## Private evidence and resource limits

Keep requests, downloaded models, survey files, embedded words, response rows and private decision packs out of version control. The local study uses `.cache/treats-language/{en,it,requests}` and the existing association study fixtures. Preserve the request bank on resume. Never reuse an output whose request, settings or input digests differ. Never clear a failed-request marker to retry automatically.

**Use existing artifacts first.** The original vector, pivot, pair grading, likelihood and referee scripts document the historical inputs. They load models and can use many gigabytes. Do not start them on the personal Mac. For a missing large or uncertain input, use an approved hosted service matching the exact model and prompt within the task's budget. A different implementation, format or revision gets its own comparison. No large model is needed for routine scoring, verification or gameplay. Set a small BLAS thread count for array work and budget the peak across all processes. Run the lightweight Node game simulations with bounded concurrency.

### 1. Italian

1. The generator's `--vocabulary-only` mode uses the pinned Leipzig source. The first 800 terms are the deck, the first 10,000 match the ordered shards and all 30,000 share the E5 centering mean. A one-board benchmark creates the vector cache if needed. Its identity includes the manifest. The model revision, prefix and asset digests must match.
2. [Model revisions](italian-vectors.py) and [input checks](italian_evidence.py) identify the Italian and translated banks. The native mixture weights EmbeddingGemma 2 at 0.625 and multilingual MPNet at 0.375 after aligning scales with the non-deck portion of E5. The first table uses 72% native and 28% English translation in the bilingual score. It mixes 88% of that score with 12% of the generated-response embedding compared to the Italian card. Explicit associations add a frequency-adjusted bonus. The 24 strongest pairs can receive a penalty of up to 0.21 or a bonus of up to 0.03 from pair ratings.
3. [Link generation](italian-links.py) records the first-round ablations. The `--fusion` pass yields `clean`. [The extension](italian-extend.py) with argument `clean` uses the native mixture for 20,000 extra words and yields `clean30`. Terms and sparse links are the only public outputs. Experimental geometry checks also use [Italian word similarity files](https://github.com/nmrksic/eval-multilingual-simlex/tree/357851b264ca5c031c707a4f2b0acd9344aa287e/evaluation) kept privately. The [survey plan](../../docs/evaluations/language-study/italian-human-plan.json) identifies the survey file by digest. Only stimulus words reach the JS ranker.
4. [First-round selection](italian-development.py), [confirmation](italian-check.py) and [paired scoring](italian-results.py) compare against the original E5 engine. The first frozen source hashes refer to commit `7aec7b6`. That round failed its transfer test. Keep its confirmation data unchanged.
5. [Separate Owner generation](owner-tables.py) uses the cached inputs. Its `--joint` pass builds the joint variants and `--vet` adds the positive Vet penalty. `vetsure` combines 43% aligned EmbeddingGemma 2, 42% E5 and 15% of the guesser score divided by 1.70. With `a = clip((guesser − 0.15) / 0.135, 0, 1)`, target support is `1.53 × mixture + 0.08 × a − 0.20 × (1 − a)`. Each row stores the best 16 links, quantized after dividing by 1.28. [Runtime scoring](../../docs/clue-engine.md) applies separate warnings to hazardous cards.

[Round two](owner-study.py) takes explicit arm names for `open`, `games`, `measure` and `export`. [Position tests](owner-positions.mjs) use 135 partially revealed boards. [Confirmation](owner-confirm.py) separates `baseline`, `freeze`, `confirm` and `score`. It verifies input hashes, disjoint seed ranges, table identity and results by board, with 10,000 paired resamples. A 32-board batch is named by both policies, listener, depth, first board and count in that order. Existing chunks must validate before reuse. Writes use exclusive creation. Original selection and confirmation files are immutable. Use a new protocol and new seed ranges for a new selection.

The runtime pack for a confirmed version installs with `node scripts/generate-italian-data.mjs --install-associations`. The generator validates the selection, accepted result, hash, byte count and ordered vocabulary before copying. The normal generator preserves the table and refuses a vocabulary mismatch. After a table change, synchronize picker sizes, refresh both standard benchmarks and test again.

For the second round the published evidence uses repository-relative paths. Only seven absolute source names and the resulting reference digest changed. The original selection SHA-256 is `2386a5910ab5d8dd9a14372187264ffa5a4bc6e1e2f0ea320943bad73ec855c1`. The unmodified confirmation SHA-256 is `bed95ec7d8d355c3e0d15d7c01c269ac9eec21f5adb1f28e9fb7849be6440d4e`. Recompute the published result from saved batches using a relative entry point at the matching source revision.

```sh
PYTHONPATH=scripts/language-study python3 -c 'import runpy; runpy.run_path("scripts/language-study/owner-confirm.py")["summarize"]()'
```

#### 1a. Meaning and spelling

The [third round](../../docs/evaluations/language-study/meaning-protocol.json) keeps the 30,000-row guesser identical and checks one change to clue giving. [Table construction](semantic-tables.py) uses existing vector matrices, translations, generated Italian associates and pair ratings. The base, `--focus`, `--selective` and `--graded` passes write different variants. They do not start a model. Reuse the earlier development screens to select one table. The `weakEcho` count is a feature diagnostic, since the candidate also uses translation and spelling. Use a separate public-board test to evaluate interpretability.

The selected `semrich` variant starts from round-two support. It rewards translated and association agreement and discounts a spelling match only if the English translation and Italian response list both provide weak evidence. A direct response can shield a pair. It caps support at `1.26 × guesser score + 0.045` before quantization. No translation or pair rating runs in the app.

[The runner](meaning_study.py) exports `development`, then `freeze` pins a single selection and hashes. The `baseline` and `prior` stages measure E5 and the second version. These controls can run before selection without examining their scores. The `confirm` stage runs the selected variant and color swaps. The `score` stage verifies the manifests before computing paired rates. The size comparison uses the common 96 boards, including all guesses up to a miss or the declared number in transfer. Use the same board weights for every partner. The game phases accept `--workers` from 1 to 6. Keep total simultaneous jobs within the machine's memory budget.

The [blind follow-up](meaning_panel.py) runs only after the local tests pass. Its `--prepare` mode only creates missing public openings. With no flags it verifies stored responses, reconstructs the exact public requests, then checks scores against the aggregate. The separate `--live` mode is for the original subscription experiment. It requires the pinned CLI, included Pro capacity, an isolated response bank and a 35% subscription reserve. Every request has a completion or interruption record. Never repeat an interrupted request without evidence that it did not run. No private human data is sent in this panel.

[Human association check](meaning-human.py) compares both frozen Owners to E5. It sends only cue words to a [local script](meaning-human.mjs) that scores the legal deck with the actual quantized 10k index. The earlier guesser check uses a live E5 clue vector on all 62 cues. Here only the 44 in the Owner bank are available. This separate analysis never feeds the acceptance rule.

The [timing runner](italian-performance.mjs) accepts `--meaning` to alternate E5, split scores and the meaning filter over 64 openings twice. The original measurements live in [meaning-performance.json](../../docs/evaluations/language-study/meaning-performance.json). Do not combine separate timing runs.

The [3k app check](app-size.mjs) runs all three versions on the standard 100 boards, using dynamic passing. It validates existing manifests and result files and skips completed comparisons. Use cached board vectors and the original selection files. The 10k comparison uses the original E5 controls in `.cache/treats-language/it/base-{same,minilm-l6}.json`, the round-two reports from `868d2ef` and the two 10k benchmarks from `2bf27f3`. The current benchmarks use the 30k bot-pair profile. Run [app-results.py](app-results.py) to verify the selectors, assets, seeds and sizes before generating [app-comparison.json](../../docs/evaluations/language-study/app-comparison.json). Only the self-play reports preserve the individual game rows. The compact MiniLM reports support descriptive comparisons.

#### 1b. Blind Italian player test

The optional hidden links are `?mode=calibrate&round=italian-a-v1` and `?mode=calibrate&round=italian-b-v1`. Open a different form for each participant. Use one per person. The two forms compare the original 10k E5 clue giver with the confirmed 10k meaning filter on seeds 28001 through 28100. These boards are separate from model selection, game confirmation and the blind model panel. Both versions use the same shuffled cards and natural clue numbers. Consecutive groups of ten tasks have five of each version per form.

The [generator](italian-rounds.mjs) gives every card a new public ID based on its displayed position. Roles, model names, seeds and intended cards belong only in the matching answer key under `scripts/generated/calibration-answer-keys/`. Each form loads a single static file. Browser storage uses the standard format under a separate versioned key for each form. There is no remote calibration client on these links. Exporting downloads only that form. Imports must match its original definition. Keep all real response files private.

Run these checks without a model or private inputs.

```sh
node scripts/language-study/italian-rounds.mjs
node --test scripts/language-study/italian-rounds.test.mjs
npx playwright test tests/italian-trial.spec.js
```

Rebuilding with `--build` also requires the cached opening rows from `italian-openings.mjs` with arguments `e5 28001 100 10000` and `semrich 28001 100 10000`. The generator verifies the original input digests. It never replaces existing rounds. Any change to the tasks or answer keys requires new versioned IDs.

With one consented export of each form, use the [paired scorer](score-italian-rounds.mjs) in A, B order. It reads local files and prints only counts and aggregate rates. It stops counting correct picks at the first miss and also reports recall over the participant's entire requested list. A pass contributes zero. The ordinary `calibration:evaluate` tool can still score each file separately with the matching answer key.

```sh
node scripts/language-study/score-italian-rounds.mjs /path/to/answers-a.json /path/to/answers-b.json
```

#### 1c. Italian Four and the larger vocabulary

The [Italian comparison](italian-plus/README.md) tests three independent changes and every combination. Its private 30,000-clue index uses the published prefix and the same centering mean. The single-clue guesser uses the ordinary Play embedding path. The historical 62-cue association survey remains reserved for the original study.

#### 1d. Meaning checks for the extra Italian clues

The [20,000-word study](italian-quality/README.md) holds the 10k prefix, live guesser and hazard floors fixed. It compares normal play with a test that requires two targets and a word from the extra 20k. The study also tests how much the result changes when the Owner can only reduce old scores.

### 2. English

[The sampler](english.py) prepares family-separated public boards from the private fixtures. [The transport](play_cli.py) fingerprints the selector, CLI version, exact instruction, schema, input, effort and repeat index. Paid keys are absent. A cached answer must match the request and checksum. Live submission requires explicit research-mode invocation. The original 180-call cap per selector includes the probe, English tests and Italian screening. Never replay these calls to rebuild a report.

[Target scoring](english_scores.py) evaluates the declared number with no role information in the model input. [The follow-up](english-triples.py) checks 56 additional three-card clues. [Owner generation](english-owners.mjs), [public panel projection](english-panel.py) and [opening scoring](owner_scores.py) separate decisions from labels and hold the guesser fixed in each contrast. [Sensitivity checks](english-sensitivity.py) control for invalid answers, coverage and clue number. [Usage accounting](usage.py) verifies the original request bank. The open-ended language models see public words with no embeddings or shortlist. A warm local score and an end-to-end subscription response have different timing boundaries.

The [extra English controls](english-followup.py) compare the same 56 cases against frozen BGE, Gemini and Gemma vectors. The guarded BGE list comes from `english-local.mjs triples` on all 64 eligible openings. Scoring uses only the 56 also sent to the language models. The voting analysis reuses existing predictions without a second inference pass.

### 3. Reports

The [English and Italian strategy review](../../docs/evaluations/session-review/README.md) compares clue givers, guessers and bot pairs across the studies. Its [offline chart builder](session-review/build.py) reads pinned aggregates. The [verification script](session-review/verify.mjs) checks the saved HTML in Chromium and WebKit without starting a server.

[The study directory](../../docs/evaluations/language-study/) contains only protocols, hashes, aggregate scores and derived displays. `record.py` builds the benchmark ledger records for each selector and Italian comparison. `chart.py` embeds aggregate values in an offline HTML page. Use its `--check` option for validation without rewrites.

The final Italian filter record uses `python3 scripts/language-study/record.py meaning`. It validates the selection and result hashes, then writes the three report formats and the ledger row. Generate the offline chart after the app comparison is present. It needs no model files or credentials.
