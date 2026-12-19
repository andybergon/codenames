# Reproduce the English comparison

Run from the repository root. Start in an isolated checkout because the report commands refresh files in this archive. The first run downloads public weights and may fetch the pinned research data. The optional Voyage column uses a pre-existing, complete `.cache/embedding-experiments/voyage-4-large-1024-expanded` snapshot. Without it, the two Voyage variants and the Voyage opening judge are omitted. No command here buys embeddings, accesses player analytics or uploads answers.

## 1. Prepare and validate the term list

The current retrieval tools score the complete remaining board. They produce `retrieval-public.json`, `cloud-public.json` and `dimensions-public.json`. The older target-pool artifacts are historical. See [strategy reproduction](strategy-reproduction.md) for the fitted and game-level tests.

The study used Node 26.15.1 and Python 3.12.13 on Apple silicon. EmbeddingGemma 2 used MPS, the symmetric SentenceSimilarity instruction and text-only encoders at revision `f9972ac22e696a105c482202646979e33e4b5a1e`. See the [model card](https://huggingface.co/google/embeddinggemma-2). CPU fallback, library revisions and batch composition can affect close rankings. The reference term list has 31,294 unique terms. Its first 30,000 are the centering corpus.

```bash
npm install
S=scripts/association-study
D=.cache/treats-study
E=.cache/embedding-experiments
mkdir -p "$D"
uv venv --python 3.12 "$D/env"
PY="$D/env/bin/python"
uv pip install --python "$PY" sentence-transformers==6.3.0 transformers==5.27.1 torch==2.16.0 torchvision==0.29.2 torchaudio==2.11.1 numpy==2.5.5 pillow==13.0.0
export VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1
npm run prepare:embedding-candidate -- --output "$E/gemma2"
"$PY" "$S/gemma.py"
node "$S/prepare.mjs"
"$PY" "$S/vectors.py"
for id in gemma2 blend-gemma2 blend-minilm-l12; do
  npm run finalize:embedding-candidate -- --experiment-dir "$E/$id" --candidates 30000
done
"$PY" "$S/score.py"
node "$S/challenge.mjs"
"$PY" "$S/challenge.py"
```

## 2. Simulate, compare and prepare a blinded round

The sequential commands are slower than parallel execution. Run the preflight first. Cap independent jobs at six and keep all output filenames distinct. The 20 smoke boards use zero-based offsets 0–19. The additional 48 calibration boards use offsets 20–67, processed in two groups of 24. Opening decisions use the 128 development boards at offsets 120–247. No test split is consumed.

```bash
bash "$S/games.sh" baseline
for id in gemma2 blend-gemma2 blend-minilm-l12; do
  bash "$S/games.sh" candidate "$id"
done
for id in bge-small blend-minilm-l12 gemma2; do
  bash "$S/games.sh" independent "$id"
done
for pet in same minilm-l6 mpnet-base; do
  bash "$S/games.sh" review "$pet"
done
for offset in 20 44; do
  for id in base blend review; do
    bash "$S/games.sh" extension "$id" "$offset"
  done
  for id in base blend; do
    for pet in same mpnet-base; do
      bash "$S/games.sh" confirm "$id" "$pet" "$offset"
    done
  done
done
for id in bge-small gemma2; do node "$S/openings.mjs" "$id"; done
"$PY" "$S/listeners.py"
node "$S/summarize.mjs"
node "$S/blind.mjs"
npm test
```

The two forms under `.cache/treats-study/blind/` contain the same boards, one clue per board per player. Use opposite forms with different people. Record the ordered guesses and any early pass before opening the separate key. A player should never see both forms. Same-number disagreements are deliberately enriched, so scores would measure those cases only. These are tuning examples and must stay outside the held-out calibration importer. Never ship the key or the raw research rows.

## 3. Read the outputs

The JSON files in this directory capture the measured study. The linked ledger is a frozen single-factor record of the MiniLM-L6 calibration comparison. The simulator retains each source artifact and the smoke comparator output in the ignored cache. The terms, vector chunks, generated indexes and raw source rows are private local inputs. Rerunning the retrieval and opening scorers against the same vectors yielded identical metrics. No fresh-model stability or interactive browser latency claim follows from that repeat.
