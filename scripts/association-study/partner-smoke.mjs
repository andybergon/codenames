import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOARD_ORDER, createGeneratedBoardState } from "../../src/board-share.js";
import { LANGUAGE, WORD_SET } from "../../src/word-data.js";
import { chooseBotGuess } from "../../src/play/bots.js";
import { isForbiddenClue } from "../../src/model.js";
import { shouldUseConceptRanking } from "../../src/play/concept-ranking.js";
import { loadSearch, PLANS, remainingTurns, search } from "./partner-plan.mjs";

// A tempting group of three leaves three unrelated singles. Two different
// groups of three form a better cover. Their last group only works at the end.
const normal = new Uint8Array(64), final = new Uint8Array(64);
normal[7]=normal[25]=1;
final[38]=1;
const turns=remainingTurns(6,normal,final);
assert.equal(turns[63],2);
assert.equal(turns[63^7],3);
assert.equal(turns[63^25],1);
const hand = ["friendly","friendly","enemy","assassin"].map((team,i)=>({team,word:"W"+i,layoutId:i}));
const bank = new Map(hand.map((card,i)=>[card.word,{conflicts:[],
  values:[[.52,.55,.31],[.40,.32,.28],[.15,.1,.32],[.41,.03,.20]][i]}]));
const options = search(hand,[],["danger","clear","enemy"],bank,PLANS["plan-cover"]).suggestions;
assert.ok(options.some(c=>c.number===2 && c.clue==="clear"));
assert.ok(options.every(c=>c.clue!=="enemy" && (c.clue!=="danger" || c.number===1)));
assert.ok(search(hand,["CLEAR"],["danger","clear","enemy"],bank,PLANS["plan-cover"])
  .suggestions.every(c=>c.clue!=="clear"));
await assert.rejects(loadSearch(".","unknown",[]),/Unknown known-partner plan/);
if (process.argv.includes("--private")) {
  const {byWord,index} = await import("./opening-owners.mjs");
  const clues = index.clues;
  const rows = new Map(clues.map((w,i)=>[w,i]));
  const scores = new Map();
  const raw = readFileSync(".cache/treats-study/bge-small.f32");
  const {centerEmbeddings} = await import("../../src/embeddings.js");
  const choose = (list)=>list.slice().sort((a,b)=>b.utility-a.utility)[0];
  const direct = (word)=>{
    if (!scores.has(word)) {
      const row = rows.get(word);
      const q = Float32Array.from(index.vectors.subarray(row*384,(row+1)*384),x=>x/index.quantization.scale);
      const src = new Float32Array(raw.buffer,raw.byteOffset+row*384*4,384);
      const f = centerEmbeddings([src],index.centering.mean)[0];
      scores.set(word,[q,f]);
    }
    return scores.get(word);
  };
  for (const selector of Object.keys(PLANS)) {
    const model = await loadSearch(".",selector,clues);
    const totals = {turns:0,expected:0,exact:0,other:0,passes:0,unsafe:0};
    for (let i=0;i<32;i++) {
      const seed=Buffer.alloc(8);
      seed.write("CODE");
      seed.writeUInt32BE(10001+i,4);
      const cards = createGeneratedBoardState(seed.toString("base64url"),BOARD_ORDER.RANDOM,
        WORD_SET.OFFICIAL,LANGUAGE.ENGLISH).cards;
      const best = choose(model.analyze(cards,[]).suggestions);
      assert.ok(best && !isForbiddenClue(best.clue,cards.map(c=>c.word)));
      assert.notEqual(choose(model.analyze(cards,[best.clue]).suggestions)?.clue,best.clue);
      totals.expected+=best.number;
      totals.turns++;
      for (const [j,vector] of direct(best.clue).entries()) {
        const candidates = cards.map(({word,layoutId})=>({layoutId,
          similarity:byWord.get(word).reduce((sum,v,d)=>sum+v*vector[d],0)}));
        for (let k=0;k<best.number;k++) {
          const id=chooseBotGuess({aggression:"dynamic",guessesMade:k,clueNumber:best.number,
            ownRemaining:9-k,opponentRemaining:8,candidates});
          if (j===0) {
            assert.equal(shouldUseConceptRanking(candidates,best.number),false);
            assert.equal(id,best.targets[k].layoutId);
            totals.exact++;
          } else {
            if (id===null) {totals.passes++;break;}
            if (cards.find(c=>c.layoutId===id).team!=="friendly") {totals.unsafe++;break;}
            totals.other++;
          }
          candidates.splice(candidates.findIndex(c=>c.layoutId===id),1);
        }
      }
    }
    assert.equal(totals.exact,totals.expected);
    console.log(selector,JSON.stringify(totals));
  }
}
