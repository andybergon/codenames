// No private assets, remote model, network or Git history required.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hydrateClueShards, prepareEnglishIndex } from "../src/clue-index.js";
import { createScoreCache, getEnglishBoard } from "../src/english-board.js";
import { blockedByWord } from "../src/generated/english-checks.js";
import { analyzeEmbeddedBoardPair, buildClueLegalityFilter } from "../src/model.js";
import { DEFAULT_BOARD, EXTENDED_WORDS } from "../src/word-data.js";
import { outcomes } from "./association-study/listener-search.mjs";
import { prefixRisk } from "../server/four-search.js";

const read = file => JSON.parse(readFileSync("public/data/model-lab/bge-small/" + file));
const manifest = read("manifest.json");
const raw = hydrateClueShards(manifest, [read(manifest.shards[0].file)], 3000);
const index = await prepareEnglishIndex(raw);
assert.ok(index.englishChecks);
assert.ok(EXTENDED_WORDS.every(w => blockedByWord.has(w)));
const changed = { ...raw, clues: raw.clues.toReversed() };
assert.equal(await prepareEnglishIndex(changed), changed);
assert.equal(await prepareEnglishIndex(raw, Promise.resolve(null)), raw);
assert.equal(await prepareEnglishIndex(raw, Promise.reject(Error("Offline"))), raw);

const cards = DEFAULT_BOARD.map((c, i) => ({ ...c, done: false, layoutId: i }));
cards[1].word = "ICE CREAM";
const vector = i => {
  const d = index.dimensions;
  const row = index.vectors.subarray(i * d, (i + 1) * d);
  return Float32Array.from(row, value => value / index.quantization.scale);
};
const vectors = cards.map((_, i) => vector(i % 5 + 2));
const cache = createScoreCache();
function compare(input, data, options = {}, bank = index, scoreCache = cache) {
  function analyze(token) {
    return analyzeEmbeddedBoardPair(input, data, bank, {
      blue: { ...options, scoreCache: token },
      red: { ...options, excludedClues: [bank.clues[7], bank.clues[5]], scoreCache: token },
    });
  }
  const ordinary = analyze(undefined);
  assert.deepEqual(analyze(scoreCache), ordinary);
  return ordinary;
}
const baseline = compare(cards, vectors);
const revealed = cards.map((card, i) => ({ ...card, done: i % 4 === 1 }));
compare(revealed, vectors, { excludedClues: [" " + index.clues[3].toUpperCase() + " ", "unknown"] });
compare(cards.toReversed(), vectors.toReversed());
compare(cards.map((c, i) => ({ ...c, team: cards[(i + 5) % cards.length].team })), vectors);
assert.deepEqual(compare(cards, vectors), baseline); // undo
const replacements = vectors.slice();
replacements[2] = vector(93);
compare(cards, replacements);
compare(cards, vectors, { similarityCalibration: { scale: .9, offset: -.02 } });
compare(cards, vectors, { candidateSimilarityOverrides: {
  rows: new Map([[3, new Map(cards.map(c => [c.layoutId, c.team === "friendly" ? .75 : 0]))]]),
} });
compare(cards, vectors, {}, { ...index, quantization: { scale: index.quantization.scale + 5 } });
compare(cards, vectors, {}, { ...index, vectors: index.vectors.slice() });

const entries = cards.map(({ word }, i) => ({ word, vector: vectors[i] }));
const never = () => { throw Error("Unexpected recomputation"); };
const probe = { boardScores: () => null, dotRows: never };
assert.equal(getEnglishBoard(cache, entries, changed, probe), null);
assert.equal(getEnglishBoard(cache, entries, { ...index, clues: changed.clues }, probe), null);
assert.equal(getEnglishBoard(cache, [{ ...entries[0], word: "CUSTOM CARD" }], index, probe), null);
assert.equal(getEnglishBoard(cache, [entries[0], entries[0]], index, probe), null);
const wasm = globalThis.WebAssembly;
try {
  globalThis.WebAssembly = undefined;
  // The scalar path must populate the same columns and never re-embed a hit.
  const scalar = createScoreCache();
  assert.deepEqual(compare(cards, vectors, {}, index, scalar), baseline);
  const hits = getEnglishBoard(scalar, entries, index, probe);
  const veto = buildClueLegalityFilter(cards.map(c => c.word), "en");
  assert.deepEqual(hits.legal(entries, [index.clues[2]]),
    index.clues.flatMap((clue, i) => i === 2 || veto(clue) ? [] : [i]));
  const misses = [];
  const count = { ...probe, dotRows: changed => {
    misses.push(changed.length);
    return () => new Float64Array(changed.length);
  } };
  const altered = entries.slice();
  altered[2] = { word: entries[2].word, vector: replacements[2] };
  getEnglishBoard(scalar, altered, index, count);
  getEnglishBoard(scalar, altered.toReversed(), index, probe);
  assert.deepEqual(misses, [1]);
  // Fill the shared cache past its capacity. Retain active hits even when
  // the last item in the next request occupies the first replacement slot.
  const shared = createScoreCache({ shared: true });
  const many = EXTENDED_WORDS.slice(0, 124).map((word, i) => ({ word, vector: vectors[i % 25] }));
  for (let i = 0; i < 100; i += 25) getEnglishBoard(shared, many.slice(i, i + 25), index, count);
  const last = [...many.slice(100), many[0]];
  getEnglishBoard(shared, last, index, count);
  getEnglishBoard(shared, last.toReversed(), index, probe);
  assert.deepEqual(misses, [1, 25, 25, 25, 25, 24]);
} finally {
  globalThis.WebAssembly = wasm;
}

// Exercise every cached prefix tree, including exact ties and tiny risks.
for (let own = 1; own <= 9; own++) {
  for (let number = 1; number <= Math.min(own, 4); number++) {
    const teams = [...Array(own).fill("friendly"), "neutral", "enemy", "assassin", "enemy", "neutral"];
    for (const spread of [0, .1, 1, 4]) {
      const weights = teams.map((_, i) => Math.exp(-spread * ((i * 3 + number) % 8)));
      assert.deepEqual(prefixRisk(weights, teams, number), outcomes(weights, teams, number));
    }
  }
}
assert.throws(() => prefixRisk([1, 1], ["friendly", "enemy"], 2));
console.log("English cache hits, exact scalar scores, invalidation, fallback and Four probabilities passed.");
