// Count complete games separately from mixed-team contests. One draw always
// contains both side assignments for a board. Preserve stalled games as such.
import assert from "node:assert/strict";
import { readFileSync,writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { comparePairedGameResults,createPromotionAssessment } from "../benchmark-statistics.mjs";
import { createSeededRandom } from "../../src/play/bots.js";

const dir=".cache/strategy-study/mobile/norms/games/";
const out="docs/evaluations/association-study/";
const read=f=>JSON.parse(readFileSync(f,"utf8"));
const digest=f=>createHash("sha256").update(readFileSync(f)).digest("hex");
const protocol=out+"guesser-games-protocol.json";
const plan=read(protocol);
const stamp=digest(protocol);
const files=["guesser-games.mjs","summarize-guesser-games.mjs"];
const scripts=Object.fromEntries(files.map(k=>[k,digest(new URL(k,import.meta.url))]));
const preflight=read(dir+"preflight.json");
const small=process.argv.includes("--preflight");
const filesUsed=small?["preflight"]:["0","1","2","3","4","5"];
const sum=(list,field)=>list.reduce((a,b)=>a+Number(b[field]),0);
const round=value=>Number(value.toFixed(6));
const both=(items,fn)=>Object.fromEntries(items.map(k=>[k,fn(k)]));
const sides=["blue","red"];
assert.equal(preflight.parity,24);
assert.equal(preflight.protocol,stamp);
assert.equal(preflight.script,scripts["guesser-games.mjs"]);
for(const [file,hash] of Object.entries(plan.hashes)) assert.equal(digest(file),hash,file);
const sets=filesUsed.map((name,i)=>{
  const raw=read(dir+name+".json");
  assert.equal(raw.worker,i);
  assert.equal(raw.workers,filesUsed.length);
  assert.equal(raw.node,preflight.node);
  assert.equal(raw.protocol,stamp);
  assert.equal(raw.script,preflight.script);
  return raw.results;
});
function games(owner,mode,blue,red){
  const [first,last]=plan[small?"preflight":mode];
  const rows=sets.flatMap(s=>s[owner][mode]).filter(g=>g.blue===blue&&g.red===red).sort((a,b)=>a.board-b.board);
  assert.equal(rows.length,last-first+1);
  for(const [i,g] of rows.entries()){
    assert.equal(g.board,first+i);
    assert.ok(g.turns>0 && g.turns<=g.actions && g.actions<=100);
    assert.ok(g.immediate<=g.early && g.early<=g.turns);
    assert.ok(g.multi<=g.turns);
    assert.equal(g.fallbackClues,0);
    assert.ok(g.correctGuesses+g.wrongTeamHits<=17 && g.neutralHits<=7);
    assert.equal(g.assassinHits,Number(g.reason==="assassin"));
    assert.ok(g.stalled?g.actions===100 && g.winner===null:
      sides.includes(g.winner)&&["agents","assassin"].includes(g.reason));
    assert.match(g.trace,/^[0-9a-f]{64}$/u);
  }
  return rows;
}
function profile(rows){
  const turns=sum(rows,"turns");
  return {games:rows.length,turns,rate:round(sum(rows,"correctGuesses")/turns),meanTurns:round(turns/rows.length),
    multi:round(sum(rows,"multi")/turns),immediate:round(sum(rows,"immediate")/turns),
    early:round(sum(rows,"early")/turns),forced:sum(rows,"forced"),stalled:sum(rows,"stalled"),
    fallback:sum(rows,"fallbackClues"),correct:sum(rows,"correctGuesses"),wrong:sum(rows,"wrongTeamHits"),
    neutral:sum(rows,"neutralHits"),vet:sum(rows,"assassinHits")};
}
function competition(owner){
  const a=games(owner,"duel","portable","gemini");
  const b=games(owner,"duel","gemini","portable");
  const endings={agents:{won:0,lost:0},assassin:{won:0,lost:0},stalled:0};
  const winsBySide={blue:0,red:0};
  const score=a.map((g,i)=>{
    const rows=[g,b[i]];
    assert.equal(rows[0].board,rows[1].board);
    let count=0;
    for(const row of rows){
      if(row.stalled){ endings.stalled++;continue; }
      const won=row[row.winner]==="portable";
      endings[row.reason][won?"won":"lost"]++;
      if(won){winsBySide[row.winner]++;count++;}
    }
    return count;
  });
  const won=score.reduce((a,b)=>a+b,0);
  assert.equal(won,endings.agents.won+endings.assassin.won);
  const gamesPlayed=score.length*2;
  const random=createSeededRandom("portable-contest-20261219");
  const estimates=Float64Array.from({length:10000},()=>{
    let n=0;
    for(let i=0;i<score.length;i++) n+=score[Math.floor(random()*score.length)];
    return n/gamesPlayed;
  }).sort();
  const interval=[round(estimates[249]),round(estimates[9749])];
  return {games:gamesPlayed,boards:score.length,winsBySide,won,winRate:round(won/gamesPlayed),
    endings,interval,wonBoth:score.filter(n=>n===2).length,split:score.filter(n=>n===1).length,
    wonNeither:score.filter(n=>n===0).length,passed:!endings.stalled&&interval[0]>.5};
}
const results=both(plan.owners,owner=>{
  const rows=both(plan.symmetric,k=>games(owner,"paired",k,k));
  const controls=both(["gemini","bge"],k=>{
    const comparison=comparePairedGameResults(rows[k],rows.portable,{iterations:10000,seed:"portable-20261219"});
    const assessment=createPromotionAssessment(comparison,rows.portable);
    return {comparison,safety:assessment.playSafetyPassed,status:assessment.playGateStatus,
      checks:both(Object.keys(assessment.gates),key=>assessment.gates[key].status),
      passed:assessment.playSafetyPassed && assessment.correctSuperiorityObserved};
  });
  const methods=both(plan.symmetric,k=>profile(rows[k]));
  const duel=competition(owner);
  console.log(owner,Object.values(methods).map(p=>p.rate),controls.gemini.passed,duel.winRate,duel.interval);
  return {methods,controls,duel};
});
const n=sets.reduce((count,r)=>count+plan.owners.reduce((t,k)=>t+r[k].paired.length+r[k].duel.length,0),0);
assert.equal(n,small?40:5120);
if(!small) {
  const report={protocol:stamp,scripts,node:preflight.node,workers:sets.length,games:n,preflightChecks:preflight.parity,
    inputs:filesUsed.map(f=>digest(dir+f+".json")),results,
    scope:"Generated clues only. The human-clue path was deliberately forced on both bot clue generators. The BGE direct comparator uses the server cache. Four uses both Google encoders. No new players.",
    intervals:"10,000 paired board resamples. Duels resample both colors together. A stalled game counts as no win. Separate board sets for games and competition."};
  writeFileSync(out+"guesser-games.json",JSON.stringify(report,null,2)+"\n");
}
