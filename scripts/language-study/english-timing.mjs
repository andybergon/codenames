// Compare warm scoring overhead. CLI process times are captured separately by play_cli.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { DEFAULT_PLAY_BOT_SETTINGS } from "../../src/play/settings.js";
import { loadPartnerEngine } from "../../server/partner-engine.js";
import { baseline } from "../association-study/opening-owners.mjs";

const dir=".cache/treats-language/en/";
const read=f=>JSON.parse(readFileSync(dir+f+".json","utf8"));
const offers=read("offers");
const start=performance.now();
const engine=await loadPartnerEngine(".");
const engineLoad=performance.now()-start;
const {missedTargetTiming:timing,multiTolerance:tolerance}=DEFAULT_PLAY_BOT_SETTINGS;
const choices={
  four:({cards})=>engine.run({action:"four",cards,excluded:[],missed:[],timing,tolerance}).selected,
  bge:({cards})=>baseline(cards),
  combined:({words,turns})=>engine.run({action:"interpret",words,turns})[0]
};
const timings=Object.fromEntries(Object.keys(choices).map(k=>[k,[]]));
for (let i=-3;i<offers.length;i++) {
  const {cards,options}=offers[Math.max(i,0)];
  const words=cards.map(c=>c.word);
  const {clue,number}=options.four;
  const args={cards,words,turns:[{clue,number,remaining:words.map((_,j)=>j)}]};
  for (const key of i%2?["four","bge","combined"]:["combined","bge","four"]) {
    const t=performance.now();
    const result=choices[key](args);
    const elapsed=performance.now()-t;
    if (key==="combined") assert.equal(result.ranking.length,number);
    else assert.deepEqual([result.clue,result.number],[options[key].clue,options[key].number]);
    if (i>=0) timings[key].push(elapsed);
  }
}
writeFileSync(dir+"timing.json",JSON.stringify({engineLoad,timings,node:process.version}),{mode:0o600});
for (const [k,v] of Object.entries(timings)) console.log(k,"median ms",v.sort((a,b)=>a-b)[32]);
