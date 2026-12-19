// Private paired clue-writing exercise. Only aggregates and synthetic word
// lists may leave this machine. The online provider is never contacted.
import assert from "node:assert/strict";
import { mkdirSync,readFileSync,writeFileSync } from "node:fs";
import { BOARD_ORDER,createGeneratedBoardState } from "../../src/board-share.js";
import { WORD_SET,LANGUAGE } from "../../src/word-data.js";
import { buildClueLegalityFilter } from "../../src/model.js";
import { chooseBotGuess } from "../../src/play/bots.js";
import { readPack,sha256 } from "../../server/play-pack.js";
import { createCloudEngine } from "../../server/cloud-inference.js";
import { createDecisionReader } from "./decision-reader.mjs";
import { createClueTrial } from "./clue-trial.mjs";

const folder=".cache/strategy-study/clue-trial/";
const mobile=".cache/strategy-study/mobile/norms/";
const ref="docs/evaluations/association-study/";
const read=path=>JSON.parse(readFileSync(path,"utf8"));
const source=name=>readFileSync(new URL(name,import.meta.url),"utf8");
const {pack,unpack,report,policies}=createClueTrial();
const spec=read(ref+"guesser-games-protocol.json");
const inputs=[".cache/play-packs/google.bin",mobile+"decision.bin",mobile+"decision.json",mobile+"lookup.json",
  "src/play/bots.js","src/model.js","server/cloud-inference.js","server/play-pack.js",
  "scripts/association-study/decision-reader.mjs"];
const checked=path=>{
  const data=readFileSync(path);
  assert.equal(sha256(data),spec.hashes[path],path);
  return data;
};
const seedStart=15201;
const boards=Array.from({length:12},(_,i)=>{
  const seed=Buffer.alloc(8);
  seed.write("CODE");
  seed.writeUInt32BE(seedStart+i,4);
  const state=createGeneratedBoardState(seed.toString("base64url"),BOARD_ORDER.RANDOM,
    WORD_SET.OFFICIAL,LANGUAGE.ENGLISH);
  const board=state.cards.map(({word,team})=>({word,team})).sort((a,b)=>a.word<b.word?-1:a.word>b.word?1:0);
  assert.equal(new Set(board.map(c=>c.word)).size,25);
  assert.deepEqual(["friendly","enemy","neutral","assassin"].map(t=>board.filter(c=>c.team===t).length),[9,8,7,1]);
  return board;
});
const dictionary=JSON.parse(checked(mobile+"lookup.json"));
const {clues}=dictionary;
assert.equal(new Set(clues).size,30000);
assert.ok(clues.every(c=>/^[a-z]+$/u.test(c)));
const cueIds=new Map(clues.map((s,i)=>[s,i]));
const stride=policies.length*9;
const context=sha256(JSON.stringify({boards,seedStart,inputs:inputs.map(name=>spec.hashes[name]),
  scoring:sha256(source("clue-trial.mjs")),build:sha256(source("build-clue-trial.mjs"))}));
const forbidden=boards.map(board=>buildClueLegalityFilter(board.map(c=>c.word),"en"));

function readers(){
  for(const path of inputs.slice(4)) checked(path);
  const bank=checked(mobile+"decision.bin");
  const {thresholds}=JSON.parse(checked(mobile+"decision.json"));
  const portable=createDecisionReader(dictionary,i=>bank.subarray(i*400,(i+1)*400),thresholds);
  const google=readPack(checked(inputs[0]),"bge-gemini-google-v1",spec.hashes[inputs[0]]);
  assert.deepEqual(google.index.clues,clues);
  const engine=createCloudEngine(google,()=>{throw Error("Clue must be cached");});
  // No roles or intended words enter either policy. Standard opening scores
  // are public. Keep counting down only while a future pick is possible.
  return async(words,clue)=>{
    const [scores]=await engine.run({action:"human-guess",clues:[clue],words});
    const sorted=scores.map((similarity,layoutId)=>({similarity,layoutId}))
      .sort((a,b)=>b.similarity-a.similarity || (words[a.layoutId]<words[b.layoutId]?-1:1));
    return number=>{
      let attempts=0;
      while(attempts<number){
        const id=chooseBotGuess({candidates:sorted.slice(attempts),clueNumber:number,guessesMade:attempts,
          ownRemaining:9-attempts,opponentRemaining:8});
        if(id===null) break;
        assert.equal(id,sorted[attempts].layoutId);
        attempts++;
      }
      const {ranking,attempts:count}=portable({words,clue,number});
      return {gemini:{ranking:sorted.slice(0,number).map(c=>c.layoutId),attempts},
        portable:{ranking,attempts:count}};
    };
  };
}

async function prepare(){
  const predict=readers();
  const hashes=[];
  let legal=0;
  mkdirSync(folder,{recursive:true});
  for(const [b,board] of boards.entries()){
    const words=board.map(c=>c.word);
    const bytes=Buffer.alloc(stride*clues.length,255);
    let sampled=0;
    for(const [i,clue] of clues.entries()){
      if(forbidden[b](clue)) continue;
      const direct=await predict(words,clue);
      const cases=Array.from({length:9},(_,j)=>direct(j+1));
      for(const [k,key] of policies.entries()){
        const order=cases[8][key].ranking;
        const row=pack(order,cases.map(c=>c[key].attempts));
        for(let j=0;j<cases.length;j++){
          const actual=unpack(row,j+1),expected=cases[j][key];
          assert.equal(actual.attempts,expected.attempts);
          assert.ok(expected.ranking.every((id,n)=>actual.ranking[n]===id));
        }
        bytes.set(row,i*stride+k*9);
      }
      if(sampled<3 || i%2501===0){
        const reversed=words.slice().reverse();
        const check=await predict(reversed,clue);
        for(const [j,test] of cases.entries()){
          const other=check(j+1);
          for(const k of policies){
            assert.equal(test[k].attempts,other[k].attempts);
            assert.deepEqual(test[k].ranking.map(id=>words[id]),other[k].ranking.map(id=>reversed[id]));
          }
        }
        sampled++;
      }
      legal++;
    }
    hashes.push(sha256(bytes));
    writeFileSync(folder+b+".bin",bytes,{mode:0o600});
    console.log("Prepared board",b+1,"of",boards.length);
  }
  const version=sha256(JSON.stringify({context,hashes}));
  const manifest={version,context,hashes,legal,boards:boards.length,seedStart};
  writeFileSync(folder+"manifest.json",JSON.stringify(manifest,null,2)+"\n",{mode:0o600});
  console.log(legal,"legal board-clue pairs,",legal*9*2,"decisions verified");
}

function metadata(){
  const manifest=read(folder+"manifest.json");
  assert.equal(manifest.context,context,"Run --prepare with the current source first");
  assert.equal(manifest.hashes.length,boards.length);
  assert.equal(manifest.version,sha256(JSON.stringify({context,hashes:manifest.hashes})));
  return manifest;
}

function render(){
  const {version,hashes}=metadata();
  // One 18-byte pair is exactly 24 base64 characters. Decode only the clue
  // being tested, with no full-bank allocation on a phone.
  const chunks=hashes.map((hash,b)=>{
    const bytes=readFileSync(folder+b+".bin");
    assert.equal(sha256(bytes),hash);
    assert.equal(bytes.length,clues.length*stride);
    return '<script type="application/octet-stream" id="board-'+b+'">'+bytes.toString("base64")+'</script>';
  });
  const html=source("clue-trial.html")
    .replace("/* styles */",()=>source("mobile-demo.html").split("<style>")[1].split("</style>")[0])
    .replace("/* scoring */",()=>createClueTrial.toString())
    .replace("/* exercise */",()=>JSON.stringify({version,boards,clues}).replaceAll("<","\\u003c"))
    .replace("<!-- predictions -->",()=>chunks.join("\n"));
  assert.ok(html.includes(version) && html.includes(createClueTrial.toString()));
  writeFileSync(folder+"compare.html",html,{mode:0o600});
  console.log("Wrote",folder+"compare.html",Buffer.byteLength(html),"bytes");
}

async function rescore(file){
  const payload=read(file);
  assert.deepEqual(Object.keys(payload).sort(),["answers","version"]);
  assert.equal(payload.version,metadata().version);
  const {answers}=payload;
  const predict=readers();
  const requests=[];
  report(boards,answers,(i,clue,count)=>{
    if(cueIds.has(clue)) {
      assert.ok(!forbidden[i](clue),"Illegal clue");
      requests.push({i,clue,count});
    }
    return null;
  });
  const plans=new Map();
  for(const {i,clue,count} of requests){
    const reader=await predict(boards[i].map(c=>c.word),clue);
    plans.set(i,reader(count));
  }
  const {rows,...summary}=report(boards,answers,i=>plans.get(i)??null);
  console.log(JSON.stringify({submitted:rows.length,...summary},null,2));
}

switch (process.argv[2]){
  case "--prepare": await prepare();break;
  case "--render": render();break;
  case "--score": await rescore(process.argv[3]);break;
  default: throw Error("Use --prepare, --render or --score followed by a response path");
}
