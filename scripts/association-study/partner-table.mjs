// The Owner may model its known BGE teammate from public words. No boards,
// intended sets, actions or game logs enter this private table.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { index, byWord, manifestBytes, identity } from "./opening-owners.mjs";
import { buildClueLegalityFilter } from "../../src/model.js";
import { dotVectors } from "../../src/play/concept-ranking.js";

const dir = ".cache/strategy-study/partner/";
const sha = data=>createHash("sha256").update(data).digest("hex");
mkdirSync(dir,{recursive:true});
const words = [...byWord.keys()];
const n = index.clues.length;
assert.equal(n,30000);
assert.equal(words.length,400);
const vectors = Float32Array.from(index.vectors,x=>x/index.quantization.scale);
const table = new Float32Array(n*words.length);
const conflicts = [];
const start = performance.now();
for (const [i,word] of words.entries()) {
  const x = byWord.get(word);
  const illegal = buildClueLegalityFilter([word],"en");
  const forbidden = [];
  for (let j=0; j<n; j++) {
    const offset = j*index.dimensions;
    let value = 0;
    for (let d=0; d<x.length; d++) value += vectors[offset+d]*x[d];
    if (j%301 === 0) assert.equal(value,dotVectors(x,vectors.subarray(offset,offset+x.length)));
    table[i*n+j] = value;
    if (illegal(index.clues[j])) forbidden.push(j);
  }
  conflicts.push(forbidden);
}
assert.ok(table.every(Number.isFinite));
const metadata = {words,conflicts,clues:sha(JSON.stringify(index.clues)),manifest:sha(manifestBytes),
  boardVectors:identity.key,table:sha(table),script:sha(readFileSync(new URL(import.meta.url)))};
writeFileSync(dir+"similarity.f32",table,{mode:0o600});
writeFileSync(dir+"manifest.json",JSON.stringify(metadata)+"\n",{mode:0o600});
console.log("Prepared",table.length,"public scores in",Math.round(performance.now()-start),"ms");
