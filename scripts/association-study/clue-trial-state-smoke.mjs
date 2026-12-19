// These checks run without any private study assets or browser.
import assert from "node:assert/strict";
import { createClueTrial } from "./clue-trial.mjs";
import { createDecisionReader } from "./decision-reader.mjs";

const trial=createClueTrial();
const order=Array.from({length:9},(_,i)=>24-i);
for(const counts of [order.map(()=>0),order.map((_,i)=>i+1),[1,2,1,3,4,0,6,8,9]]){
  const packed=trial.pack(order,counts);
  for(let n=1;n<=9;n++) assert.deepEqual(trial.unpack(packed,n),
    {ranking:order.slice(0,n),attempts:counts[n-1]});
}
assert.throws(()=>trial.pack([...order.slice(1),order.at(-1)],order.map(()=>0)));
assert.throws(()=>trial.unpack(Buffer.alloc(9,255),9));
assert.throws(()=>trial.unpack(Buffer.alloc(9),2));
const tiny=["friendly","friendly","enemy","neutral","assassin"].map((team,i)=>({word:String(i),team}));
for(const i of [2,3,4]){
  const result=trial.score(tiny,["0","1"],{ranking:[i,0],attempts:2});
  assert.equal(result.stop,tiny[i].team);assert.equal(result.ranked,1);
  assert.equal(result.found,0);assert.equal(result.picked.length,1);
}
assert.equal(trial.score(tiny,["0"],{ranking:[1],attempts:1}).friendly,1);
assert.equal(trial.score(tiny,["0"],{ranking:[1],attempts:1}).found,0);
assert.deepEqual(trial.score(tiny,["0","1"],{ranking:[0,1],attempts:1}),
  {found:1,friendly:1,ranked:2,picked:["0"],top:["0","1"],stop:"pass"});
assert.equal(trial.score(tiny,["0"],{ranking:[0],attempts:0}).stop,"pass");
assert.throws(()=>trial.validate(tiny,{clue:"plant",targets:["4"]}));
assert.throws(()=>trial.validate(tiny,{clue:"plant",targets:["1","1"]}));
assert.throws(()=>trial.validate(tiny,{clue:"plant",targets:["1"],team:"friendly"}));
assert.throws(()=>trial.validate(tiny,{clue:"plant tree",targets:["0"]}));
assert.equal(trial.report([tiny],[null],()=>assert.fail()).gemini.recall,null);

// Missing and skipped clues affect the coverage count, never the paired means.
const answers=[null,{clue:"unknown",targets:["0"]},{clue:"garden",targets:["0","1"]},
  {clue:"river",targets:["0"]}];
const lookups=[];
const result=trial.report(answers.map(()=>tiny),answers,(i,clue,number)=>{
  lookups.push([i,clue,number]);
  if(i===1) return null;
  return {
    gemini:{ranking:[0,1].slice(0,number),attempts:0},
    portable:{ranking:[1,3].slice(0,number),attempts:number},
  };
});
assert.deepEqual(lookups,[[1,"unknown",1],[2,"garden",2],[3,"river",1]]);
assert.deepEqual([result.answered,result.skipped,result.covered,result.targets],[3,1,2,3]);
assert.deepEqual([result.gemini.found,result.gemini.recall,result.gemini.pass],[0,1,2]);
assert.deepEqual([result.portable.found,result.portable.recall,result.portable.neutral],[1,.25,1]);
assert.equal(result.portable.friendly,2);

// Synthetic byte rows. For a two-card target drawn from three words, the
// possible pairs have weights ab, ac and bc. Check the first membership
// probability and the conditional probability of b after choosing a.
const dictionary={cards:Array.from({length:400},(_,i)=>"word"+i),
  clues:Array.from({length:30000},(_,i)=>"clue"+i)};
const data=new Uint8Array(400);
data.set([32,16,0]);
const decision=createDecisionReader(dictionary,()=>data,{first:.5,later:.75});
const query={clue:"CLUE1",number:2,words:["Word2","Word0","Word1"]};
const {ranking,attempts,confidence}=decision(query);
const a=Math.exp(2),b=Math.exp(1);
assert.deepEqual(ranking,[1,2]);
assert.ok(Math.abs(confidence[0]-(a*b+a)/(a*b+a+b))<1e-12);
assert.ok(Math.abs(confidence[1]-b/(b+1))<1e-12);
assert.equal(attempts,1);
const reversed=decision({...query,words:query.words.slice().reverse()});
assert.deepEqual(reversed.ranking,[1,0]);
assert.equal(reversed.attempts,attempts);
assert.deepEqual(reversed.confidence,confidence);
for(const key of ["team","intendedLayoutIds","roles","targets","guesses"]) {
  assert.throws(()=>decision({...query,[key]:[]}),/public/u);
}
assert.throws(()=>decision({...query,clue:"missing"}),/bank/u);
assert.throws(()=>decision({...query,words:["word2","WORD2"]}),/duplicate/u);
assert.throws(()=>decision({...query,number:4}),/count/u);
assert.throws(()=>decision({...query,words:["Word1","Other"]}),/Core/u);
