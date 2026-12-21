// Guarded English BGE as implemented for local players, even for newly invented clues.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { env } from "@huggingface/transformers";
import { byWord, index } from "../association-study/opening-owners.mjs";
import { conceptShardForTerm } from "../../src/play/concept-shards.js";
import { modelOption } from "../../src/model-lab.js";
import { buildConceptualGuessCandidates } from "../../src/play/concept-ranking.js";
import { centerEmbeddings, embedTerms } from "../../src/embeddings.js";

env.cacheDir=resolve(".cache/huggingface");
env.allowRemoteModels=false;
const dir=".cache/treats-language/en/";
const embeddingOptions=modelOption("bge-small");
const definitions=new Map();
function lexicon(name) {
  if (!definitions.has(name)) definitions.set(name,Object.entries(
    JSON.parse(readFileSync("public/data/concepts/"+name+".json","utf8")).entries ?? {}));
  return definitions.get(name);
}
for (const stage of process.argv.slice(2)) {
  const inputs=readFileSync(dir+stage+".json");
  const cases=JSON.parse(inputs);
  const vectors=new Map([...byWord].map(([w,x])=>[w.toLowerCase(),x]));
  const extra=[...new Set(cases.flatMap(t=>t.remaining).filter(w=>!vectors.has(w)))];
  if (extra.length) {
    const x=centerEmbeddings(await embedTerms(extra,embeddingOptions),index.centering.mean);
    extra.forEach((w,i)=>vectors.set(w,x[i]));
  }
  const guesses=[];
  let changed=0;
  for (const {clue,number,remaining} of cases) {
    const cards=remaining.map((word,layoutId)=>({word,layoutId,done:false}));
    const result=await buildConceptualGuessCandidates({cards,boardVectors:remaining.map(w=>vectors.get(w)),
      centeringMean:index.centering.mean,clue,clueNumber:number,embeddingOptions,
      loadDefinitions:()=>new Map([...lexicon("board"), ...lexicon(conceptShardForTerm(clue))])});
    assert.ok(result.length===cards.length && result.every(r=>Number.isFinite(r.rankingScore)));
    const top=key=>[...result].sort((a,b)=>b[key]-a[key]||a.layoutId-b.layoutId)
      .slice(0,number).map(c=>remaining[c.layoutId]);
    const choices=top("rankingScore");
    changed+=Number(choices.join()!==top("similarity").join());
    guesses.push(choices);
  }
  const data={inputs:createHash("sha256").update(inputs).digest("hex"),results:guesses,changed};
  writeFileSync(dir+stage+"-bge.json",JSON.stringify(data),{mode:0o600,flag:"wx"});
  console.log(stage, guesses.length, "local guesses,",changed,"changed by concepts");
}
