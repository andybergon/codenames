// Pair every setting by board. Fail on any unplanned change to the comparison.
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { stableFingerprint } from "../benchmark-configuration.mjs";
import { batch, check, contrast } from "./summarize-strategies.mjs";

const out = "docs/evaluations/association-study/";
const read = file => JSON.parse(readFileSync(file, "utf8"));
const schedule = read(out+"vocabulary-protocol.json");
const {common, sizes, owners, reference, main} = schedule;
const mode = "fresh";
const pairs = (keys,cb)=>Object.fromEntries(keys.map(k=>[k,cb(k)]));
const stage = process.argv[2];
assert.ok(["preflight","confirmation"].includes(stage));
function load(size, owner) {
  const plan = {...common, vocabulary:size, hashes:{...common.hashes,...schedule.tables[size].hashes}};
  const run = batch(owner,"same",plan.ranges[stage],true,{plan, mode});
  const c = run.common;
  assert.equal(c.operative.partnerPolicy.fixedEnglishBge,size<=30000);
  assert.equal(c.spymaster.modelIndex.manifestSha256,common.indexes.same);
  assert.deepEqual(c.spymaster.modelIndex.selectedShards,c.operative.modelIndex.selectedShards);
  if (owner!==reference) {
    // Specialist forecast is a deterministic check, not an observed risk.
    delete run.profile.meanWorstVet;
    delete run.profile.maxWorstVet;
  }
  // The initial harness check predates the 100k provenance correction.
  // Fresh checkouts only have the experiments specified by the protocol.
  if (stage==="preflight" && existsSync(".cache/strategy-study/partner/prefreeze/protocol.json")) {
    const old = read(".cache/strategy-study/partner/prefreeze/"+size+"/"+owner+"__same+fresh__12150-2.json");
    assert.deepEqual(old.policies.hybrid.gameResults,run.games);
  }
  return run;
}
function comparable(run) {
  const c = structuredClone(run.common);
  const size = c.spymaster.vocabularySize;
  const bank = c.spymaster.modelIndex.selectedShards;
  assert.deepEqual(bank,full.filter(s=>s.start<size));
  delete c.operative.modelIndex.selectedShards;
  delete c.spymaster.modelIndex.selectedShards;
  delete c.spymaster.vocabularySize;
  delete c.operative.partnerPolicy.fixedEnglishBge;
  return {...run,common:c};
}
function paired(a,b) {
  const effect = contrast(comparable(a),comparable(b));
  return {effects:pairs(Object.keys(effect.metrics),field=>effect.metrics[field].delta),
    gates:effect.gates,safety:effect.safety};
}
const runs = pairs(sizes,n=>pairs(owners,o=>load(n,o)));
const full = runs[sizes.at(-1)][reference].common.spymaster.modelIndex.selectedShards;
const measured = pairs(sizes,n=>{
  const cells=runs[n];
  for (const owner of owners) {
    check(cells[reference],cells[owner]);
    check(comparable(runs[30000][owner]),comparable(cells[owner]));
  }
  console.log(n, ...owners.map(o=>[o,cells[o].profile.rate,cells[o].profile.vet]));
  if (stage==="preflight") return null;
  return {profiles:pairs(owners,o=>cells[o].profile),
    vsCurrent:pairs(owners.filter(o=>o!==reference),o=>paired(cells[reference],cells[o])),
    vs30k:n===30000 ? null : pairs(owners,o=>paired(runs[30000][o],cells[o])),
    planVsGreedy:paired(cells["plan-greedy"],cells[main])};
});
if (stage==="confirmation") {
  const report={protocol:stableFingerprint(schedule),range:common.ranges.confirmation,
    games:owners.length*sizes.length*(common.ranges.confirmation[1]-common.ranges.confirmation[0]+1),
    method:"Cells use fresh BGE clues on paired boards. Changes use the referenced comparator as baseline. 10000 whole-board resamples. Nominal 95% intervals per comparison.",
    shards:full,measured};
  writeFileSync(out+"vocabulary-games.json",JSON.stringify(report,null,2)+"\n");
}
