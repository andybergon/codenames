// Offline factorial experiment. Retrieval returns legal proposals *before*
// any listener veto. Both new policies use the same proposals and targets.
// Keep the original frozen listener-search source and hashes reproducible.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { normalizeTerm } from "../../src/model.js";
import { choiceWeights, outcomes } from "./listener-search.mjs";

export const dir = ".cache/strategy-study/combined-clues/";
export const read = path => JSON.parse(readFileSync(path));
export const sha = bytes => createHash("sha256").update(bytes).digest("hex");
export const arms = {
  four:       {source:"four", judge:"four"},
  hybrid:     {source:"swow", judge:"four"},
  standalone: {source:"swow", judge:"swow"},
  union:      {source:"union", judge:"four"},
  wide:       {source:"wide", judge:"four"},
  reversed:   {source:"four", judge:"swow"},
  noNorms:    {source:"combined", judge:"combined"},
  noNormsHybrid:{source:"combined", judge:"four"},
};
const n = 30000;
const keys = ["bge","gemini","mini","gemma"];
const path = dir+"../";
const {clues,cards} = read(path+"mobile/norms/lookup.json");
const column = new Map(cards.map((w,i)=>[w.toUpperCase(),i]));
const cue = new Map(clues.map((w,i)=>[w,i]));
const {conflicts,words,table} = read(path+"partner/manifest.json");
assert.deepEqual(words,[...column.keys()]);
assert.equal(column.size,400);
assert.equal(cue.size,n);
assert.deepEqual(clues,clues.map(normalizeTerm));

function bytes(file,hash) {
  const data = readFileSync(file);
  assert.equal(sha(data),hash,file);
  return data;
}

function readBank(name) {
  if(name==="four"){
    const meta=read(path+"owner/manifest.json");
    assert.deepEqual(meta.words,words);
    assert.equal(meta.wordsHash,sha(JSON.stringify(clues)));
    return keys.map(k=>{
      const {sha256,temperature}=meta.tables[k];
      const data=bytes(path+"owner/"+k+".f32",sha256);
      assert.equal(data.length,4*n*words.length);
      const floats=new Float32Array(data.buffer,data.byteOffset,n*words.length);
      for(let j=0;j<floats.length;j++) floats[j]*=temperature;
      assert.ok(floats.every(Number.isFinite));
      return floats;
    });
  }
  const folder=path+(name==="swow"?"mobile/norms/":"mobile/");
  const header=read(folder+"decision.json");
  assert.equal(header.model,name==="swow"?"mobileNorms":"mobile");
  assert.deepEqual(JSON.parse(bytes(folder+"lookup.json",header.lookup)),{cards,clues});
  const data=bytes(folder+"decision.bin",header.hash);
  assert.equal(data.length,n*words.length);
  // Transpose for contiguous scans. Decode only the cells used in a search.
  const transposed=new Uint8Array(data.length);
  for(let i=0;i<words.length;i++) {
    for(let j=0;j<n;j++) transposed[i*n+j]=data[j*words.length+i];
  }
  return [transposed];
}

const decode = b=>(b-80)/16;
function prepare(name) {
  const views=readBank(name);
  if(name!=="four") return {views};
  // This is the same mean +/- range penalty as the four-legal shortlist.
  // Cache it once per word. Keep float64 intermediates to preserve all ties.
  const support=new Float64Array(words.length*n);
  const spread=new Float64Array(words.length*n);
  for(let j=0;j<support.length;j++) {
    const a=views[0][j], b=views[1][j], c=views[2][j], d=views[3][j];
    support[j]=(a+b+c+d)/4;
    spread[j]=.16*(Math.max(a,b,c,d)-Math.min(a,b,c,d));
  }
  return {views,support,spread};
}

function legalPool(board,excluded) {
  const blocked=new Uint8Array(n);
  for(const w of excluded) {
    const j=cue.get(normalizeTerm(w));
    if(j!==undefined) blocked[j]=1;
  }
  const columns=board.map(c=>{
    const i=column.get(c.word);
    assert.ok(i!==undefined);
    for(const j of conflicts[i]) blocked[j]=1;
    return i*n;
  });
  return {columns,blocked};
}

const better = (a,b)=>b.quality-a.quality || a.index-b.index;
function propose(bank,board,{columns,blocked},width) {
  const {views,support,spread}=bank;
  const friendly=[], danger=[];
  board.forEach(({team},i)=>{
    if(team==="friendly") friendly.push(i);
    else danger.push({offset:columns[i],penalty:team==="assassin"?.75:team==="enemy"?.2:0});
  });
  const limit=Math.min(4,friendly.length);
  const lanes=Array.from({length:limit},()=>[]);
  const floors=new Float64Array(limit).fill(-Infinity);
  const best=new Int32Array(friendly.length), values=new Float64Array(friendly.length);
  for(let j=0;j<n;j++){
    if(blocked[j]) continue;
    let hazard=-Infinity;
    for(const {offset,penalty} of danger) {
      const t=offset+j;
      hazard=Math.max(hazard,support?support[t]+penalty+spread[t]:decode(views[0][t])+penalty);
    }
    let count=0;
    for(const i of friendly){
      const t=columns[i]+j;
      const x=support?support[t]-spread[t]:decode(views[0][t]);
      let rank=count++;
      while(rank && x>values[rank-1]){
        values[rank]=values[rank-1];
        best[rank]=best[rank-1];
        rank--;
      }
      values[rank]=x;
      best[rank]=i;
    }
    let total=0;
    for(let k=0;k<limit;k++){
      total+=values[k];
      const quality=.8*values[k]+.4*total/(k+1)-hazard;
      if(quality<=floors[k]) continue;
      const lane=lanes[k];
      lane.push({index:j,quality,targets:Array.from(best.subarray(0,k+1))});
      if(lane.length===2*width){
        lane.sort(better);
        lane.length=width;
        floors[k]=lane.at(-1).quality;
      }
    }
  }
  return lanes.map(l=>l.sort(better).slice(0,width));
}

const proposalId = p=>p.index+"/"+p.targets.slice().sort((a,b)=>a-b).join(",");
function union(a,b){
  return a.map((lane,i)=>{
    const seen=new Set(lane.map(proposalId));
    return lane.concat(b[i].filter(p=>!seen.has(proposalId(p))));
  });
}

// Score the precise proposal from the retrieval stage. Never quietly substitute
// a more convenient set of targets or fall back from one bank to the other.
function grade(bank,lanes,board,columns) {
  const roles=board.map(c=>c.team);
  const vetIndex=roles.indexOf("assassin");
  const suggestions=[], blocked=[];
  for(const lane of lanes) for(const {index,targets} of lane) {
    const number=targets.length;
    const risks=bank.views.map(view=>{
      const scores=columns.map(i=>bank.support?view[i+index]:decode(view[i+index]));
      const risk=outcomes(choiceWeights(scores,1.65),roles,number);
      const floor=Math.min(...targets.map(i=>scores[i]));
      const gap=floor-Math.max(...scores.map((v,i)=>roles[i]==="friendly"?-Infinity:v));
      const unsafe=vetIndex>=0 && (scores[vetIndex]>=floor-.7 || risk.vet>.025);
      const utility=risk.expected-1.35*risk.wrong-.5*risk.neutral-5.5*risk.vet
        +.04*Math.min(2,gap)+.04*Math.min(floor,6);
      return {...risk,gap,unsafe,utility};
    });
    const mean=k=>risks.reduce((s,r)=>s+r[k],0)/risks.length;
    const worst=k=>Math.min(...risks.map(r=>r[k]));
    const row={clue:clues[index],number,targets:targets.map(i=>({word:board[i].word,layoutId:board[i].layoutId})),
      utility:.65*mean("utility")+.35*worst("utility"),expectedNet:mean("expected")-mean("wrong"),
      success:mean("success"),margin:worst("gap"),unsafe:risks.some(r=>r.unsafe),
      vet:Math.max(...risks.map(r=>r.vet))};
    if(!row.unsafe) suggestions.push(row);
    else if(number===1) blocked.push(row);
  }
  if(!suggestions.length && blocked.length) {
    blocked.sort((a,b)=>a.vet-b.vet || b.utility-a.utility);
    suggestions.push({...blocked[0],rescued:true});
  }
  assert.ok(suggestions.length);
  return suggestions;
}

export function createSearch(selected=Object.keys(arms)){
  const needed=new Set(selected.flatMap(k=>{
    const {source,judge}=arms[k];
    return [judge,...(source==="union"?["four","swow"]:[source==="wide"?"four":source])];
  }));
  const banks=Object.fromEntries([...needed].map(n=>[n,prepare(n)]));
  const models=Object.fromEntries(Object.entries(banks).map(([k,b])=>[k,b.views.reduce((n,v)=>n+v.byteLength,0)]));
  function analyze(input,excluded,methods) {
    const board=input.filter(c=>!c.done);
    const pool=legalPool(board,excluded);
    const proposals={};
    function shortlist(source) {
      if(!proposals[source]){
        if(source==="union") proposals[source]=union(shortlist("four"),shortlist("swow"));
        else if(source==="wide") proposals[source]=propose(banks.four,board,pool,128);
        else proposals[source]=propose(banks[source],board,pool,64);
      }
      return proposals[source];
    }
    const suggestions={};
    for(const method of methods) {
      const {source,judge}=arms[method];
      suggestions[method]=grade(banks[judge],shortlist(source),board,pool.columns);
    }
    return {suggestions,proposals};
  }
  return {analyze,models,summaryBytes:banks.four?2*8*words.length*n:0};
}

export function publicRanking(name,meta) {
  // The evaluator cannot receive the board key, intended targets or Owner data.
  if(name==="same"){
    assert.equal(meta.table,table);
    const data=bytes(path+"partner/similarity.f32",table);
    const scores=new Float32Array(data.buffer,data.byteOffset,data.length/4);
    return (clue,visible)=>visible.map(w=>scores[column.get(w)*n+cue.get(clue)]);
  }
  const {dimensions:d,scale,transform}=meta;
  const raw=bytes(dir+name+".cards",meta.cards);
  const v=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);
  const encoded=bytes(dir+name+".clues",meta.clues);
  const signed=new Int8Array(encoded.buffer,encoded.byteOffset,encoded.byteLength);
  const lookup=Float32Array.from({length:256},(_,i)=>(i-128)/scale);
  assert.equal(v.length,words.length*d);
  assert.equal(signed.length,n*d);
  return (clue,visible)=>{
    const start=cue.get(clue)*d;
    return visible.map(w=>{
      const offset=column.get(w)*d;
      let total=0;
      for(let i=0;i<d;i++) total+=v[offset+i]*lookup[128+signed[start+i]];
      return total*transform.scale+transform.offset;
    });
  };
}

export {clues, cue};
