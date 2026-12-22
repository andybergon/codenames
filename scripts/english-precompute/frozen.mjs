// Test whether one offline encoding per word can safely replace the current
// local board batch. A change to even a single score rules it out as exact.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { env, pipeline } from "@huggingface/transformers";
import { centerEmbeddings, normalizeEmbeddingTerm } from "../../src/embeddings.js";
import { analyzeEmbeddedBoard } from "../../src/model.js";
import { createScoreCache } from "../../src/english-board.js";
import { evaluateBotClue } from "../../src/play/bots.js";
import { DEFAULT_PLAY_BOT_SETTINGS as settings } from "../../src/play/settings.js";
import { EXTENDED_WORDS } from "../../src/word-data.js";
import { board, dictionary, release, modelHash } from "./fixture.mjs";
import { digest, environment, stats } from "../language-study/precompute/stats.mjs";

const index = await dictionary();
env.allowRemoteModels = false;
env.cacheDir = resolve(".cache/huggingface");
assert.equal(digest(readFileSync(resolve(env.cacheDir, index.model, "onnx/model_quantized.onnx"))), modelHash);
const embed = await pipeline("feature-extraction", index.model, { dtype: "q8" });
async function batch(words) {
  const output = await embed(words.map(normalizeEmbeddingTerm), { pooling: "mean", normalize: true });
  return centerEmbeddings(output.tolist().map(row => Float32Array.from(row)), index.centering.mean);
}
const all = await batch(EXTENDED_WORDS);
const frozen = new Map(EXTENDED_WORDS.map((word, i) => [word, all[i]]));
const first = 115001, count = 64;
const liveCache = createScoreCache(), fixedCache = createScoreCache();
const different = { vectors: 0, clueOrNumber: 0, choices: 0, rankings: 0 };
const cosines = [], times = [];
for (let i = 0; i < count; i++) {
  const { cards } = board(first + i, i % 2 ? "official" : "extended");
  const words = cards.map(c => c.word);
  const start = performance.now();
  const live = await batch(words);
  times.push(performance.now() - start);
  if (!i) assert.deepEqual(live, await batch(words));
  const fixed = words.map(w => frozen.get(w));
  live.forEach((v, j) => {
    if (!v.every((x, d) => x === fixed[j][d])) different.vectors++;
    cosines.push(Math.min(1, v.reduce((s, x, d) => s + x * fixed[j][d], 0)));
  });
  const rank = (v, scoreCache) => analyzeEmbeddedBoard(cards, v, index, { language: "en", limit: 6, scoreCache });
  const pick = analysis => evaluateBotClue({ analysis, ownRemaining: 9, opponentRemaining: 8,
    freshTargetCount: 9, policy: settings.cluePolicy, multiTolerance: settings.multiTolerance }).selected;
  const current = rank(live, liveCache), alternative = rank(fixed, fixedCache);
  if (JSON.stringify(current) !== JSON.stringify(alternative)) different.rankings++;
  const a = pick(current), b = pick(alternative);
  assert.ok(a && b);
  const changed = a.clue !== b.clue || a.number !== b.number;
  if (changed) different.clueOrNumber++;
  if (changed || a.targets.some((t, j) => t.layoutId !== b.targets[j].layoutId)) different.choices++;
}
await embed.dispose();
console.log(JSON.stringify({ ...environment, release, modelHash, first, count, cards: frozen.size,
  vectorPairs: count * 25, different, sameBatchReproduced: true, cosines: stats(cosines),
  freshBatchMs: stats(times) }, null, 2));
