#!/bin/bash
# Keep the BGE clue giver fixed and compare direct guessers on identical seeds.
set -euo pipefail
out=.cache/cloud-eval
mkdir -p "$out"
run() {
  local model=$1 count=$2
  local base=$out/$model-$count
  node scripts/benchmark-play-policy.mjs --comparison-only --split smoke \
    --candidates "$count" --operative-model "$model" --operative-ranking direct \
    --output "$base.json" >"$base.log" 2>&1 || { tail -5 "$base.log"; return 1; }
}
run same 100000 &
large=$!
for count in 3000 10000 30000; do
  jobs=()
  for model in same gemma2 gemini2; do
    run "$model" "$count" &
    jobs+=($!)
  done
  for job in "${jobs[@]}"; do wait "$job"; done
done
wait "$large"
node --input-type=module - <<'JS'
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
const study = [];
let order;
for (const count of [3000, 10000, 30000, 100000]) {
  for (const model of count === 100000 ? ["same"] : ["same", "gemma2", "gemini2"]) {
    const file = ".cache/cloud-eval/" + model + "-" + count + ".json";
    const run = JSON.parse(readFileSync(file));
    const { completedGames, gameResults, correctCardsPerTurn, multiClueRate, meanTurnsPerGame,
      wrongTeamHits, neutralHits, assassinHits } = run.policies.hybrid;
    const seeds = gameResults.map(r => r.seed);
    order ??= seeds;
    assert.deepEqual(seeds, order);
    assert.equal(completedGames, 20);
    assert.equal(run.configuration.spymaster.vocabularySize, count);
    study.push({ count, model: model === "same" ? "bge-small" : model, completedGames,
      correctCardsPerTurn, multiClueRate, meanTurnsPerGame, wrongTeamHits, neutralHits, assassinHits });
  }
}
writeFileSync("docs/evaluations/association-study/scale-games.json", JSON.stringify(study, null, 2) + "\n");
JS
