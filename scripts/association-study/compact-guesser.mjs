// Offline only. Evaluate the private int8, compressed-link and rank-16 sidecars
// with the same word ordering, centering and play thresholds as the Node server.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { boardWords, sha256, unit } from "../../server/play-pack.js";
import { chooseBotGuess } from "../../src/play/bots.js";

const count = 30000;
const dim = 768;
const rank = 16;
const page = 32;
const cards = new Map(boardWords.map((word,i)=>[word,i]));

function project(row, matrix) {
  const values = new Float32Array(rank);
  for (let i=0; i<dim; i++) {
    for (let j=0; j<rank; j++) values[j] += row[i]*matrix[i*rank+j];
  }
  return values;
}

function dot(a,b) {
  let total = 0;
  for (let i=0; i<a.length; i++) total += a[i]*b[i];
  return total;
}

export function compactGuesser() {
  const {files} = JSON.parse(readFileSync("docs/evaluations/association-study/graph-pack.json"));
  function read(key,file) {
    const bytes = readFileSync(".cache/strategy-study/pack/"+file+".bin");
    assert.equal(bytes.length,files[key].bytes);
    assert.equal(sha256(bytes),files[key].sha256);
    return bytes;
  }
  const bank = read("int8","bank");
  const pages = read("pages","pages");
  const matrices = read("rank16","rank16");
  assert.equal(bank.toString("ascii",0,8),"TRINT801");
  const end = bank.readUInt32LE(8)+8;
  const header = JSON.parse(bank.toString("utf8",12,end));
  assert.equal(header.boardHash,sha256(JSON.stringify(boardWords)));
  assert.equal(header.modelId,"bge-gemini-google-v1");
  const clues = new Map(header.index.clues.map((word,i)=>[word,i]));
  assert.equal(clues.size,count);
  const base = end+count*384+(count+cards.size)*384*4;
  assert.equal(bank.length,base+(count+cards.size)*dim);
  const data = new Int8Array(bank.buffer, bank.byteOffset+base, bank.length-base);
  const pointers = new Uint32Array(pages.buffer,pages.byteOffset,Math.ceil(count/page)+1);
  assert.equal(pointers.at(-1),pages.length-pointers.byteLength);
  const source = new Float32Array(matrices.buffer,matrices.byteOffset,dim*rank*2);
  assert.equal(matrices.length,source.byteLength);
  const left = source.subarray(0,dim*rank), right = source.subarray(dim*rank);
  const row = i => unit(data.subarray(i*dim,(i+1)*dim));
  const cardBank = boardWords.map((_,i)=>row(count+i));
  const projected = cardBank.map(r=>project(r,right));
  function graph(i) {
    const group = Math.floor(i/page);
    const block = pages.subarray(pointers.byteLength+pointers[group],
                                 pointers.byteLength+pointers[group+1]);
    const raw = inflateSync(block,{maxOutputLength:page*cards.size});
    assert.equal(raw.length, Math.min(page,count-group*page)*cards.size);
    return new Int8Array(raw.buffer,raw.byteOffset+(i%page)*cards.size,cards.size);
  }
  function rankCards(words, clue, fallback) {
    const key = clue.toLowerCase();
    const id = clues.get(key);
    const q = id == null ? fallback?.(key) : row(id);
    if (!q || q.length !== dim || !q.every(Number.isFinite)) throw Error("No saved embedding for this clue");
    const link = id == null ? null : graph(id);
    const projectedClue = project(q,left);
    return words.map(word=>{
      const index = cards.get(word.toLowerCase());
      if (index == null) throw Error("Unsupported card");
      const direct = dot(q,cardBank[index]);
      const linked = direct+(link?.[index] ?? 0)/256;
      return {word,direct,linked,corrected:linked+dot(projectedClue,projected[index])};
    });
  }
  return {rankCards, clues, mean:header.mean};
}

// Keep play decisions separate from ranking. At weight 0 the new ranking receives
// the exact old score at each position. At weight 1 the association sets confidence.
export function planGuesses(ranking, number, weight) {
  assert.ok(Number.isInteger(number) && number>0 && number<=ranking.length);
  assert.ok(Number.isFinite(weight) && weight>=0 && weight<=1);
  const sorted = ranking.map((r,i)=>({...r, layoutId:i})).sort((a,b)=>b.corrected-a.corrected);
  const scale = ranking.map(x=>x.direct).sort((a,b)=>b-a);
  const candidates = sorted.map(({layoutId,corrected},i)=>
    ({layoutId,similarity:scale[i]*(1-weight)+corrected*weight}));
  const picks = [];
  for (let i=0; i<number; i++) {
    const layoutId = chooseBotGuess({candidates,guessesMade:i,clueNumber:number});
    if (layoutId === null) break;
    picks.push(layoutId);
    candidates.splice(candidates.findIndex(c=>c.layoutId===layoutId),1);
  }
  return picks;
}
