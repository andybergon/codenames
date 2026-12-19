// The Owner may model its known BGE teammate from public words. No boards,
// intended sets, actions or game logs enter this private table.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { index as original, byWord, manifestBytes, identity } from "./opening-owners.mjs";
import { hydrateClueShards } from "../../src/clue-index.js";
import { buildClueLegalityFilter } from "../../src/model.js";
import { dotVectors } from "../../src/play/concept-ranking.js";

const sizes = process.argv.includes("--tiers") ? [3000,10000,20000,30000,100000] : [30000];
const root = ".cache/strategy-study/partner/";
const sha = data=>createHash("sha256").update(data).digest("hex");
const source = "public/data/model-lab/bge-small/";
const manifest = JSON.parse(manifestBytes);
const full = sizes.at(-1);
const index = full===30000 ? original : hydrateClueShards(manifest,
  manifest.shards.map(s=>JSON.parse(readFileSync(source+s.file,"utf8"))),full);
assert.deepEqual(index.clues.slice(0,30000),original.clues);
assert.deepEqual(index.vectors.subarray(0,original.vectors.length),original.vectors);
const words = [...byWord.keys()];
const n = index.clues.length;
assert.equal(n,full);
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
for (const size of sizes) {
  const dir = size===30000 ? root : root+size+"/";
  mkdirSync(dir,{recursive:true});
  const data = size===full ? table : new Float32Array(words.length*size);
  if (size!==full) {
    for (let i=0;i<words.length;i++) data.set(table.subarray(i*n,i*n+size),i*size);
  }
  const metadata = {words,conflicts:conflicts.map(row=>row.filter(i=>i<size)),
    clues:sha(JSON.stringify(index.clues.slice(0,size))),manifest:sha(manifestBytes),
    boardVectors:identity.key,table:sha(data),script:sha(readFileSync(new URL(import.meta.url)))};
  if (size===30000 && sizes.length>1) {
    // Keep the hashed 30k control intact, including its original builder ID.
    const old = JSON.parse(readFileSync(dir+"manifest.json","utf8"));
    assert.deepEqual({...metadata,script:old.script},old);
    assert.equal(sha(readFileSync(dir+"similarity.f32")),metadata.table);
  } else {
    writeFileSync(dir+"similarity.f32",data,{mode:0o600});
    writeFileSync(dir+"manifest.json",JSON.stringify(metadata)+"\n",{mode:0o600});
  }
}
console.log("Prepared",table.length,"public scores in",Math.round(performance.now()-start),"ms");
