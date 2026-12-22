// Validate every Float32 score, including rows that never reach a shortlist.
// Expose the original internal scorer in this process only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { CLOUD_MODELS } from "../../src/play/inference-models.js";
import { boardWords, readPack } from "../../server/play-pack.js";
import { createScoreCache, getEnglishBoard } from "../../src/english-board.js";
import { prepareEnglishIndex } from "../../src/clue-index.js";
import { source, release, packHash } from "./fixture.mjs";
import { digest, environment } from "../language-study/precompute/stats.mjs";

const url = new URL("../../src/model.js?geometry-oracle", import.meta.url).href;
const hook = registerHooks({ load(u, ctx, next) {
  return u === url ? { format: "module", source: source + "\nexport { buildCandidateSimilarities, createCandidateDots };",
    shortCircuit: true } : next(u, ctx);
} });
const oracle = await import(url);
hook.deregister();
const { index, bge } = readPack(readFileSync(".cache/play-packs/cloudflare.bin"), CLOUD_MODELS.cloudflare, packHash);
const checked = await prepareEnglishIndex(index);
assert.ok(checked.englishChecks);
const ids = index.clues.map((_, i) => i);
const simd = createScoreCache({ shared: true }), scalar = createScoreCache();
const wasm = globalThis.WebAssembly;
const never = () => { throw Error("SIMD failed"); };
const skipBoard = () => null;
const hashes = [];
let scores = 0;
for (let start = 0; start < boardWords.length; start += 25) {
  const entries = boardWords.slice(start, start + 25).map((w, entryIndex) =>
    ({ entryIndex, word: w.toUpperCase(), vector: bge.card(w) }));
  const reference = oracle.buildCandidateSimilarities(entries, ids, index, "en");
  hashes.push(digest(reference));
  for (const token of [simd, scalar]) {
    const input = entries.map(e => ({ ...e }));
    let result;
    try {
      if (token === scalar) globalThis.WebAssembly = undefined;
      result = getEnglishBoard(token, input, checked,
        { dotRows: token === simd ? never : oracle.createCandidateDots, boardScores: skipBoard });
    } finally { globalThis.WebAssembly = wasm; }
    for (let j = 0; j < ids.length; j++) {
      for (let i = 0; i < input.length; i++) {
        const value = result.candidates[j * result.stride + input[i].entryIndex];
        if (!Object.is(value, reference[j * input.length + i])) throw Error("Geometry mismatch");
      }
    }
  }
  scores += reference.length;
}
assert.equal(scores, ids.length * boardWords.length);
console.log(JSON.stringify({ ...environment, release, packHash, words: boardWords.length, clues: ids.length,
  scores, simdMatches: scores, scalarMatches: scores, scoresHash: digest(JSON.stringify(hashes)) }, null, 2));
