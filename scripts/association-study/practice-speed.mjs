// Match the working demo and the actual simulation on the same first 128 boards.
// Timing is a local Node diagnostic. Never compare a cached selection alone to
// a live selection with its entire vector computation charged to that call.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { createHash } from "node:crypto";
import { createFixedEnglishAnalyzer } from "../../src/model.js";
import { baseline, byWord, choose, index } from "./opening-owners.mjs";
import { loadSearch } from "./partner-plan.mjs";
import { createPracticeEngine } from "./practice-engine.mjs";

const source="docs/evaluations/association-study/";
const cache=".cache/strategy-study/partner/";
const read=f=>JSON.parse(readFileSync(f,"utf8"));
const sha=f=>createHash("sha256").update(readFileSync(f)).digest("hex");
const {words,conflicts}=read(cache+"manifest.json");
const bank=new Float32Array(words.length*index.dimensions);
words.forEach((word,i)=>bank.set(byWord.get(word),i*index.dimensions));
const models={current:"bge-small",greedy:"plan-greedy",planner:"plan-wide"};
const logs=Object.fromEntries(Object.entries(models).map(([k,v])=>[k,
  read(cache+"games/"+v+"__same+fresh__10400-128.json").policies.hybrid.gameResults.map(g=>g.calibrationTurns[0])]));
const count=logs.current.length;
assert.equal(count,128);
const times={};
function push(key,n,i){if(i>=8) (times[key]??=[]).push(n);}
const init={};
let start=performance.now();
const fixed=createFixedEnglishAnalyzer([...byWord.keys()],[...byWord.values()],index);
init.current=performance.now()-start;
const engines={};
for(const name of ["greedy","planner"]){
  start=performance.now();
  engines[name]=await loadSearch(".",models[name],index.clues);
  init[name]=performance.now()-start;
}
const names=Object.keys(models);
const round=x=>Number(x.toFixed(3));
for(let i=0;i<count;i++){
  const board=logs.current[i].words;
  const compare=createPracticeEngine({...index,words,conflicts},index.vectors,bank);
  const local=compare(board,30000);
  for(const [k,v] of Object.entries(local.ms)) push("demo-"+k,v,i);
  push("demo-plannerWithPrep",local.ms.prepare+local.ms.plan,i);
  push("demo-greedyWithPrep",local.ms.prepare+local.ms.greedy,i);
  for(let j=0;j<names.length;j++){
    const name=names[(i+j)%names.length];
    const expected=logs[name][i];
    assert.deepEqual(board,expected.words);
    start=performance.now();
    const pick=name==="current" ? baseline(board,fixed) : choose(engines[name].analyze(board,[]));
    const ms=performance.now()-start;
    push("fixed-"+name,ms,i);
    assert.deepEqual([pick.clue,pick.number,pick.targets.map(t=>t.layoutId)],
      [expected.clue,expected.number,expected.intendedLayoutIds]);
    const opened=name==="current"?local.current:name==="greedy"?local.greedy.turns[0]:local.plan.turns[0];
    assert.deepEqual(opened,{clue:pick.clue,number:pick.number,targets:pick.targets.map(t=>t.word)});
  }
}
const results=Object.fromEntries(Object.entries(times).map(([k,v])=>{
  v.sort((a,b)=>a-b);
  const q=p=>round(v[Math.ceil(p*v.length)-1]);
  return [k,{samples:v.length,medianMs:q(.5),p95Ms:q(.95)}];
}));
const files=["practice-engine.mjs","practice-speed.mjs","partner-plan.mjs","build-practice.mjs","practice-demo.html"];
const report={node:process.version,cpu:cpus()[0].model,initMs:Object.fromEntries(Object.entries(init).map(([k,t])=>[k,round(t)])),
  boards:count, warmups:8, profiles:names, results, offlineHtmlBytes:readFileSync(cache+"compare.html").length,
  scripts:Object.fromEntries(files.map(k=>[k,sha(new URL(k,import.meta.url))])),
  protocol:sha(source+"partner-protocol.json"), bank:sha(cache+"manifest.json"),
  note:"128 identical Core boards, 30k clues. Both paths matched the clue, count and ordered intended words from each stored opening. Fixed timings rotate the order and exclude table setup. Demo timings cover the current live path and a fresh 25-row preparation for the new selectors. Full multi-turn illustrations and UI are excluded. All timings in Node with vectors already available. No network or physical mobile device."};
writeFileSync(source+"practice-speed.json",JSON.stringify(report,null,2)+"\n");
console.log(report.initMs,results);
