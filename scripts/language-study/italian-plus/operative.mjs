// Play embeds a new typed clue on its own. Preserve those vectors instead of
// substituting the Owner's batched and requantized int8 vectors at guess time.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { env } from "@huggingface/transformers";
import { embedTerms, centerEmbeddings } from "../../../src/embeddings.js";
import { ITALIAN_MODEL_OPTION } from "../../../src/model-lab.js";
import { folder, terms, save, indexFor, sha } from "./frozen.mjs";

env.cacheDir = resolve(".cache/huggingface");
env.allowRemoteModels = false;
const { centering: {mean}, dimensions, model, modelRevision } = indexFor(10000);
assert.equal(ITALIAN_MODEL_OPTION.model, model);
assert.equal(ITALIAN_MODEL_OPTION.revision, modelRevision);
const count = process.argv.includes("--check") ? 16 : terms.length;
const bank = new Float32Array(count * dimensions);
for (let i=0; i<count; i++) {
  const [v] = centerEmbeddings(await embedTerms([terms[i]], ITALIAN_MODEL_OPTION), mean);
  assert.ok(Math.abs(v.reduce((s,x) => s+x*x, 0) - 1) < .00001);
  bank.set(v, i * dimensions);
  if (i % 3000 === 0) console.log(i, count);
}
console.log("Single-clue inputs", model, count, sha(bank));
if (count === terms.length) save(folder + "operative.f32mat", bank);
