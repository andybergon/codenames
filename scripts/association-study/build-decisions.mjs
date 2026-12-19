// Build the compact private exercise and check all in-bank replays against
// the independent Python implementation before writing the browser file.
import { createHash } from "node:crypto";
import { readFileSync,writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createDecisionReader } from "./decision-reader.mjs";

const norms=process.argv.includes("--norms");
const dir=".cache/strategy-study/mobile/"+(norms?"norms/":"");
const out="docs/evaluations/association-study/";
const input=out+(norms?"portable-decisions.json":"decisions.json");
const sha=b=>createHash("sha256").update(b).digest("hex");
const source=k=>readFileSync(new URL(k,import.meta.url),"utf8");
const check=(file,hash)=>{
  const raw=readFileSync(dir+file);
  assert.equal(sha(raw),hash);
  return raw;
};
const report=JSON.parse(readFileSync(input));
const {files}=report;
const header=JSON.parse(check("decision.json",files.thresholds));
assert.equal(header.version,1);
assert.equal(header.model,norms?"mobileNorms":"mobile");
const dictionary=JSON.parse(check("lookup.json",header.lookup));
const bank=check("decision.bin",files.bank);
const cases=JSON.parse(check("decision-replay.json",files.publicReplay));
assert.equal(files.bank,header.hash);
assert.equal(bank.length,12000000);
assert.equal(cases.length,report.crossed.covered);
const load=i=>bank.subarray(i*400,(i+1)*400);
const read=createDecisionReader(dictionary,load,header.thresholds);
const times=[];
let maxError=0;
for(const {words,number,clue,attempts,ranking,confidence} of cases) {
  const start=performance.now();
  const actual=read({words,number,clue});
  times.push((performance.now()-start)*1000);
  assert.deepEqual(actual.ranking,ranking);
  assert.equal(actual.attempts,attempts);
  const reverse=words.slice().reverse();
  const reversed=read({clue,number,words:reverse});
  assert.equal(reversed.attempts,attempts);
  assert.deepEqual(reversed.ranking.map(i=>reverse[i]),ranking.map(i=>words[i]));
  assert.deepEqual(actual.confidence,reversed.confidence);
  for(const [i,v] of confidence.entries()) maxError=Math.max(maxError,Math.abs(actual.confidence[i]-v));
}
assert.ok(maxError<1e-10);
const demo={clue:"apple",number:2,words:["pie","kiwi","orange"]};
for(const key of ["roles","targets","answers","guesses","team","avoid","vet"]){
  assert.throws(()=>read({...demo,[key]:[]}),/public/u);
}
for (const n of [0,4,.5,null,NaN]) assert.throws(()=>read({...demo,number:n}),/count/u);
assert.throws(()=>read({...demo,words:["pie","PIE"]}),/duplicate/u);
assert.throws(()=>read({...demo,clue:"uncached-query"}),/bank/u);
assert.throws(()=>createDecisionReader(dictionary,load,{first:-1,later:0}),/table/u);
assert.throws(()=>createDecisionReader(dictionary,()=>new Uint8Array(399),header.thresholds)(demo),/row/u);
const tie=createDecisionReader(dictionary,()=>new Uint8Array(400),{first:0,later:0});
assert.deepEqual(tie(demo).ranking.map(i=>demo.words[i]),["kiwi","orange"]);
const timed=times.slice(64).sort((a,b)=>a-b);
const pct=p=>Number(timed[Math.ceil(timed.length*p)-1].toFixed(3));
const rows=96;
const blocks=[];
for(let i=0;i<dictionary.clues.length;i+=rows){
  const block=bank.subarray(i*400,(i+rows)*400).toString("base64");
  blocks.push('<script type="application/octet-stream" id="bytes-'+(i/rows)+'">'+block+'</script>');
}
const style=source("mobile-demo.html").match(/<style>([\s\S]*?)<\/style>/u)[1];
const html=source("decision-demo.html")
  .replace("Qwen and word associations",norms?"Qwen and word associations including Small World of Words":"Qwen and word associations")
  .replace("/* common styles */",()=>style)
  .replace("/* public decision */",()=>source("decision-reader.mjs").replace("export function","function"))
  .replace("/* private dictionary */",()=>JSON.stringify(dictionary).replaceAll("<","\\u003c"))
  .replace("/* page length */",()=>String(rows))
  .replace("/* thresholds */",()=>JSON.stringify(header.thresholds))
  .replace("<!-- private tables -->",()=>blocks.join("\n"));
const page=dir+"decide.html";
writeFileSync(page,html,{mode:0o600});
const record={node:process.version,queries:cases.length,thresholds:header.thresholds,
  checks:"All top-N cards and attempt counts matched Python. Reversing the board preserved scores, attempts and ordered words. Reject hidden fields and unknown words.",
  maxProbabilityDifference:maxError,source:sha(readFileSync(input)),model:header.model,
  bytes:Buffer.byteLength(html),timing:{medianUs:pct(.5),p95Us:pct(.95),calls:timed.length},
  scope:"Node with rows in memory, first 64 queries skipped. Excludes parsing the HTML, loading data and rendering.",
  scripts:Object.fromEntries(["build-decisions.mjs","decision-demo.html","mobile-demo.html",
    "decision-reader.mjs"].map(k=>[k,sha(source(k))]))};
writeFileSync(out+(norms?"portable-node.json":"decision-node.json"),JSON.stringify(record,null,2)+"\n");
console.log(page,record.queries,record.timing,record.maxProbabilityDifference);
