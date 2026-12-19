// No network. Replay cached provider outputs and compare both real Node scoring paths.
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { center, readPack } from "../../server/play-pack.js";
import { createCloudEngine } from "../../server/cloud-inference.js";
import { compactGuesser, planGuesses } from "./compact-guesser.mjs";

const source = ".cache/embedding-experiments/gemini2/";
const dim = 768;
const spec = JSON.parse(readFileSync("docs/evaluations/association-study/graph-pack.json"));
const compact = compactGuesser();
const pairs = JSON.parse(readFileSync(0,"utf8"));
for (const row of pairs) assert.deepEqual(Object.keys(row).sort(),["clue","number","words"]);
assert.ok(pairs.length && pairs.every(t=>t.words.length<=25));
const termList = JSON.parse(readFileSync(source+"terms.json"));
assert.equal(termList.inputHash,spec.inputs.terms);
const saved = new Map(termList.terms.map((word,i)=>[word,i]));
const needed = new Set(pairs.filter(t=>!compact.clues.has(t.clue)).map(t=>t.clue));
needed.add(termList.terms[0]);
const raw = new Map();
for (const file of readdirSync(source+"vectors").filter(x=>x.endsWith(".f32"))) {
  const [first,end] = file.slice(0,-4).split("-").map(Number);
  let bytes;
  for (const clue of needed) {
    const i = saved.get(clue);
    if (i==null || i<first || i>=end) continue;
    bytes ??= readFileSync(source+"vectors/"+file);
    assert.equal(bytes.length,(end-first)*dim*4);
    raw.set(clue, new Float32Array(bytes.buffer,bytes.byteOffset+(i-first)*dim*4,dim).slice());
  }
}
assert.equal(needed.size,raw.size);
const pack = readPack(readFileSync(".cache/play-packs/google.bin"),"bge-gemini-google-v1",spec.files.v1.sha256);
const old = createCloudEngine(pack,clues=>clues.map(c=>raw.get(c)));
const fallback = word=>center(raw.get(word),compact.mean);
const report = [];
const timings = {original:[], compact:[]};
for (const {words,number,clue} of pairs) {
  const start = performance.now();
  const [original] = await old.run({action:"human-guess",clues:[clue],words});
  const mid = performance.now();
  const ranking = compact.rankCards(words,clue,fallback);
  const end = performance.now();
  if (report.length>=100 && compact.clues.has(clue)) {
    timings.original.push(mid-start);
    timings.compact.push(end-mid);
  }
  const top = scores => scores.map((_,i)=>i).sort((a,b)=>scores[b]-scores[a]).slice(0,number);
  const orders = {v1:top(original),int8:top(ranking.map(x=>x.direct)),
    int8Links:top(ranking.map(x=>x.linked)),int8LinksRank16:top(ranking.map(x=>x.corrected))};
  const picks = {v1:planGuesses(original.map(corrected=>({direct:corrected,corrected})),number,1)};
  for (const alpha of [0,.25,.5,.75,1]) picks[alpha] = planGuesses(ranking,number,alpha);
  report.push({orders,picks});
}
function stats(xs) {
  xs.sort((a,b)=>a-b);
  return {n:xs.length,medianMs:xs[Math.floor(xs.length/2)],p95Ms:xs[Math.ceil(.95*xs.length)-1]};
}
process.stdout.write(JSON.stringify({report,node:process.version,
  timings:{original:stats(timings.original),compact:stats(timings.compact)}}));
