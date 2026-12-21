// Separate benchmark for precomputed simulation tables. Isolate the per-policy caches.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { cpus } from "node:os";
import { fileURLToPath } from "node:url";
import { read, save, sha } from "../italian-plus/frozen.mjs";
import { makeBoard } from "../italian-runtime.mjs";
import { bindOwner } from "./binding.mjs";
import { docs, plan } from "./sparse.mjs";

const source=fileURLToPath(import.meta.url);
const frozen=read(docs+"freeze.json");
const selection=sha(readFileSync(docs+"freeze.json"));
const script=sha(readFileSync(source));
const output=docs+"table-timing.json";

async function measure(name) {
  const [first,last]=plan.boards.times;
  const cards=Array.from({length:last-first+1},(_,i)=>makeBoard(first+i).cards);
  const {choose}=await bindOwner(frozen.policies[name]);
  for (let i=0;i<4;i++) choose(cards[i]);
  const timings=[], choices=[];
  for (const order of [cards.keys(),[...cards.keys()].reverse()]) {
    for (const i of order) {
      const t=performance.now();
      const offer=choose(cards[i]);
      timings.push(performance.now()-t);
      const stamp=[offer.clue,offer.number,...offer.intended].join("|");
      if (choices[i]!==undefined) assert.equal(choices[i],stamp);
      else choices[i]=stamp;
    }
  }
  timings.sort((a,b)=>a-b);
  const mid=timings.length/2;
  return {boards:cards.length,trials:timings.length,agreement:1,choices:sha(JSON.stringify(choices)),
    medianMs:(timings[mid-1]+timings[mid])/2,p95Ms:timings[Math.ceil(timings.length*.95)-1]};
}

const name=process.argv[2];
if (name) {
  assert.ok(Object.hasOwn(frozen.policies,name));
  process.stdout.write(JSON.stringify(await measure(name)));
} else if (existsSync(output)) {
  const old=read(output);
  assert.equal(old.selection,selection);
  assert.equal(old.script,script);
  console.log("Using archived table timings");
} else {
  const results={};
  const real=read(docs+"timing.json");
  assert.equal(real.selection,selection);
  for (const id of Object.keys(frozen.policies)) {
    const row=JSON.parse(execFileSync(process.execPath,[source,id]));
    if (real.results[id]) assert.equal(row.choices,real.results[id].choices);
    results[id]=row;
    console.log(id, row.medianMs.toFixed(2), row.p95Ms.toFixed(2));
  }
  save(output,JSON.stringify({selection,script,cpu:cpus()[0].model,node:process.version,
    procedure:"Warm simulation with precomputed score tables. A separate Node process per strategy, four warm-ups and two passes in opposite order. Excludes product dot products, network and model or table loading.",
    results},null,2)+"\n");
}
