import assert from "node:assert/strict";
import { createSampleBoardState, encodeBoardParam, decodeBoardParam } from "../src/board-share.js";
import { analyzeEmbeddedBoard, analyzeEmbeddedBoardPair, assertAnalysisBudget, createFixedEnglishAnalyzer } from "../src/model.js";
import { boardForSide, SIDE } from "../src/gameplay.js";
import { createPlayGame, validateStoredGame } from "../src/play/game-state.js";
import { encodePlayGame, decodePlayGame, completedGameIdentity } from "../src/play/game-share.js";
import { loadPlaySession, savePlaySession } from "../src/play/session-store.js";
import { analyzePlayClues } from "../server/play-analysis.js";

const sample = createSampleBoardState();
const oversized = sample.cards.map((card, index) => ({ ...card, team: index < 23 ? "friendly" : index === 23 ? "enemy" : "assassin" }));
const boardCode = encodeBoardParam({ ...sample, cards: oversized, source: { type: "explicit" } });
assert.equal(decodeBoardParam(boardCode).cards.length, 25, "Train still displays editable custom boards");
let vectorReads = 0;
const vectors = sample.cards.map((_, index) => Float32Array.from([Math.sin(index), Math.cos(index), 0.5]));
const rawVectors = Int8Array.from({ length: 48 }, (_, index) => index % 17 - 8);
const index = {
  dimensions: 3, quantization: { scale: 16 },
  frequencies: Array(16).fill(3),
  clues: Array.from({ length: 16 }, (_, index) => `zebra${String.fromCharCode(97 + index)}`),
  vectors: new Proxy(rawVectors, { get(target, key) { if (/^\d+$/.test(String(key))) vectorReads += 1; return Reflect.get(target, key, target); } }),
};
assert.throws(() => analyzeEmbeddedBoard(oversized, vectors, index), { code: "analysis_budget_exceeded" });
assert.equal(vectorReads, 0);
assert.throws(() => assertAnalysisBudget(oversized, 10000), /nine/);
const game = createPlayGame({ cards: sample.cards, humanSeat: { side: "blue", role: "operative" }, seed: "bounded", wordSet: sample.wordSet });
assert.throws(() => createPlayGame({ ...game, cards: oversized }), /nine/);
assert.throws(() => validateStoredGame({ ...game, cards: oversized }), /nine/);
let sessionWrites = 0;
globalThis.window = { localStorage: {
  getItem: () => JSON.stringify({ ...game, cards: oversized }),
  setItem: () => { sessionWrites += 1; },
} };
assert.equal(loadPlaySession(), null);
assert.equal(savePlaySession({ ...game, cards: oversized }), false);
assert.equal(sessionWrites, 0);
delete globalThis.window;
// Forge only compact metadata, never execute the oversized search.
const code = encodePlayGame(game);
const payload = JSON.parse(Buffer.from(code, "base64url").toString());
// Locate the explicit board without coupling the fixture to its field offset.
const originalBoard = payload.findIndex((value) => typeof value === "string" && value.startsWith("3e"));
assert.ok(originalBoard >= 0);
payload[originalBoard] = boardCode;
payload[3] = completedGameIdentity(game, boardCode);
assert.throws(() => decodePlayGame(Buffer.from(JSON.stringify(payload)).toString("base64url")), /no explicit outcome/);
payload[10] = ["b", "assassin"];
const historical = decodePlayGame(Buffer.from(JSON.stringify(payload)).toString("base64url"));
assert.equal(historical.reviewCompatibility, "history-only");
assert.equal(historical.phase, "complete");
assert.equal(decodePlayGame(code).phase, game.phase);

// The offline analyzer must recompute eligibility as cards disappear. The
// public game path does not depend on these private benchmark tables.
const fixedWords = ["SHIP", "STAR", "PLANE", "STARFISH", "TREE", "CROWN", "MOUSE"];
const fixedBank = { ...index, vectors: rawVectors,
  clues: ["tree","trees","plane","starfish","stars","ship","star","mice",...index.clues.slice(8)] };
const fixed = createFixedEnglishAnalyzer(fixedWords, vectors.slice(0,fixedWords.length),fixedBank);
for (let mask=0; mask<16; mask++) {
  const cards = fixedWords.map((word,i)=>({word,layoutId:i,done:i<4 && !!(mask&(1<<i)),
    team:["friendly","enemy","friendly","neutral","friendly","enemy","assassin"][i]})).reverse();
  const options = {language:"en",excludedClues:mask%2 ? ["zebrai", "MICE"] : []};
  assert.deepEqual(fixed(cards,options),
    analyzeEmbeddedBoard(cards,cards.map(c=>vectors[c.layoutId]),fixedBank,options));
}
assert.throws(()=>fixed([{word:"absent"}]), /Unknown fixed/);
assert.throws(()=>fixed([],{language:"it"}), /unscaled/);
assert.throws(()=>fixed([],{similarityCalibration:{scale:2,offset:0}}), /unscaled/);

const variants = [
  { blue: {}, red: {} },
  { blue: { excludedClues: [index.clues[0]] }, red: { excludedClues: [index.clues[1]] } },
  { blue: { language: "it" }, red: { language: "it" } },
  { blue: { similarityCalibration: { scale: 0.8, offset: 0.03 } }, red: {} },
  { blue: { candidateSimilarityOverrides: { rows: new Map([[0, new Map(sample.cards.map((card) => [card.layoutId, 0.2]))]]) } }, red: {} },
];
let ordinaryReads;
let pairedReads;
for (const cards of [sample.cards, sample.cards.map((card, index) => ({ ...card, done: index % 4 === 0 }))]) {
  const request = { cards, blue: [index.clues[0]], red: [index.clues[1]] };
  const legacy = analyzePlayClues(request, vectors, index);
  for (const side of [SIDE.BLUE, SIDE.RED]) {
    const active = analyzePlayClues({ ...request, side }, vectors, index);
    assert.deepEqual(active, { [side]: legacy[side] });
  }
  for (const options of variants) {
    vectorReads = 0;
    const expected = {
      blue: analyzeEmbeddedBoard(cards, vectors, index, options.blue),
      red: analyzeEmbeddedBoard(boardForSide(cards, SIDE.RED), vectors, index, options.red),
    };
    const before = vectorReads;
    vectorReads = 0;
    const actual = analyzeEmbeddedBoardPair(cards, vectors, index, options);
    assert.deepEqual(actual, expected);
    if (cards === sample.cards && options === variants[0]) {
      ordinaryReads = before;
      pairedReads = vectorReads;
      assert.equal(pairedReads * 2, ordinaryReads);
    }
  }
}
assert.doesNotThrow(() => assertAnalysisBudget(sample.cards, 100000));
// Exercise sign bits, partial blocks, the 40-entry tie cutoff and a
// multi-target override crossing the minimum similarity threshold.
const tieIndex = {
  dimensions: 1, quantization: { scale: 100 },
  clues: Array.from({ length: 97 }, (_, i) => `test${i}`),
  frequencies: Array(97).fill(4), vectors: new Int8Array(97).fill(50),
};
const tieBoard = sample.cards.slice(0, 3).map((card, i) => ({
  ...card, team: i === 2 ? "enemy" : "friendly",
}));
const tieVectors = [[1], [1], [-1]];
const scoreTies = (options = {}) =>
  analyzeEmbeddedBoard(tieBoard, tieVectors, tieIndex, options).suggestions;
assert.equal(scoreTies()[0].clue, "test0");
for (const position of [31, 32, 63, 64, 96]) {
  tieIndex.vectors[position] = 90;
  assert.equal(scoreTies()[0].clue, `test${position}`);
  tieIndex.vectors[position] = 50;
}
tieIndex.vectors.fill(3);
assert.deepEqual(scoreTies(), []);
const promoted = scoreTies({ candidateSimilarityOverrides: {
  rows: new Map([[96, new Map([[0, 0.6], [1, 0.6], [2, -0.5]])]]),
} });
assert.deepEqual(promoted.map(({ clue, number }) => [clue, number]), [["test96", 2]]);
console.log(JSON.stringify({ result: "passed", exactOutputComparisons: 10, ordinaryVectorReads: ordinaryReads, pairedVectorReads: pairedReads, oversizedVectorReads: 0 }));
