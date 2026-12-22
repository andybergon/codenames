// Extra headroom if the entire public deck were fixed. Always use the same
// 800 cached card vectors in all arms. Do NOT equate those with live batches.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { gzipSync } from "node:zlib";
import { prior, release } from "./release.mjs";
import { createItalianBoardCache, getItalianBoard } from "../../../src/italian-board.js";
import { analyzeEmbeddedBoard } from "../../../src/model.js";
import { board, vectors, words, byWord, human, bots, select } from "./fixture.mjs";
import { environment, digest, rotate, round, stats } from "./stats.mjs";

// Inject only the frozen row loader in a private module instance. No test
// branch, precomputed weights or research API is added to the application.
const url = new URL("../../../src/model.js?fixedStudy", import.meta.url).href;
const hook = registerHooks({
  resolve(spec, ctx, next) {
    return ctx.parentURL === url && spec === "./italian-board.js"
      ? { url: new URL("./fixed-board.mjs", import.meta.url).href, shortCircuit: true }
      : next(spec, ctx);
  },
});
let fixed;
try { fixed = (await import(url)).analyzeEmbeddedBoard; }
finally { hook.deregister(); }
const count = human.clues.length;
const all = Array.from({ length: count }, (_, i) => i);
const entries = words.map((word, entryIndex) => ({ word, entryIndex, vector: byWord.get(word) }));
const begin = performance.now();
function build(index) {
  const risks = new Float32Array(count * words.length);
  const targets = prior.buildCandidateSimilarities(entries, all, index, "it", null, undefined, risks);
  return { targets, risks };
}
const original = build(bots), revised = build(human);
const rows = words.map((_, j) => {
  const edits = [], corrected = [], danger = [];
  const targets = new Float32Array(count), risks = new Float32Array(count);
  for (let i = 0, pos = j; i < count; i++, pos += words.length) {
    targets[i] = original.targets[pos];
    risks[i] = original.risks[pos];
    if (revised.targets[pos] !== targets[i] || revised.risks[pos] !== risks[i]) {
      edits.push(i);
      corrected.push(revised.targets[pos]);
      danger.push(revised.risks[pos]);
    }
  }
  return { targets, risks, edits: Uint16Array.from(edits), corrected: Float32Array.from(corrected),
    danger: Float32Array.from(danger) };
});
const buildMs = round(performance.now() - begin);
// Verify every support and warning value, including illegal clues that could
// become available after a reveal. Keep this outside all decision timers.
for (let start = 0; start < entries.length; start += 25) {
  const active = entries.slice(start, start + 25).map((e, i) => ({ ...e, entryIndex: i }));
  const cache = createItalianBoardCache();
  for (const [index, raw] of [[bots, original], [human, revised], [bots, original]]) {
    const data = getItalianBoard(cache, active, index, {
      dotRows() { throw Error("SIMD verification requires WebAssembly SIMD"); },
      boardScores: () => null, spellingPenalty: .23,
    });
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < active.length; col++) {
        const from = row * words.length + start + col, to = row * active.length + col;
        if (!Object.is(raw.targets[from], data.candidates[to]) ||
            !Object.is(raw.risks[from], data.warnings[to]))
          throw Error("Matrix mismatch at " + [row, start + col].join("/"));
      }
    }
  }
}
const byteCounts = rows.map(r => Buffer.concat(Object.values(r).map(arr => Buffer.from(arr.buffer))));
const rowBytes = byteCounts.map(b => b.length);
const rowGzip = byteCounts.map(b => gzipSync(b).length);
const total = a => a.reduce((x, y) => x + y, 0);
const first = 50501, n = 32, warmups = 4;
// Golden decisions on the frozen deck from the original bilingual study.
const expected = {
  revised: "38b54c96571aa90cf528dc2856e1f63c0b77afcaeb37dfaf46255e4f149970f3",
  wide: "d35821cc037f79e67099b6df2e57ac190b0282cc280010bb36448d68a594f40d",
};
const results = {}, bytes = [], zipped = [];
for (const [k, index] of Object.entries({ revised: human, wide: bots })) {
  const stamps = [];
  const samples = { released: [], current: [], preloadedDeck: [], repeated: [] };
  for (let j = -warmups; j < n; j++) {
    const cards = board(first + j);
    const v = vectors(cards), opts = { language: "it", limit: 6, excludedClues: [] };
    const cache = createItalianBoardCache();
    if (j >= 0 && k === "revised") {
      const ids = cards.map(c => index.italianLinks.id(c.word));
      bytes.push(total(ids.map(i => rowBytes[i])));
      zipped.push(total(ids.map(i => rowGzip[i])));
    }
    const compare = {
      released: () => prior.analyzeEmbeddedBoard(cards, v, index, opts),
      current: () => analyzeEmbeddedBoard(cards, v, index, { ...opts, italianCache: cache }),
      preloadedDeck: () => fixed(cards, v, index, { ...opts, italianCache: { rows } }),
    };
    const rankings = {};
    for (const key of [...rotate(Object.keys(compare), j + warmups), "repeated"]) {
      const run = compare[key] ?? compare.current;
      const start = performance.now();
      const analysis = run();
      const c = select(cards, analysis);
      const time = performance.now() - start;
      rankings[key] = analysis;
      if (j >= 0) {
        samples[key].push(time);
        if (key === "released")
          stamps.push([c.clue, c.number, ...c.targets.map(t => t.layoutId)].join("|"));
      }
    }
    for (const r of Object.values(rankings)) assert.deepEqual(r, rankings.released);
  }
  const hash = digest(JSON.stringify(stamps));
  assert.equal(hash, expected[k]);
  results[k] = { hash, ...Object.fromEntries(Object.entries(samples).map(([k, a]) => [k, stats(a)])) };
}
console.log(JSON.stringify({ ...environment, release, first, n, warmups, results, matrix: {
  buildMs, fullBytes: total(rowBytes), fullGzip: total(rowGzip), cardRows: stats(bytes), cardGzip: stats(zipped),
  cellsPerProfile: words.length * count, verifiedValues: words.length * count * 2 * 2,
  changes: total(rows.map(r => r.edits.length)),
  vectorBytes: words.length * 384 * 4,
} }, null, 2));
