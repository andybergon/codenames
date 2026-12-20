import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { comparePairedGameResults, createPromotionAssessment } from "../benchmark-statistics.mjs";
import { createSeededRandom } from "../../src/play/bots.js";
import { dir, read, sha } from "./combined-clues.mjs";

const docs="docs/evaluations/association-study/";
const stage=process.argv[2]??"screen";
assert.ok(stage==="screen"||stage==="confirm");
const digest=f=>sha(readFileSync(f));
const protocol=digest(docs+"clue-protocol.json");
const spec=read(docs+"clue-protocol.json");
const uniform=(keys,fn)=>Object.fromEntries(keys.map(k=>[k,fn(k)]));
const round=v=>Number(v.toFixed(6));
const total=(rows,key)=>rows.reduce((s,r)=>s+Number(r[key]),0);
const names=Object.keys(spec.panel);
const external=names.filter(k=>k!=="same");
const screen=stage==="screen";
const arms=screen?spec.games:["four",...read(docs+"clue-screen.json").advance];
const count=([lo,hi])=>hi-lo+1;
function verifyRange(rows,field,range) {
  rows.sort((a,b)=>a[field]-b[field]);
  assert.equal(rows.length,count(range));
  rows.forEach((g,i)=>assert.equal(g[field],range[0]+i));
  return rows;
}
for(const [f,v] of Object.entries(spec.hashes)) assert.equal(digest(f),v);
const verify=(stage,i)=>{
  const raw=read(dir+stage+(stage==="preflight"?"":"-"+i)+".json");
  assert.equal(raw.stage,stage);
  assert.equal(raw.worker,i);
  assert.equal(raw.protocol,protocol);
  assert.equal(raw.node,process.version);
  return raw;
};
const check=verify("preflight",0);
assert.equal(check.parity,16);
const workers=Array.from({length:spec.workers},(_,i)=>verify(stage,i));
const all=workers.flatMap(w=>w.games);
assert.equal(all.length,count(spec[stage])*arms.length*names.length);
for(const g of all){
  assert.equal(g.blue,g.red);
  assert.equal(g.turns,Object.values(g.clues).reduce((a,b)=>a+b,0));
  assert.equal(g.multi,g.turns-(g.clues["1"]??0));
  assert.equal(g.actions,g.turns+g.passes+g.correctGuesses+g.neutralHits+g.wrongTeamHits+g.assassinHits);
  assert.equal(g.assassinHits,Number(g.endReason==="assassin"));
  assert.ok(g.immediate<=g.early && g.early<=g.turns && g.correctGuesses<=17 && g.neutralHits<=7);
  assert.ok(g.stalled?g.actions===100 && !g.winner:["blue","red"].includes(g.winner));
  assert.match(g.trace,/^[0-9a-f]{64}$/u);
}
function profile(rows){
  const n=rows.length;
  const turns=total(rows,"turns");
  return {games:n,turns,rate:round(total(rows,"correctGuesses")/turns),meanTurns:round(turns/n),
    multi:round(total(rows,"multi")/turns),early:round(total(rows,"early")/turns),
    immediate:round(total(rows,"immediate")/turns),forced:total(rows,"forcedProgressGuesses"),
    rescued:total(rows,"rescued"),fallback:total(rows,"fallbackClues"),stalled:total(rows,"stalled"),
    correct:total(rows,"correctGuesses"),wrong:total(rows,"wrongTeamHits"),neutral:total(rows,"neutralHits"),
    vet:total(rows,"assassinHits")};
}
const contrasts=arms.slice(1).map(a=>[a,"four"]);
if(screen) contrasts.push(["standalone","hybrid"],["union","wide"],["hybrid","noNormsHybrid"],
  ["standalone","noNorms"],["standalone","reversed"]);
function paired(x,y){
  const comparison=comparePairedGameResults(y,x,{iterations:spec.draws,seed:"combined-clues-v1"});
  const decision=createPromotionAssessment(comparison,x);
  return {deltas:Object.fromEntries(Object.entries(comparison.metrics).map(([k,v])=>[k,v.delta])),
    safety:decision.playSafetyPassed,status:decision.playGateStatus,
    blocking:Object.entries(decision.gates).filter(([,v])=>!v.passed).map(([k])=>k)};
}
const compare=(rows,fn)=>Object.fromEntries(contrasts.map(([a,b])=>[a+"-"+b,fn(rows[a],rows[b])]));
const games=uniform(names,name=>{
  const rows=uniform(arms,k=>verifyRange(all.filter(g=>g.name===name&&g.blue===k),"board",spec[stage]));
  for(const k of arms) assert.deepEqual(rows[k].map(g=>g.seed),rows.four.map(g=>g.seed));
  return {profiles:uniform(arms,k=>profile(rows[k])),comparisons:compare(rows,paired)};
});
function bootstrap(x){
  const random=createSeededRandom("clue-pairs-v1");
  const draws=new Float64Array(spec.draws);
  for(let i=0;i<draws.length;i++){
    let s=0;
    for(let j=0;j<x.length;j++) s+=x[Math.floor(random()*x.length)];
    draws[i]=s/x.length;
  }
  draws.sort();
  return {estimate:round(x.reduce((s,v)=>s+v,0)/x.length),lower:round(draws[Math.floor(.025*draws.length)]),
    upper:round(draws[Math.ceil(.975*draws.length)-1])};
}

function openings(){
  const data=verifyRange(workers.flatMap(w=>w.openings),"id",spec.openings);
  const fields=["correct","enemy","neutral","assassin","complete"];
  const values=(r,p)=>({correct:r.hits[p].correct,enemy:+(r.hits[p].miss==="enemy"),
    neutral:+(r.hits[p].miss==="neutral"),assassin:+(r.hits[p].miss==="assassin"),complete:+!r.hits[p].miss});
  const totals=r=>uniform(fields,k=>external.reduce((s,p)=>s+values(r,p)[k],0));
  const rows=uniform([...arms,"historical"],key=>data.map(x=>{
    const row=x.rows[key],base=x.rows.four;
    assert.ok(row.number>0 && row.number<=4 && row.ids.length===row.number);
    return {...row,...totals(row),multi:row.number>1,changed:row.index!==base.index || row.number!==base.number,
      targetChanged:row.ids.join()!==base.ids.join(),newCue:!row.available,newProposal:!row.inFour};
  }));
  const counts=entries=>uniform(fields,k=>total(entries,k));
  const summary=uniform(Object.keys(rows),k=>{
    const cases=rows[k];
    const newlyFound=cases.map((r,i)=>r.newCue?i:-1).filter(i=>i>=0);
    return {pooled:counts(cases),rate:round(total(cases,"correct")/(external.length*cases.length)),
      ...uniform(["multi","changed","targetChanged","newCue","newProposal","rescued"],f=>total(cases,f)),
      number:round(total(cases,"number")/cases.length),
      newCueGain: newlyFound.reduce((s,i)=>s+cases[i].correct-rows.four[i].correct,0),
      meanWorstVet:round(total(cases,"vet")/cases.length),
      byNumber:uniform([1,2,3,4],n=>{
        const group=cases.filter(x=>x.number===n);
        return {count:group.length,...counts(group)};
      }),
      perPartner:uniform(external,p=>counts(cases.map(r=>values(r,p))))};
  });
  assert.equal(summary.four.newCue,0);
  assert.equal(summary.four.newProposal,0);
  const paired=compare(rows,(a,b)=>uniform(fields,k=>bootstrap(a.map((r,i)=>(r[k]-b[i][k])/external.length))));
  return {boards:data.length,perMethod:data.length*external.length,
    sharedClueCountsOf256:round(total(data,"shared")/data.length),summary,paired};
}

function timings(){
  const samples=verifyRange(verify("timings",0).openings,"id",spec.timings);
  return uniform(arms,k=>{
    const times=samples.map(r=>r.times[k]).sort((a,b)=>a-b);
    return {median:round((times[31]+times[32])/2),p95:round(times[Math.ceil(times.length*.95)-1])};
  });
}
// Secondary diagnostics. Each board contributes one cluster of three games.
// Count early Vet endings separately so they cannot masquerade as faster clears.
function acrossPartners() {
  const grouped=uniform(arms,k=>verifyRange(specRange().map(board=>{
    const same=all.filter(g=>g.board===board && g.blue===k && external.includes(g.name));
    assert.equal(new Set(same.map(x=>x.name)).size,external.length);
    return {board,correct:total(same,"correctGuesses"),turns:total(same,"turns"),
      vets:total(same,"assassinHits")};
  }),"board",spec[stage]));
  const totals=uniform(arms,k=>{
    const rows=all.filter(g=>g.blue===k && external.includes(g.name));
    const cleared=rows.filter(g=>g.endReason==="agents");
    const fatal=rows.filter(g=>g.endReason==="assassin");
    return {...profile(rows),boardsWithVet:grouped[k].filter(g=>g.vets>0).length,
      turnsOnClear:cleared.length?round(total(cleared,"turns")/cleared.length):null,
      turnsOnVet:fatal.length?round(total(fatal,"turns")/fatal.length):null};
  });
  const comparisons=compare(grouped,(a,b)=>{
    const random=createSeededRandom("clue-clusters-v1");
    const draws=new Float64Array(spec.draws);
    for(let i=0;i<draws.length;i++){
      let x=0,y=0,u=0,v=0;
      for(let j=0;j<a.length;j++){
        const at=Math.floor(random()*a.length);
        x+=a[at].correct; y+=a[at].turns;
        u+=b[at].correct; v+=b[at].turns;
      }
      draws[i]=x/y-u/v;
    }
    draws.sort();
    return {correctPerTurn:{
      estimate:round(total(a,"correct")/total(a,"turns")-total(b,"correct")/total(b,"turns")),
      lower:round(draws[Math.floor(.025*draws.length)]),upper:round(draws[Math.ceil(.975*draws.length)-1])},
      vetPerGame:bootstrap(a.map((r,i)=>(r.vets-b[i].vets)/external.length))};
  });
  return {names:external,totals,comparisons};
}
function specRange(){
  return Array.from({length:count(spec[stage])},(_,i)=>spec[stage][0]+i);
}
function duel(key){
  const rows=workers.flatMap(w=>w.duels).filter(g=>g.blue===key||g.red===key);
  const asBlue=verifyRange(rows.filter(r=>r.blue===key),"board",spec.duels);
  const asRed=verifyRange(rows.filter(r=>r.red===key),"board",spec.duels);
  for(const g of rows){
    assert.equal(g.name,spec.primary);
    assert.ok(g.blue==="four"||g.red==="four");
  }
  const won=g=>Number(g[g.winner]===key);
  const pct=bootstrap(asBlue.map((g,i)=>(won(g)+won(asRed[i]))/2));
  return {games:rows.length,pct,stalled:total(rows,"stalled"),endings:uniform(["agents","assassin"],reason=>{
    const ended=rows.filter(g=>g.endReason===reason);
    const wins=ended.reduce((s,g)=>s+won(g),0);
    return {wins,losses:ended.length-wins};
  })};
}
const gates=uniform(screen?spec.eligible:arms.slice(1),key=>{
  const compared=p=>games[p].comparisons[key+"-four"];
  const primary=compared(spec.primary).deltas.correctCardsPerTurn;
  const vets=k=>external.reduce((s,p)=>s+games[p].profiles[k].vet,0);
  const rest=external.filter(k=>k!==spec.primary);
  const tests={primary:screen?primary.estimate>.02:primary.lower>0,
    safety:external.every(p=>compared(p).safety),vet:vets(key)<=vets("four"),
    stalls:names.every(p=>!games[p].profiles[key].stalled)};
  if(screen){
    tests.otherPartners=rest.reduce((s,p)=>s+compared(p).deltas.correctCardsPerTurn.estimate,0)>0;
    if(key==="union") tests.wide=games[spec.primary].comparisons["union-wide"].deltas.correctCardsPerTurn.estimate>0;
  } else {
    const contest=duel(key);
    tests.win=contest.pct.lower>.5 && !contest.stalled;
  }
  return tests;
});
const advance=Object.keys(gates).filter(k=>Object.values(gates[k]).every(Boolean));
const summary={stage,protocol,script:digest(new URL(import.meta.url)),node:process.version,
  raw:workers.map((_,i)=>digest(dir+stage+"-"+i+".json")),parity:check.parity,checkedTurns:check.checkedTurns,
  gameCount:all.length,boards:count(spec[stage]),draws:spec.draws,primary:spec.primary,games,gates,advance,
  diagnostic:acrossPartners(),
  ...(screen?{openings:openings(),timings:timings()}:{duels:uniform(arms.slice(1),duel)})};
writeFileSync(docs+"clue-"+stage+".json",JSON.stringify(summary,null,2)+"\n");
console.table(games[spec.primary].profiles);
console.log("Qualifying on this screen",advance, "Total symmetric games",all.length);
