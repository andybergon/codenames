// All menu cells, both sides on the same board. In contrast to the standard
// synthetic picker benchmark this uses actual centered local embeddings.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { env } from "@huggingface/transformers";
import { centerEmbeddings, embedTerms } from "../../src/embeddings.js";
import { analyzeEmbeddedBoardPair, calculateBoardMetrics } from "../../src/model.js";
import { createScoreCache } from "../../src/english-board.js";
import { CANDIDATE_OPTIONS, PICKER_MODEL_OPTIONS } from "../../src/model-lab.js";
import { board, dictionary, prior, release } from "./fixture.mjs";
import { environment, digest, rotate, stats } from "../language-study/precompute/stats.mjs";

env.allowRemoteModels = false;
env.cacheDir = resolve(".cache/huggingface");
const first = 118001, count = 8, warmups = 2;
const results = [], weights = {};
const cards = Array.from({ length: count + warmups }, (_, j) =>
  board(first + j - warmups, j % 2 ? "official" : "extended").cards);
for (const model of PICKER_MODEL_OPTIONS) {
  weights[model.id] = digest(readFileSync(resolve(env.cacheDir, model.model, "onnx/model_quantized.onnx")));
  const batches = [];
  for (const input of cards) batches.push(await embedTerms(input.map(c => c.word), model));
  for (const { count: size } of CANDIDATE_OPTIONS) {
    const index = await dictionary(model.id, size);
    const times = { released: [], cached: [] };
    const repeated = [], hashes = [];
    for (let j = 0; j < cards.length; j++) {
      const vectors = centerEmbeddings(batches[j], index.centering.mean);
      const results = {};
      const cache = createScoreCache();
      // Alternate first arm within each word set. Fresh cache per board.
      for (const arm of [...rotate(Object.keys(times), j >>> 1), "repeat"]) {
        const run = arm === "released" ? prior.analyzeEmbeddedBoardPair : analyzeEmbeddedBoardPair;
        const opts = { limit: 6, language: "en", scoreCache: arm === "released" ? undefined : cache };
        const t = performance.now();
        const pair = run(cards[j], vectors, index, { blue: opts, red: opts });
        const metrics = calculateBoardMetrics(pair.blue, pair.red);
        const elapsed = performance.now() - t;
        results[arm] = { pair, metrics };
        if (j >= warmups) (arm === "repeat" ? repeated : times[arm]).push(elapsed);
      }
      assert.deepEqual(results.cached, results.released);
      assert.deepEqual(results.repeat, results.released);
      if (j >= warmups) hashes.push(digest(JSON.stringify(results.released)));
    }
    const result = { model: model.id, size, matches: count * 2,
      released: stats(times.released), cached: stats(times.cached), repeat: stats(repeated),
      rankings: digest(JSON.stringify(hashes)) };
    results.push(result);
    console.error(model.id, size, result.released.median, result.cached.median, result.repeat.median);
  }
}
console.log(JSON.stringify({ ...environment, release, first, count, warmups, weights, results }, null, 2));
