// Test how much of the q8 batch effect survives averaging. No game labels,
// player data or optimizer are involved. Each word sees 32 random batches.
import { gzipSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createSeededRandom } from "../../../src/play/bots.js";
import { digest } from "./stats.mjs";
import { words, human } from "./fixture.mjs";

export const meanPath = ".cache/it-precompute/mean-32.i8";
export const meanHash = "fbc8534b5657b2bb0f22fdfc2057e84ef333a01650d849e84aa4bb2aacda5d5d";

export async function makeAverage(embed) {
  const repeats = 32, batch = 25, d = human.dimensions;
  const random = createSeededRandom("deck-average-v1");
  const order = Array.from(words.keys());
  const sums = words.map(() => new Float64Array(d));
  if (order.length % batch) throw Error("Incomplete batches");
  for (let r = 0; r < repeats; r++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    for (let i = 0; i < order.length; i += batch) {
      const ids = order.slice(i, i + batch);
      const vectors = await embed(ids.map(j => words[j]));
      ids.forEach((j, k) => {
        for (let m = 0; m < d; m++) sums[j][m] += vectors[k][m];
      });
    }
  }
  // Symmetric int8 quantization per card. Normalization cancels the scale.
  const table = new Int8Array(words.length * d);
  const vectors = sums.map((row, i) => {
    const factor = 127 / Math.max(...row.map(Math.abs));
    const weights = table.subarray(i * d, (i + 1) * d);
    for (let m = 0; m < d; m++) weights[m] = Math.round(factor * row[m]);
    const norm = Math.sqrt(weights.reduce((s, x) => s + x*x, 0));
    return Float32Array.from(weights, x => x / norm);
  });
  assert.equal(digest(table), meanHash);
  mkdirSync(".cache/it-precompute", { recursive: true });
  writeFileSync(meanPath, table);
  return { lookup: cards => cards.map(c => vectors[human.italianLinks.id(c.word)]),
    info: { repeats, batch, bytes: table.length, gzip: gzipSync(table).length, hash: digest(table) } };
}
