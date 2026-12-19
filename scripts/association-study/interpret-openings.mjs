// Apply the frozen four-listener Owner to the exact openings used by the
// three BGE policies. Keep roles in the private scoring file only.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { choose, search } from "./opening-owners.mjs";
import { isForbiddenClue } from "../../src/model.js";
import { batch, check } from "./summarize-strategies.mjs";

const schedule=JSON.parse(readFileSync("docs/evaluations/association-study/vocabulary-protocol.json","utf8"));
const plan={...schedule.common,vocabulary:30000,
  hashes:{...schedule.common.hashes,...schedule.tables[30000].hashes}};
const records=schedule.owners.map(o=>batch(o,"same",plan.ranges.confirmation,true,{plan,mode:"fresh"}));
for (const r of records) check(records[0],r);
const cases=[];
for (let i=0;i<records[0].games.length;i++) {
  const turns=records.map(r=>r.games[i].calibrationTurns[0]);
  const {words}=turns[0];
  const result=choose(search.analyze(words,[]));
  const options=Object.fromEntries(schedule.owners.map((owner,j)=>[owner,{
    clue:turns[j].clue,number:turns[j].number,targets:turns[j].intendedLayoutIds}]));
  options.four={clue:result.clue,number:result.number,targets:result.targets.map(t=>t.layoutId)};
  for(const entry of Object.values(options)) {
    assert.equal(entry.number,entry.targets.length);
    assert.ok(!isForbiddenClue(entry.clue,words.map(t=>t.word)));
    assert.ok(entry.targets.every(id=>words.some(w=>w.team==="friendly" && w.layoutId===id)));
  }
  cases.push({board:records[0].games[i].board,words,options});
}
assert.equal(cases.length,512);
writeFileSync(".cache/strategy-study/public-pressure.json",JSON.stringify(cases),{mode:0o600});
console.log(cases.length,"paired opening keys, four policies");
