// Compare the cost of choosing a clue after local initialization. The byte
// selector reads only the visible rows. Their IO stays in its timed call.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { analyzeEmbeddedBoard, createFixedEnglishAnalyzer, isForbiddenClue } from "../../src/model.js";
import { baseline, byWord, choose, protocol, search, index } from "./opening-owners.mjs";
import { loadSearch } from "./listener-search.mjs";

const source = "docs/evaluations/association-study/";
const read = f=>JSON.parse(readFileSync(f,"utf8"));
const followUp = read(source+"sensitivity-protocol.json");
const start = protocol.ranges.confirmation[0]-1;
const sample = name=>Array.from({length:4},(_,j)=>{
  const path = ".cache/strategy-study/"+name+"__mpnet-base__"+(start+j*32)+"-32.json";
  return read(path).policies.hybrid.gameResults.map(g=>g.calibrationTurns[0]);
}).flat();
const current = sample("bge-small"), predicted = sample("four");
const round = value=>Number(value.toFixed(3));
const init = {};
let begin = performance.now();
const fixed = createFixedEnglishAnalyzer([...byWord.keys()],[...byWord.values()],index);
init.fixed = round(performance.now()-begin);
begin = performance.now();
const reload = await loadSearch(".","four",index.clues);
init.four = round(performance.now()-begin);
assert.deepEqual(reload.identity,search.identity);
begin = performance.now();
const bytes = await loadSearch(".","four-byte",index.clues);
init.byte = round(performance.now()-begin);
assert.equal(bytes.identity.pack,followUp.hashes.pack);
assert.equal(bytes.identity.decoder,followUp.hashes.decoder);
assert.throws(()=>fixed([{word:"absent from the set"}]), /Unknown fixed/);
assert.throws(()=>fixed([],{language:"it"}), /unscaled/);
assert.throws(()=>fixed([],{similarityCalibration:{scale:2,offset:0}}), /unscaled/);
assert.throws(()=>createFixedEnglishAnalyzer(["A","A"],[[],[]],index),/Invalid fixed/);
for (let i=0;i<16;i++) {
  const {words,clue} = current[i];
  const board = words.map((w,j)=>({...w,done:(i+j)%5===0})).reverse();
  const options = {language:"en",limit:6,excludedClues:[clue.toUpperCase(),predicted[i].clue]};
  const reference = analyzeEmbeddedBoard(board,board.map(c=>byWord.get(c.word)),index,options);
  assert.deepEqual(fixed(board,options),reference);
}
const selectors = {
  live: board=>baseline(board),
  fixed: board=>baseline(board,fixed),
  four: board=>choose(reload.analyze(board,[])),
  byte: board=>choose(bytes.analyze(board,[])),
};
const names = Object.keys(selectors);
const warmups = 8;
const samples = Object.fromEntries(names.map(k=>[k,[]]));
let same = 0;
for (let i=0;i<current.length;i++) {
  const board = current[i].words;
  assert.deepEqual(board,predicted[i].words);
  const picks = {};
  for (let j=0;j<names.length;j++) {
    const k=names[(i+j)%names.length];
    const t=performance.now();
    const pick = selectors[k](board);
    const elapsed=performance.now()-t;
    if (i>=warmups) samples[k].push(elapsed);
    const actual = [pick.clue,pick.number,pick.targets.map(x=>x.layoutId)];
    assert.ok(!isForbiddenClue(pick.clue,board.map(c=>c.word)));
    picks[k] = actual;
    if (k==="byte") continue;
    const target = k==="four" ? predicted[i] : current[i];
    assert.deepEqual(actual,[target.clue,target.number,target.intendedLayoutIds]);
  }
  same += Number(JSON.stringify(picks.four)===JSON.stringify(picks.byte));
}
bytes.close();
const results = {};
for (const [k,v] of Object.entries(samples)) {
  v.sort((a,b)=>a-b);
  const pct = p=>round(v[Math.ceil(p*v.length)-1]);
  results[k]={samples:v.length,medianMs:pct(.5),p95Ms:pct(.95)};
}
const out = {node:process.version,cpu:cpus()[0].model,initMs:init,results,boards:current.length,warmups,
  byteSameClueCountAndOrderedTargets:same,partialBoardFullParity:16,hashes:followUp.hashes,
  scope:"128 identical Core openings, rotating method order. Initialization measured once on warm disk. Excludes shared BGE index, embedding and board hydration. Live BGE computes scores. Fixed BGE prepares a 48 MB matrix and conflicts. Four reads four float tables. Byte includes reads for fresh rows and retains surviving rows. No network."};
writeFileSync(source+"fixed-speed.json",JSON.stringify(out,null,2)+"\n");
console.log(init,results,same);
