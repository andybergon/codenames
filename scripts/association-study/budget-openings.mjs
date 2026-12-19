// Vary eligible vocabulary, preserving the 30k calibration and every other setting.
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { loadSearch } from "./listener-search.mjs";
import { isForbiddenClue } from "../../src/model.js";
const cache = ".cache/strategy-study/";
const read = f => JSON.parse(readFileSync(f,"utf8"));
const {clueCorpus:clues} = read(".cache/embedding-experiments/gemma2/terms.json");
const protocol = read("docs/evaluations/association-study/strategy-protocol.json");
const [first,last] = protocol.ranges.confirmation;
const load = name => {
  const games = [];
  for (let i=first-1; i<last; i+=32) {
    const report = read(cache+name+"__mpnet-base__"+i+"-32.json");
    games.push(...report.policies.hybrid.gameResults);
  }
  return games;
};
const base = load("bge-small");
const results = [];
const search = await loadSearch(".",protocol.main,clues);
const followUp = read("docs/evaluations/association-study/sensitivity-protocol.json");
assert.equal(search.identity.implementation,followUp.hashes.implementation);
assert.deepEqual(search.identity.config,protocol.settings);
assert.equal(search.identity.manifest,protocol.hashes.manifest);
const budgets = [3000,10000,20000,30000];
const exclusions = budgets.map(n=>clues.slice(n));
const samples = [];
for (const [i,g] of base.entries()) {
  const turn = g.calibrationTurns[0];
  const options = {};
  assert.equal(g.board,first+i);
  for (let k=0; k<budgets.length; k++) {
    const j = (i+k)%budgets.length;
    const limit = budgets[j];
    const start = performance.now();
    const {suggestions} = search.analyze(turn.words,exclusions[j]);
    const sorted = suggestions.sort((a,b)=>b.utility-a.utility);
    const multi = sorted.find(x=>x.number >=2);
    const best = multi && multi.utility*100 >= sorted[0].utility*100-10 ? multi : sorted[0];
    const ms = performance.now()-start;
    if (limit === 30000 && i>=12) samples.push(ms);
    assert.ok(best && !isForbiddenClue(best.clue,turn.words.map(c=>c.word)));
    assert.ok(clues.indexOf(best.clue) >= 0 && clues.indexOf(best.clue) < limit);
    options[limit] = {clue:best.clue,number:best.number,targets:best.targets.map(t=>t.layoutId),
                      rescue:best.rescued ?? false};
  }
  results.push({board:g.board,words:turn.words,options});
  if (results.length % 64 === 0) console.log(results.length);
}
assert.equal(results.length,last-first+1);
const same = load(protocol.main);
for (let i=0; i<results.length; i++) {
  const t = same[i].calibrationTurns[0];
  const chosen = results[i].options[30000];
  assert.deepEqual(t.words,results[i].words);
  assert.equal(t.clue,chosen.clue);
  assert.deepEqual(t.intendedLayoutIds,chosen.targets);
}
samples.sort((a,b)=>a-b);
const timing = {samples:samples.length,medianMs:samples[Math.floor(samples.length*.5)],
                p95Ms:samples[Math.ceil(samples.length*.95)-1], node:process.version};
writeFileSync(cache+"budget-openings.json",JSON.stringify({results,timing}));
console.log(timing);
