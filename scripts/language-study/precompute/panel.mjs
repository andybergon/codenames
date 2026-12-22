// Pinned private listener tables. Only aggregate measures leave the cache.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { env, pipeline } from "@huggingface/transformers";
import { modelOption } from "../../../src/model-lab.js";
import { centerEmbeddings } from "../../../src/embeddings.js";
import { createSeededRandom } from "../../../src/play/bots.js";
import { human } from "./fixture.mjs";
import { digest } from "./stats.mjs";

const draws = 10000;
const banks = {
  itbert: "ff8e605de3b758d647feeda1ac6163c56c17080dcda0b9273456872f90ab2781",
  use: "eb1eae81983f40ec1eb3147bce9d0ec83637e80662f0016555579fc1d9b4f516",
  m3: "330a70d7ede7d2021600969a330298b1ac86ba471944dbcd76dfdae7400691aa",
};
const listeners = Object.entries(banks).map(([name, hash]) => {
  const b = readFileSync(".cache/treats-language/italian-plus/" + name + ".f32mat");
  assert.equal(digest(b), hash);
  assert.equal(b.length, 800 * 30000 * 4);
  return new Float32Array(b.buffer, b.byteOffset, b.length / 4);
});
env.allowRemoteModels = false;
env.cacheDir = resolve(".cache/huggingface");
const model = modelOption("multilingual-e5-small");
assert.equal(digest(readFileSync(resolve(env.cacheDir, model.model, model.revision,
  "onnx/model_quantized.onnx"))), human.modelSha256);
const e5 = await pipeline("feature-extraction", model.model, { dtype: "q8", revision: model.revision });
async function embed(terms) {
  const output = await e5(terms.map(w => model.inputPrefix + w), { pooling: "mean", normalize: true });
  return centerEmbeddings(output.tolist().map(v => Float32Array.from(v)), human.centering.mean);
}

const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const round = x => Math.round(x * 100000) / 100000;
function paired(values) {
  const count = values.length;
  const random = createSeededRandom("frozen-cards-95001");
  const samples = new Float64Array(draws);
  for (let b = 0; b < draws; b++) {
    let total = 0;
    for (let i = 0; i < count; i++) total += values[Math.floor(random() * count)];
    samples[b] = total / count;
  }
  samples.sort();
  return [round(mean(values)), round(samples[draws * .025]), round(samples[draws * .975 - 1])];
}

export { e5, banks, listeners, embed, paired, mean, round, draws };
