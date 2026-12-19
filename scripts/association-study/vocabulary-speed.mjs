// Time the same 25-card openings with all five vocabulary sizes. No network.
// Measure live current, blocked row preparation + each new decision rule, and
// the decision alone. Never time a continuation or a file read as a selection.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { createHash } from "node:crypto";
import { hydrateClueShards } from "../../src/clue-index.js";
import { byWord, manifestBytes } from "./opening-owners.mjs";
import { createPracticeEngine } from "./practice-engine.mjs";

const source="docs/evaluations/association-study/";
const cache=".cache/strategy-study/partner/";
const read=f=>JSON.parse(readFileSync(f,"utf8"));
const sha=f=>createHash("sha256").update(readFileSync(f)).digest("hex");
const protocol=read(source+"vocabulary-protocol.json");
const {owners,sizes}=protocol;
assert.deepEqual(owners,["bge-small","plan-greedy","plan-wide"]);
const {words,conflicts}=read(cache+"100000/manifest.json");
const manifest=JSON.parse(manifestBytes);
const index=hydrateClueShards(manifest,
  manifest.shards.map(s=>read("public/data/model-lab/bge-small/"+s.file)),100000);
const bank=new Float32Array(words.length*index.dimensions);
words.forEach((word,i)=>bank.set(byWord.get(word),i*index.dimensions));
const all=Object.fromEntries(sizes.map(n=>[n,owners.map(id=>
  read(cache+"tiers/"+n+"/"+id+"__same+fresh__12200-128.json")
    .policies.hybrid.gameResults.map(g=>g.calibrationTurns[0]))]));
const first=all[30000][0];
const count=128, warmups=8, results={};
assert.equal(first.length,count);
for(let i=0;i<count;i++){
  const board=first[i].words;
  for(let j=0;j<sizes.length;j++){
    const n=sizes[(j+i)%sizes.length];
    const engine=createPracticeEngine({...index,words,conflicts},index.vectors,bank);
    const {ms,current,greedy,plan}=engine(board,n);
    [current,greedy.turns[0],plan.turns[0]].forEach((choice,k)=>{
      const expected=all[n][k][i];
      assert.deepEqual(board,expected.words);
      const targets=expected.intendedLayoutIds.map(id=>board.find(w=>w.layoutId===id).word);
      assert.deepEqual(choice,{clue:expected.clue,number:expected.number,targets},
        "Mismatch "+[n,i,owners[k]].join(" / "));
    });
    if (i<warmups) continue;
    const timings=results[n]??={};
    const values={current:ms.current,prepare:ms.prepare,greedy:ms.prepare+ms.greedy,
      planner:ms.prepare+ms.plan,greedySelection:ms.greedy,plannerSelection:ms.plan};
    for (const [k,v] of Object.entries(values)) (timings[k]??=[]).push(v);
  }
  if(i%16===15)console.log("Checked",i+1,"boards at all sizes");
}
for (const n of sizes) {
  for (const [key,v] of Object.entries(results[n])) {
    v.sort((a,b)=>a-b);
    const q=p=>Number(v[Math.ceil(p*v.length)-1].toFixed(3));
    results[n][key]={samples:v.length,medianMs:q(.5),p95Ms:q(.95)};
  }
  console.log(n,results[n].current.medianMs,results[n].greedy.medianMs,results[n].planner.medianMs);
}
const files=["practice-engine.mjs","vocabulary-speed.mjs","partner-plan.mjs"];
const report={node:process.version,cpu:cpus()[0].model,boards:count,warmups,owners,
  matches:count*sizes.length*owners.length,protocol:sha(source+"vocabulary-protocol.json"),
  manifest:sha(cache+"100000/manifest.json"),results,
  scripts:Object.fromEntries(files.map(k=>[k,sha(new URL(k,import.meta.url))])),
  note:"Rotate sizes on 128 matched Core openings. Each trial starts with the embeddings ready and an empty hand cache. Current runs first, followed by one preparation used by both alternatives. Greedy and planner timings each include the full preparation. Matches cover clue, number and ordered intended words. No load, continuation, network or rendering time. Local Node. No physical phone."};
writeFileSync(source+"vocabulary-speed.json",JSON.stringify(report,null,2)+"\n");
