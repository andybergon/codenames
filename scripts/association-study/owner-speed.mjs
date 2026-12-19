// Compare the work of selecting one clue. Only board scores for the baseline and
// 30k precomputed association tables for the candidate are in memory on entry.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { arch, cpus } from "node:os";
import { baseline, choose, protocol, search, index, manifestBytes, identity } from "./opening-owners.mjs";

const cache = ".cache/strategy-study/";
const out = "docs/evaluations/association-study/";
const read = f=>JSON.parse(readFileSync(f,"utf8"));
const sha = bytes=>createHash("sha256").update(bytes).digest("hex");
const [first] = protocol.ranges.confirmation;
const current = protocol.reference[0];
function turns(name) {
  return Array.from({length:4},(_,j)=>{
    const file = cache+name+"__mpnet-base__"+(first-1+j*32)+"-32.json";
    return read(file).policies.hybrid.gameResults.map(g=>g.calibrationTurns[0]);
  }).flat();
}
const expected = {[current]:turns(current),[protocol.main]:turns(protocol.main)};
const samples = {[current]:[],[protocol.main]:[]};
const warmups = 8;
const count = expected[current].length;
for (let i=0; i<count; i++) {
  const board = expected[current][i].words;
  assert.deepEqual(board,expected[protocol.main][i].words);
  const owners = [current,protocol.main];
  if (i%2===1) owners.reverse();
  for (const owner of owners) {
    const start = performance.now();
    const pick = owner===current ? baseline(board) : choose(search.analyze(board,[]));
    const elapsed = performance.now()-start;
    if (i>=warmups) samples[owner].push(elapsed);
    const exp = expected[owner][i];
    assert.equal(pick.clue,exp.clue);
    assert.equal(pick.number,exp.number);
    assert.deepEqual(pick.targets.map(t=>t.layoutId),exp.intendedLayoutIds);
  }
}
function summary(xs) {
  xs.sort((a,b)=>a-b);
  const percentile = p=>Number(xs[Math.ceil(xs.length*p)-1].toFixed(3));
  return {samples:xs.length,medianMs:percentile(.5),p95Ms:percentile(.95)};
}
const report = {environment:{node:process.version,platform:process.platform,arch:arch(),cpu:cpus()[0].model},
  scope:"Single team opening selection. One warm process. Excludes model load, board embedding and IO. Alternating order. Local computer may be under concurrent load.",
  firstBoard:first, boards:count, warmups, vocabulary:index.clues.length, cards:25,
  parity:"Clue, number and ordered intended IDs matched full-game records for every selection.",
  files:{helper:sha(readFileSync(new URL("opening-owners.mjs",import.meta.url))),
    adapter:sha(readFileSync(new URL(import.meta.url))),manifest:sha(manifestBytes),boardCache:identity.key,
    implementation:search.identity.implementation,bank:search.identity.manifest},
  results:Object.fromEntries(Object.entries(samples).map(([m,v])=>[m,summary(v)]))};
writeFileSync(out+"owner-speed.json",JSON.stringify(report,null,2)+"\n");
console.log(report.environment,report.results);
