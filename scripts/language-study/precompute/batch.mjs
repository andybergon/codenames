// Distinguish batch-dependent card vectors from rounding in the score table.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { pipeline, env } from "@huggingface/transformers";
import { centerEmbeddings } from "../../../src/embeddings.js";
import { modelOption } from "../../../src/model-lab.js";
import { words, byWord, human, board, bots, select } from "./fixture.mjs";
import { analyzeEmbeddedBoard } from "../../../src/model.js";
import { createItalianBoardCache } from "../../../src/italian-board.js";
import { stats, environment, digest } from "./stats.mjs";

env.allowRemoteModels = false;
env.cacheDir = resolve(".cache/huggingface");
const model = modelOption("multilingual-e5-small");
assert.equal(model.inputPrefix, human.taskPrefix);
assert.equal(model.revision, human.modelRevision);
const modelHash = digest(readFileSync(resolve(env.cacheDir, model.model, model.revision, "onnx/model_quantized.onnx")));
assert.equal(modelHash, human.modelSha256);
const embed = await pipeline("feature-extraction", model.model, { dtype: "q8", revision: model.revision });
async function batch(terms) {
  const output = await embed(terms.map(w => model.inputPrefix + w), { pooling: "mean", normalize: true });
  return centerEmbeddings(output.tolist().map(v => Float32Array.from(v)), human.centering.mean);
}
const all = await batch(words);
const same = (v, w) => v.every((x, d) => x === w[d]);
const matches = all.filter((v, j) => same(v, byWord.get(words[j]))).length;
const first = 93001, count = 64;
const different = { human: 0, pair: 0, vectors: 0, humanClue: 0, pairClue: 0 };
const cosine = [];
const timings = [];
for (let i = 0; i < count; i++) {
  const cards = board(first + i);
  const input = cards.map(c => c.word.toLowerCase());
  const t = performance.now();
  const live = await batch(input);
  timings.push(performance.now()-t);
  if (!i) assert.deepEqual(await batch(input), live);
  const bound = input.map(w => all[human.italianLinks.id(w)]);
  different.vectors += live.filter((v, j) => !same(v, bound[j])).length;
  live.forEach((v, j) => cosine.push(Math.min(1, v.reduce((s,x,k) => s + x*bound[j][k], 0))));
  const liveCache = createItalianBoardCache(), deckCache = createItalianBoardCache();
  for (const [k, index] of Object.entries({ human, pair: bots })) {
    const run = (v, italianCache) => select(cards,
      analyzeEmbeddedBoard(cards, v, index, { language: "it", limit: 6, italianCache }));
    const a = run(live, liveCache), b = run(bound, deckCache);
    if (a.clue !== b.clue || a.number !== b.number) different[k+"Clue"]++;
    if (a.clue !== b.clue || a.number !== b.number ||
      a.targets.some((t,j) => t.layoutId !== b.targets[j].layoutId)) different[k]++;
  }
}
await embed.dispose();
console.log(JSON.stringify({ ...environment, modelHash, first, count, matches, cards: words.length, different,
  exactRepeat: true, similarities: stats(cosine), encodeMs: stats(timings) }, null, 2));
