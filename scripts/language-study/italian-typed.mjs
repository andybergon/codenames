// An original diagnostic suite. The target lists are authored examples, not human gameplay.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { env } from "@huggingface/transformers";
import { embedTerms, centerEmbeddings } from "../../src/embeddings.js";
import { isForbiddenClue } from "../../src/model.js";
import { ITALIAN_MODEL_OPTION } from "../../src/model-lab.js";
import { buildConceptualGuessCandidates } from "../../src/play/concept-ranking.js";
import { readItalianAssociations } from "../../src/italian-associations.js";
import { dir, language, words, byWord, createIndex } from "./italian-runtime.mjs";

env.cacheDir = resolve(".cache/huggingface");
env.allowRemoteModels = false;
const data=readFileSync(new URL("./italian-cues.tsv",import.meta.url),"utf8");
const hash=text=>createHash("sha256").update(text).digest("hex");
const cases=data.trim().split("\n").slice(1).map(line=>{
  const [kind,clue,targets]=line.split("\t");
  return {kind,clue,targets:targets.split(" ")};
});
const bank=JSON.parse(readFileSync(".cache/italian/vocabulary.json","utf8"));
const groupMap=new Map();
readFileSync("scripts/italian/extended-words.txt","utf8").trim().split(/\n\s*\n/gu)
  .forEach((group,i)=>group.split(/\s+/gu).forEach(w=>groupMap.set(w,i)));
assert.equal(new Set(cases.map(r=>r.clue)).size,128);
assert.equal(new Set(words.map(w=>groupMap.get(w))).size,10);
const {centering:{mean}}=createIndex("e5",10000);
const tables = Object.fromEntries(process.argv.slice(2).map(key=>[key,
  readItalianAssociations(JSON.parse(readFileSync(dir+key+".json","utf8")))]));
const results=[];
for (const {kind,clue,targets} of cases) {
  assert.ok(targets.every(w=>words.includes(w)),clue);
  assert.ok(!isForbiddenClue(clue,targets,{language}),clue);
  const known=bank.indexOf(clue);
  const scope=known<0?"outside":known<10000?"bank":"extra";
  const clueVector = centerEmbeddings(await embedTerms([clue],ITALIAN_MODEL_OPTION),mean)[0];
  const allowed=words.filter(w=>!targets.includes(w)&&!isForbiddenClue(clue,[w],{language}));
  const groups=new Set(targets.map(w=>groupMap.get(w)));
  for (let repeat=0;repeat<8;repeat++) {
    // Half the boards force at least six distractors from the targets' broad categories.
    const hard = repeat%2===1;
    const keyed = (w,id) => hash([clue,repeat,w,id].join("|"));
    function shuffle(items,id) {
      return items.map(w=>[keyed(w,id),w]).sort(([a],[b])=>a<b?-1:1).map(([,w])=>w);
    }
    const pool=shuffle(allowed,"decoy");
    const near=hard?pool.filter(w=>groups.has(groupMap.get(w))).slice(0,6):[];
    const remaining=shuffle([...new Set([...targets,...near,...pool])].slice(0,25),"order");
    assert.ok(!isForbiddenClue(clue,remaining,{language}) && remaining.length===25);
    const cards=remaining.map((word,layoutId)=>({word,layoutId,done:false}));
    const row={clue,kind,scope,hard,results:{}};
    for (const [arm,italianLinks] of Object.entries({e5:null,...tables})) {
      const guesses=await buildConceptualGuessCandidates({clue,clueVector,clueNumber:targets.length,
        cards,boardVectors:remaining.map(w=>byWord.get(w)),italianLinks});
      guesses.sort((a,b)=>b.rankingScore-a.rankingScore || a.layoutId-b.layoutId);
      const top=guesses.slice(0,targets.length).map(x=>remaining[x.layoutId]);
      const n=top.filter(w=>targets.includes(w)).length;
      row.results[arm]={recall:n/targets.length,exact:Number(n===targets.length),first:Number(targets.includes(top[0]))};
      if (scope==="outside") assert.deepEqual(row.results[arm],row.results.e5);
    }
    results.push(row);
  }
}
const output = Object.keys(tables).length ? "typed-final.json" : "typed.json";
writeFileSync(dir+output,JSON.stringify({input:hash(data),results}),{mode:0o600, flag:"wx"});
for (const scope of ["all","bank","extra","outside"]) {
  const part=results.filter(r=>scope==="all"||scope===r.scope);
  console.log(scope,part.length/8,Object.keys(part[0].results).map(arm=>arm+"="+
    (part.reduce((s,r)=>s+r.results[arm].recall,0)/part.length).toFixed(4)).join(" "));
}
