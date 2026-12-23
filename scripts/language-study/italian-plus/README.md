# Italian strategy comparison

See the [findings](../../../docs/evaluations/language-study/italian-plus/README.md) and [interactive chart](../../../docs/evaluations/language-study/italian-plus/comparison.html). Run `python3 -m unittest discover -s scripts/language-study/italian-plus` with NumPy to check the published aggregates without private data.

The [protocol](../../../docs/evaluations/language-study/italian-plus/protocol.json) and [selection](../../../docs/evaluations/language-study/italian-plus/selection.json) pin the eight configurations before confirmation. The study used the 10,000-candidate Italian table from `2bf27f3` as its baseline. Running the study in the isolated checkout below leaves production settings, files and providers unchanged.

## Recreate the historical study

Public aggregate checks run directly from a full clone. For the original simulations, first reconstruct the 10k game and its study-only generator in a **new temporary directory**. The production generator now writes 30k files and does not implement `--study-30k`. Never pass that flag to the production generator.

The recorded selection `1f4095c` and first results `48aa525` correspond to `4e75ada` and `3032521` on main. The complete study files from `7bcaadb` are at `85b41be`. The original protocols retain their study IDs. This procedure restores the game code at `2bf27f3` and applies only the [study generator patch](generator.patch).

```sh
study=$(mktemp -d) || exit 1
git archive 2bf27f3606de3a5f3b7b694be0d8ac422bb8518a | tar -x -C "$study"
git archive 85b41be4e8544e6c5ae80eb70a0dc6059dc045c0 \
  scripts/language-study/italian-plus scripts/language-study/italian-quality \
  docs/evaluations/language-study/italian-plus docs/evaluations/language-study/italian-quality \
  docs/evaluations/association-study/ledger.md | tar -x -C "$study"
git -C "$study" init -q
git -C "$study" apply "$study/scripts/language-study/italian-plus/generator.patch"
cd "$study" || exit 1
git check-ignore -q .cache/treats-language/italian-quality/italian-clue-examples.md || exit 1
echo '7a7cd011dd2aac0e530d536f7e9bdefb28088c48ec958cea9adf305d7dc4b46b  scripts/generate-italian-data.mjs' | shasum -a 256 -c -
```

The temporary Git repository lets the private example generator check that its output is ignored. Continue in this directory only after the checksum passes. Install the project dependencies there and supply the private inputs described below. Keep the frozen reports intact when replaying the recorded decisions.

## 1. Inputs

Use the repository root, Node with synchronous module hooks, Python 3.12, NumPy, SciPy, xlrd 2.0.2 and DuckDB 1.4.3. Set `PYTHONPATH` to include `scripts/language-study` and `scripts/language-study/italian-plus`. Keep numeric-library threads at one per process. Run each encoder alone and check resident memory first. Never run the historical large-model jobs as prerequisites.

The [previous study](../README.md) supplies the cached Italian board vectors and the original and extended matrices for Gemma, MPNet, DistilUSE and Italian SBERT. Use `italian-vectors.py` with `use-extra` and `itbert-extra` for missing tails after the usual resource check. The original published shards and association asset provide the reference. Invoke the following from the root with the local study Python interpreter.

```sh
lab=scripts/language-study/italian-plus
export PYTHONPATH="$lab:scripts/language-study"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
node scripts/generate-italian-data.mjs --study-30k
node "$lab/encode.mjs" mini --check --download
node "$lab/encode.mjs" mini
node "$lab/encode.mjs" m3 --check --download
node "$lab/encode.mjs" m3
python3 "$lab/geometry.py"
node "$lab/prepare.mjs"
node "$lab/operative.mjs" --check
node "$lab/operative.mjs"
python3 "$lab/human.py"
node "$lab/parity.mjs"
python3 -m unittest discover -s "$lab"
```

Everything private lives under `.cache/treats-language/italian-plus`. Never bundle the [PD-DPSS norms](https://www.rivisteweb.it/doi/10.1421/1223), [workbooks](https://www.dpss.unipd.it/sites/dpss.unipd.it/files/associations.zip), response weights, puzzle rows or reader requests. The workbooks have separate blocks of four columns on the same sheet. Count the aggregate first and total mentions once per cue and response, and take the strongest value for repeated normalized edges. A reverse link carries 78% of the forward weight. Missing evidence adds zero. Redistribution permission for this data has not been established.

## 2. Scoring

The offline adapter exposes only pure helpers from two pinned files to this process. It leaves the original experiments and production code untouched. Stop on a changed hash. The fixed lookup caches exact support, warning and legality calculations. Compare it with the original implementation at both depths using `parity.mjs`, including partially revealed boards and repeated-clue exclusions.

Four uses E5, EmbeddingGemma 2, multilingual MPNet and multilingual MiniLM. It uses background standard deviations measured on the reference prefix. The production strategy's extra 20,000 rows use agreement between existing semantic channels because the older generated translations and grades cover the first 10,000. Four uses the same direct calibration across all 30,000 rows. The deployed guesser control embeds each clue individually, just as Play does. Only the Owner and retrospective scorer see card roles.

## 3. Reproduction

The archived [development screens](../../../docs/evaluations/language-study/italian-plus/development.json) use Italian SBERT and DistilUSE. The M3 scores are excluded from selection. The initial runs use `batch.py dev open`, then `batch.py dev games --only control four wide human fourWide all fast pairs matched guarded pace supports controlnative25 controlprofile16`. Follow with `calibrate.py` and `pace.py`, each with `open` then `games`, and finally `switch.py`. The latter repeats the eight configurations and checks switching after one or two clues. `freeze.py` is a one-time lock for an unscored experiment. Preserve the committed lock when reproducing published results.

```sh
python3 "$lab/batch.py" final open
python3 "$lab/batch.py" final games
python3 "$lab/batch.py" final extra
python3 "$lab/batch.py" final switch
python3 "$lab/batch.py" final duels
python3 "$lab/batch.py" final blind
python3 "$lab/external.py"
python3 "$lab/panel.py" --plan
python3 "$lab/panel.py"
```

The last command replays private decisions. Only an authorized fresh subscription benchmark uses `panel.py --collect`. It checks headroom, deduplicates identical public questions, keeps repeated boards out of a batch, and stops on failures or pending requests. No paid calls, hidden labels, tools or fallback models. The [Italian puzzle set](https://huggingface.co/datasets/sapienzanlp/ghigliottinai) and original authored cues are separate checks on the guesser. Neither supplies association weights.

## 4. Reports and follow-up

Use the frozen inputs and private replay cache. The first six commands check hashes and build the opening, full-game, duel, blind and word-range summaries. The last duel command uses a new board range to test three fixed matchups. Each runs both colors with the same guesser on each side.

```sh
python3 "$lab/audit.py"
python3 "$lab/compare.py" all
python3 "$lab/supplement.py"
python3 "$lab/diagnostics.py"
python3 "$lab/chart.py" --check
python3 "$lab/replication.py"
```

The independent scoring experiment needs scikit-learn 1.10.0. Its scratch roots contain links to the original read-only inputs and separate support and warning tables. Run `extension_report.py --select` only when designing a new experiment, before scoring its new boards. The existing [selection](../../../docs/evaluations/language-study/italian-plus/extension-selection.json) is sufficient here.

```sh
python3 "$lab/learn.py"
python3 "$lab/extension.py" prepare
python3 "$lab/extension.py" open
python3 "$lab/extension.py" games
python3 "$lab/extension.py" open --confirm
python3 "$lab/extension.py" games --confirm
python3 "$lab/extension_report.py"
python3 "$lab/audit.py" --results
python3 -m unittest discover -s "$lab"
```

The full audit checks input bytes, recomputes 24,576 public guesses in NumPy, verifies the adjusted intervals and checks game outcomes and denominators. `records.py --skill /path/to/llm-benchmark` finalizes the four comparisons with the shared ledger helper. The records use the same 116 included subscription requests once across the entire study. The HTML chart is deterministic. Regenerate it with `chart.py` after a deliberate study change.

Timing is machine-specific. In a separate copy without the two historical timing JSON files, run `node --expose-gc "$lab/latency.mjs"`, then the same command with `--fixed`. The two methods must give identical clue, count and intended-card digests at each depth. Keep the original timing files and hashes with the original report.
