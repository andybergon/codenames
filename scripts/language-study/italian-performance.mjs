// Isolate scoring time from downloads and embedding. Alternate order within
// the same process, then verify every decision a second time on the same board.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { analyzeEmbeddedBoard } from "../../src/model.js";
import { evaluateBotClue } from "../../src/play/bots.js";
import { dir, language, byWord, settings, createIndex, makeBoard } from "./italian-runtime.mjs";

const docs = "docs/evaluations/language-study/";
const roundTwo = process.argv.includes("--owner");
const roundThree = process.argv.includes("--meaning");
assert.ok(!roundTwo || !roundThree);
const which = roundThree ? "meaning-" : roundTwo ? "owner-" : "";
const { name, sha256 } = JSON.parse(readFileSync(docs+which+"selection.json"));
const bytes = readFileSync(dir+name+".json");
assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256);
const entries = ["baseline", "candidate"];
const now = performance.now.bind(performance);
const indices = { baseline: createIndex("e5", 10000), candidate: createIndex(name, 10000) };
const samples = { baseline: [], candidate: [] };
if (roundThree) {
  const prior = JSON.parse(readFileSync(docs+"owner-selection.json"));
  const raw = readFileSync(dir+prior.name+".json");
  assert.equal(createHash("sha256").update(raw).digest("hex"), prior.sha256);
  entries.push("prior");
  indices.prior = createIndex(prior.name, 10000);
  samples.prior = [];
}
const boards = Array.from({length:64}, (_,i) => {
  const {cards} = makeBoard(22001+i);
  return { cards, vectors: cards.map(c => byWord.get(c.word.toLowerCase())) };
});
function time(key, board) {
  const {cards, vectors} = board;
  const start = now();
  const analysis = analyzeEmbeddedBoard(cards, vectors, indices[key], {language,limit:6,excludedClues:[]});
  const {selected} = evaluateBotClue({analysis,ownRemaining:9,opponentRemaining:8,freshTargetCount:9,
    policy:settings.cluePolicy,multiTolerance:settings.multiTolerance});
  return {ms: now()-start, key: selected.clue + "/" + selected.number};
}
const report = {
  node:process.version, cpu:cpus()[0]?.model, boards:boards.length, rounds:2, first:22001,
  method:"Single Node process, 10k clues, 6 warmups per arm, rotating order, cached vectors. Milliseconds.",
  table:{ bytes:bytes.length, gzip:gzipSync(bytes).length }
};
for (const key of entries) {
  for (const board of boards.slice(0,6)) time(key,board);
}
for (const round of [0,1]) {
  boards.forEach((board,i) => {
    const offset = (i+round+1) % entries.length;
    for (const key of [...entries.slice(offset), ...entries.slice(0,offset)]) {
      samples[key].push(time(key,board));
    }
  });
}
for (const key of entries) {
  const runs = samples[key];
  const ms = runs.map(t=>t.ms).sort((a,b)=>a-b);
  const mid = ms.length/2;
  const stable = runs.slice(0,mid).filter((x,i)=>x.key===runs[i+mid].key).length;
  report[key] = {p50:+((ms[mid-1]+ms[mid])/2).toFixed(3),
    p95:+ms[Math.ceil(ms.length*.95)-1].toFixed(3),agreement:stable/mid};
}
console.log(report);
writeFileSync(docs+(which || "italian-")+"performance.json",
  JSON.stringify(report,null,2)+"\n",{flag:"wx"});
