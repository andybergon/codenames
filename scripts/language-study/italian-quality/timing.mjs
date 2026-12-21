// Warm index comparison using the actual per-board scorer, with no board cache.
import assert from "node:assert/strict";
import { readFileSync,existsSync } from "node:fs";
import { cpus } from "node:os";
import { gzipSync } from "node:zlib";
import { analyzeEmbeddedBoard } from "../../../src/model.js";
import { evaluateBotClue } from "../../../src/play/bots.js";
import { makeBoard,settings } from "../italian-runtime.mjs";
import { getVectors,folder,read,sha,save } from "../italian-plus/frozen.mjs";
import { docs,plan,tablePath,gameIndex } from "./sparse.mjs";
import { bindOwner } from "./binding.mjs";

const selection=readFileSync(docs+"freeze.json");
const freeze=JSON.parse(selection);
assert.equal(sha(readFileSync(new URL(import.meta.url))),freeze.scripts["timing.mjs"]);
const output=docs+"timing.json";
if (existsSync(output)) {
  assert.equal(read(output).selection,sha(selection));
  console.log("Using archived timings");
  process.exit(0);
}
const [first,last]=plan.boards.times;
const trials=Array.from({length:last-first+1},(_,i)=>makeBoard(first+i).cards);
const vectors=trials.map(getVectors);
const arms=["control","wide","revised"];
const stamp=c=>[c.clue,c.number,...c.intended].join("|");
const active={},results={},timings={},choices={};
for (const name of arms) {
  const {bank,policy}=freeze.policies[name];
  active[name]=gameIndex(bank,policy.depth);
  const local=(await bindOwner(freeze.policies[name])).choose;
  choices[name]=trials.map(cards=>stamp(local(cards)));
  timings[name]=[];
}
function timed(name,i) {
  const start=performance.now();
  const analysis=analyzeEmbeddedBoard(trials[i],vectors[i],active[name],{language:"it",limit:6,excludedClues:[]});
  const {selected}=evaluateBotClue({analysis,ownRemaining:9,opponentRemaining:8,freshTargetCount:9,
    policy:settings.cluePolicy,multiTolerance:settings.multiTolerance});
  const ms=performance.now()-start;
  assert.equal(stamp({...selected,intended:selected.targets.map(c=>c.layoutId)}),choices[name][i]);
  return ms;
}
for (const name of arms) for (let i=0;i<4;i++) timed(name,i);
for (let round=0;round<2;round++) {
  for (let t=0;t<trials.length;t++) {
    const i=round?trials.length-1-t:t;
    const rotated=[...arms.slice(i%3),...arms.slice(0,i%3)];
    for (const name of round?rotated.reverse():rotated) timings[name].push(timed(name,i));
  }
}
for (const name of arms) {
  const t=timings[name].sort((a,b)=>a-b);
  const mid=t.length/2;
  results[name]={boards:trials.length,trials:t.length,agreement:1,medianMs:(t[mid]+t[mid-1])/2,
    p95Ms:t[Math.ceil(t.length*.95)-1],choices:sha(JSON.stringify(choices[name]))};
}
const bytes=p=>{
  const b=readFileSync(p);
  return {bytes:b.length,gzip:gzipSync(b).length,sha256:sha(b)};
};
const shard=bytes(folder+"index/clues-10000-30000.json");
const prior=bytes(folder+"tail.u16");
const revised=bytes(tablePath(freeze.bank)+"owner.u16");
assert.notEqual(prior.sha256,revised.sha256);
assert.equal(revised.sha256,freeze.tables[freeze.bank+"/owner.u16"]);
const storage={shard,prior,revised,oldExtraGzip:shard.gzip+prior.gzip,
  revisedExtraGzip:shard.gzip+prior.gzip+revised.gzip,
  note:"Both packed extensions keep all old hazard values. The revised adapter retains the old table for warnings."};
const report={selection:sha(selection),cpu:cpus()[0].model,node:process.version,
  procedure:"Preloaded index and board vectors. Two passes in reversed order with rotating policies, four warm-ups per arm. Uncached dot products. Median and nearest-rank p95. Excludes parsing, network and model loading.",
  results,storage};
save(output,JSON.stringify(report,null,2)+"\n");
console.log(results,storage.revisedExtraGzip);
