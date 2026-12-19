// Only hand-constructed cases may be included in the chart. The interactive
// CLI prints the result to stdout without appending queries to the fixture.
import { readFileSync,writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { readPack,sha256 } from "../../server/play-pack.js";
import { createCloudEngine } from "../../server/cloud-inference.js";
import { createDecisionReader } from "./decision-reader.mjs";
import { planGuesses } from "./compact-guesser.mjs";
import { chooseBotGuess, createSeededRandom } from "../../src/play/bots.js";

const source=".cache/strategy-study/mobile/norms/";
const out="docs/evaluations/association-study/";
const read=f=>JSON.parse(readFileSync(f,"utf8"));
const meta=read(source+"decision.json");
const files=read(out+"portable-decisions.json").files;
const raw=readFileSync(source+"decision.bin");
const lookup=readFileSync(source+"lookup.json");
assert.equal(sha256(raw),files.bank);
assert.equal(sha256(lookup),meta.lookup);
assert.equal(sha256(readFileSync(source+"decision.json")),files.thresholds);
const readTable=createDecisionReader(JSON.parse(lookup),i=>raw.subarray(400*i,400*i+400),meta.thresholds);
const google=readPack(readFileSync(".cache/play-packs/google.bin"),"bge-gemini-google-v1",
   read(out+"graph-pack.json").files.v1.sha256);
const engine=createCloudEngine(google,()=>{throw Error("No external lookups");});

async function compare(input){
  assert.deepEqual(Object.keys(input).sort(),["clue","number","words"]);
  const {number}=input, clue=input.clue.trim().toLowerCase();
  const words=input.words.map(w=>w.trim().replace(/\s+/gu," ").toUpperCase());
  const {ranking,attempts}=readTable({clue,number,words});
  const [scores]=await engine.run({action:"human-guess",clues:[clue],words});
  const direct=scores.map((_,i)=>i).sort((a,b)=>scores[b]-scores[a] || words[a].localeCompare(words[b]));
  const chosen=planGuesses(scores.map(direct=>({direct,corrected:direct})),number,1);
  assert.deepEqual(direct.slice(0,chosen.length),chosen);
  const describe=(ids,count)=>({top:ids.slice(0,number).map(i=>words[i]),attempts:count});
  return {clue,number,words,gemini:describe(direct,chosen.length),portable:describe(ranking,attempts)};
}
// Measure an in-memory first pick on identical 25-card inputs. The clues are
// sampled independently of the cards. These queries carry no quality labels.
async function timeReaders(){
  const {cards,clues}=JSON.parse(lookup);
  const seed="guesser-reader-speed-v1";
  const random=createSeededRandom(seed);
  const queries=Array.from({length:512},()=>{
    const words=new Set();
    while(words.size<25) words.add(cards[Math.floor(random()*cards.length)]);
    let clue;
    do clue=clues[Math.floor(random()*clues.length)]; while(words.has(clue));
    return {clue,number:2,words:[...words].sort()};
  });
  const methods={
    async gemini({clue,number,words}){
      const [scores]=await engine.run({action:"human-guess",clues:[clue],words});
      return chooseBotGuess({candidates:scores.map((similarity,layoutId)=>({layoutId,similarity})),
        clueNumber:number,guessesMade:0,ownRemaining:9,opponentRemaining:8});
    },
    async portable(query){
      const {ranking,attempts}=readTable(query);
      return attempts?ranking[0]:null;
    },
  };
  const timing={},keys=Object.keys(methods);
  const rounds=8;
  for(const key of keys){
    const choices=[];
    for (const q of queries) choices.push(await methods[key](q));
    timing[key]={choices,samples:[]};
  }
  for(let turn=0;turn<rounds;turn++){
    for(const [i,query] of queries.entries()){
      for(const key of (i+turn)%2?keys:keys.slice().reverse()){
        const run=methods[key], start=performance.now();
        const choice=await run(query);
        const elapsed=(performance.now()-start)*1000;
        assert.equal(choice,timing[key].choices[i]);
        timing[key].samples.push(elapsed);
      }
    }
  }
  const stats={};
  for(const key of keys){
    const values=timing[key].samples.sort((a,b)=>a-b);
    const percentile=q=>Number(values[Math.ceil(q*values.length)-1].toFixed(3));
    stats[key]={calls:values.length,medianUs:percentile(.5),p95Us:percentile(.95)};
  }
  const result={node:process.version,seed,queries:queries.length,rounds,stats,
    boardHash:sha256(JSON.stringify(queries)),source:sha256(readFileSync(new URL(import.meta.url))),
    scope:"Local in-memory first pick or pass on 25 random cards with an unrelated two-card clue. Warm all 512 queries, then alternate method order. Excludes parsing, setup, network and rendering. All measured choices matched the warmup."};
  writeFileSync(out+"guesser-speed.json",JSON.stringify(result,null,2)+"\n");
}
if(process.argv[2]==="--timing"){
  await timeReaders();
}else if(process.argv[2]==="--examples"){
  const cases={
    apple:"MAPLE PIE ORANGE BERRY KIWI ROBOT MOON SHARK KING",
    orbit:"MOON STAR RING CIRCLE ALIEN SATELLITE SHIP MERCURY SPIDER WATCH",
    bat:"BALL CLUB BUG STADIUM FLY WITCH GLOVE NIGHT PITCH STICK",
    royal:"CAPITAL LONDON SHIP KING PRINCESS FRANCE QUEEN KNIGHT PLANE RING STAR CROWN"
  };
  const examples=[];
  for(const [clue,cards] of Object.entries(cases)){
    const words=cards.split(" ");
    const result=await compare({clue,words,number:2});
    const reversed=await compare({clue,words:words.slice().reverse(),number:2});
    for(const key of ["gemini","portable"]) assert.deepEqual(result[key],reversed[key]);
    examples.push(result);
  }
  const doc={scope:"Constructed examples. No scoring key or test outcomes. Each later pick assumes all previous picks succeeded.",
    source:sha256(readFileSync(new URL(import.meta.url))),examples};
  writeFileSync(out+"decision-examples.json",JSON.stringify(doc,null,2)+"\n");
}else if(!process.argv[2]){
  console.log(JSON.stringify(await compare(read(0)),null,2));
}else throw Error("Provide a public clue, count and words on stdin or use --examples or --timing");
