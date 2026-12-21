// Compare the projected desktop cost of the same search at both index sizes.
// Separately time the private fixed-bank reruns of all eight configurations.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cpus } from "node:os";
import { gzipSync } from "node:zlib";
import { analyzeEmbeddedBoard } from "../../../src/model.js";
import { evaluateBotClue } from "../../../src/play/bots.js";
import { makeBoard, settings } from "../italian-runtime.mjs";
import { folder, read, save, indexFor, getVectors, sha } from "./frozen.mjs";
import { owner } from "./engines.mjs";

const docs = "docs/evaluations/language-study/italian-plus/";
const selection = readFileSync(docs+"selection.json");
const {policies} = JSON.parse(selection);
const samples = Array.from({length:32},(_,i) => makeBoard(47001+i).cards);
const application = !process.argv.includes("--fixed");
const keys = application ? ["control","wide"] : Object.keys(policies);
function make(spec) {
  if (!application) return owner(spec);
  const index = indexFor(spec.depth);
  return cards => {
    const analysis = analyzeEmbeddedBoard(cards,getVectors(cards),index,{language:"it",limit:6,excludedClues:[]});
    const {selected} = evaluateBotClue({analysis,ownRemaining:9,opponentRemaining:8,freshTargetCount:9,
      policy:settings.cluePolicy,multiTolerance:settings.multiTolerance});
    return {...selected,intended:selected.targets.map(c=>c.layoutId)};
  };
}
const stamp = c => [c.clue,c.number,...c.intended].join("|");
function measure(key) {
  const scorer = make(policies[key]);
  for (const cards of samples.slice(0,5)) scorer(cards);
  const times = [];
  const first = [];
  for (let r=0;r<2;r++) {
    for (let t=0;t<samples.length;t++) {
      const i = r ? samples.length-1-t : t;
      const before = performance.now();
      const result = scorer(samples[i]);
      times.push(performance.now()-before);
      if (r) assert.equal(stamp(result),first[i]);
      else first.push(stamp(result));
    }
  }
  times.sort((a,b)=>a-b);
  const metric = {boards:samples.length, repeats:2, agreement:1, median:times[32], p95:times[60],
    choices:sha(JSON.stringify(first))};
  console.log(key,metric.median.toFixed(2),metric.p95.toFixed(2));
  return metric;
}
const results = {selection:sha(selection),node:process.version,cpu:cpus()[0].model,
  method:application ? "Uncached dot products with warm index and prepared board vectors" :
    "Fixed tables with cached geometry, repeated choices in one offline process",
  scores:{}};
for (const k of keys) {
  results.scores[k]=measure(k);
  global.gc?.();
}
if (application) {
  const tail = readFileSync(folder+"index/clues-10000-30000.json");
  const extra = readFileSync(folder+"tail.u16");
  results.addedBytes={shard:tail.length,shardGzip:gzipSync(tail).length,additionalOwnerBinary:extra.length,
    additionalOwnerBase64:extra.toString("base64").length,additionalOwnerBase64Gzip:gzipSync(extra.toString("base64")).length};
} else {
  const full = read(docs+"index-timing.json");
  for (const k of ["control","wide"]) assert.equal(full.scores[k].choices,results.scores[k].choices);
}
save(docs+(application ? "index" : "fixed")+"-timing.json",JSON.stringify(results,null,2)+"\n");
