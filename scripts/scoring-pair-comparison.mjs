import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { hydrateClueShards } from "../src/clue-index.js";
import { DEFAULT_BOARD } from "../src/word-data.js";
import { boardForSide, SIDE } from "../src/gameplay.js";
import { analyzeEmbeddedBoard, analyzeEmbeddedBoardPair } from "../src/model.js";

const directory = "public/data/model-lab/bge-small";
const manifest = JSON.parse(await readFile(`${directory}/manifest.json`, "utf8"));
const shard = JSON.parse(await readFile(`${directory}/clues-0-3000.json`, "utf8"));
const index = hydrateClueShards(manifest, [shard], 3000);
const vectors = DEFAULT_BOARD.map((_, card) => {
  const vector = Float32Array.from({ length: index.dimensions }, (_, dimension) => Math.sin((card + 1) * (dimension + 1)));
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return vector.map((value) => value / norm);
});
const separate = () => ({
  blue: analyzeEmbeddedBoard(DEFAULT_BOARD, vectors, index),
  red: analyzeEmbeddedBoard(boardForSide(DEFAULT_BOARD, SIDE.RED), vectors, index),
});
const paired = () => analyzeEmbeddedBoardPair(DEFAULT_BOARD, vectors, index);
assert.deepEqual(paired(), separate());
const timings = { separate: [], paired: [] };
for (let iteration = 0; iteration < 5; iteration += 1) {
  for (const [name, run] of iteration % 2 ? [["paired", paired], ["separate", separate]] : [["separate", separate], ["paired", paired]]) {
    const start = performance.now();
    run();
    timings[name].push(performance.now() - start);
  }
}
const median = (values) => Number([...values].sort((a, b) => a - b)[2].toFixed(2));
console.log(JSON.stringify({ fixture: "BGE-small 3000 clues, 25 synthetic normalized board vectors", dimensions: index.dimensions, iterations: 5, separateMedianMs: median(timings.separate), pairedMedianMs: median(timings.paired), exactOutputs: true, modelLoads: 0, networkRequests: 0 }));
