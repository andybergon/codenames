// Compare identical public positions at different stages. This is a cheap
// screen for pass-related failures, never a substitute for complete games.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { analyzeEmbeddedBoard } from "../../src/model.js";
import { chooseBotGuess, evaluateBotClue } from "../../src/play/bots.js";
import { dir, language, byWord, settings, createIndex, makeBoard } from "./italian-runtime.mjs";

const actors = ["e5", "bge3", "qwen", "labse"];
const matrices=Object.fromEntries(actors.map(k=>{
  const data=readFileSync(dir+"matrix-"+k+".bin");
  return [k,new Float32Array(data.buffer,data.byteOffset,data.length/4)];
}));
const ids=new Map(createIndex("e5",10000).clues.map((w,i)=>[w,i]));
const [first,last]=JSON.parse(readFileSync("docs/evaluations/language-study/owner-protocol.json")).development.additional;
const count=135;
assert.ok(first+count-1<=last);
const positions=Array.from({length:count},(_,i)=>{
  const {cards}=makeBoard(first+i);
  const own=9-i%9;
  const left={friendly:own,enemy:Math.max(1,Math.min(8,own-1+(Math.floor(i/9)%3))),neutral:7,assassin:1};
  const visible=cards.filter(c=>left[c.team]-->0);
  const board=visible.map(c=>ids.get(c.word.toLowerCase()));
  assert.ok(board.every(x=>x>=0 && x<800));
  return {ownRemaining:own,opponentRemaining:visible.filter(c=>c.team==="enemy").length,
    visible,board,vectors:visible.map(c=>byWord.get(c.word.toLowerCase()))};
});

function evaluate(key) {
  const index=createIndex(key,10000);
  const results={};
  for (const {ownRemaining,opponentRemaining,visible,board,vectors} of positions) {
    const analysis=analyzeEmbeddedBoard(visible,vectors,index,{language,limit:6,excludedClues:[]});
    const {selected}=evaluateBotClue({analysis,ownRemaining,opponentRemaining,
      policy:settings.cluePolicy,multiTolerance:settings.multiTolerance,freshTargetCount:ownRemaining});
    assert.ok(selected);
    const {number,clue}=selected;
    const row=ids.get(clue.toLowerCase());
    assert.ok(row<10000);
    for (const name of actors) {
      const t=results[name]??={positions:0,correct:0,wrong:0,neutral:0,vet:0,pass:0,multi:0};
      t.positions++;
      t.multi+=Number(number>1);
      const candidates=board.map((column,layoutId)=>{
        const direct=matrices[name][800*row+column];
        const similarity=name==="e5" && index.italianLinks
          ? index.italianLinks.score(row,column,direct) : direct;
        return {layoutId,similarity};
      });
      // Only public scores and counts enter the operative decision.
      for (let i=0;i<number;i++) {
        const id=name==="e5" ? chooseBotGuess({aggression:settings.operativeAggression,
          candidates,guessesMade:i,clueNumber:number,noise:settings.operativeNoise,
          ownRemaining:ownRemaining-i,opponentRemaining}) :
          candidates.reduce((x,y)=>x.similarity>=y.similarity?x:y).layoutId;
        if (id===null) {t.pass++;break;}
        const role=visible[id].team;
        if (role!=="friendly") {
          t[{enemy:"wrong",neutral:"neutral",assassin:"vet"}[role]]++;
          break;
        }
        t.correct++;
        candidates.splice(candidates.findIndex(c=>c.layoutId===id),1);
      }
    }
  }
  return results;
}

for (const key of process.argv.slice(2)) {
  const path=dir+"positions-"+key+"-"+first+"-"+count+".json";
  if (!existsSync(path)) writeFileSync(path,JSON.stringify(evaluate(key)),{flag:"wx",mode:0o600});
  const scores=JSON.parse(readFileSync(path));
  assert.ok(actors.every(k=>scores[k].positions===count));
  console.log(key,actors.map(k=>{
    const v=scores[k];
    return [v.correct,v.wrong+v.neutral,v.vet,v.pass].join("/");
  }).join(" "),scores.e5.multi);
}
