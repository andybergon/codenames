// Private matched board replays. Only the aggregate summary leaves .cache.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { BOARD_ORDER, createGeneratedBoardState } from "../../src/board-share.js";
import { WORD_SET, LANGUAGE } from "../../src/word-data.js";
import { SIDE, boardForSide, teamForSide, otherSide, remainingCardsForSide } from "../../src/gameplay.js";
import { buildClueLegalityFilter } from "../../src/model.js";
import { actorForSeat, cluesForSide, createPlayGame, GAME_PHASE, PLAYER_ROLE,
  giveClue, guessCard, passTurn, unresolvedIntendedTargetIds } from "../../src/play/game-state.js";
import { botClueExclusions, chooseBotGuess, scoreMissedTargetPreference } from "../../src/play/bots.js";
import { DEFAULT_PLAY_BOT_SETTINGS as settings } from "../../src/play/settings.js";
import { loadSearch } from "./listener-search.mjs";
import { arms, createSearch, clues, cue, dir, read, publicRanking, sha } from "./combined-clues.mjs";

const docs="docs/evaluations/association-study/";
const protocol=readFileSync(docs+"clue-protocol.json");
const spec=JSON.parse(protocol);
const stage=process.argv[2];
const smoke=stage==="preflight";
const timing=stage==="timings";
assert.ok(smoke || timing || stage==="screen" || stage==="confirm");
const worker=smoke||timing?0:Number(process.argv[3]), workers=smoke||timing?1:spec.workers;
assert.ok(Number.isInteger(worker) && worker>=0 && worker<workers);
assert.deepEqual(arms,spec.arms);
const panel=read(dir+"panel.json");
assert.deepEqual(panel,spec.panel);
assert.equal(settings.candidateCount,30000);
assert.equal(settings.multiTolerance,10);
assert.equal(settings.operativeNoise,"none");
assert.equal(settings.bonusGuesses,"pass");
for(const [file,hash] of Object.entries(spec.hashes)) assert.equal(sha(readFileSync(file)),hash,file);
const methods=Object.keys(arms);
const record={stage,worker,workers,node:process.version,protocol:sha(protocol),openings:[],games:[],duels:[]};
let gameArms=spec.games;
if(!smoke){
  const check=read(dir+"preflight.json");
  assert.equal(check.protocol,record.protocol);
  assert.equal(check.node,record.node);
  assert.equal(check.parity,16);
  if(stage==="confirm") {
    const screen=read(docs+"clue-screen.json");
    assert.equal(screen.protocol,record.protocol);
    assert.ok(screen.advance.length);
    gameArms=["four",...screen.advance];
  }
}

const loadStart=performance.now();
const search=createSearch(stage==="confirm"?gameArms:methods);
record.loadMs=performance.now()-loadStart;
const partners=Object.fromEntries(Object.entries(panel).map(([k,v])=>[k,publicRanking(k,v)]));
const original=smoke?await loadSearch(".","four-legal",clues):null;
const historical=stage!=="confirm"?await loadSearch(".","four",clues):null;
const language=LANGUAGE.ENGLISH, wordSet=WORD_SET.OFFICIAL;
function initial(id) {
  const bytes=Buffer.alloc(8);
  bytes.write("CODE");
  bytes.writeUInt32BE(id,4);
  const seed=bytes.toString("base64url");
  const {cards,randomLayoutOrder:order}=createGeneratedBoardState(seed,BOARD_ORDER.RANDOM,wordSet,language);
  return createPlayGame({cards:cards.slice().sort((x,y)=>order.indexOf(x.layoutId)-order.indexOf(y.layoutId)),
    seed,language,wordSet,botSettings:settings,humanSeat:{side:SIDE.BLUE,role:PLAYER_ROLE.SPYMASTER}});
}

function pick(options,common){
  const ranked=options.map(s=>({s,score:100*s.utility+scoreMissedTargetPreference(s,common)}))
    .sort((a,b)=>b.score-a.score);
  return (ranked.find(x=>x.s.number>=2 && x.score>=ranked[0].score-settings.multiTolerance)??ranked[0]).s;
}

function select(g,method){
  const side=g.activeSide;
  const board=boardForSide(g.cards,side);
  const excluded=botClueExclusions(cluesForSide(g,side),settings.clueRepeatPolicy);
  const missedTargetLayoutIds=unresolvedIntendedTargetIds(g,side);
  const freshTargetCount=remainingCardsForSide(g.cards,side)-missedTargetLayoutIds.length;
  const {suggestions}=search.analyze(board,excluded,[method]);
  const options=suggestions[method];
  if(smoke && method==="four") {
    assert.deepEqual(options,original.analyze(board,excluded).suggestions);
    record.checkedTurns++;
  }
  const clue=pick(options,{missedTargetLayoutIds,freshTargetCount,missedTargetTiming:settings.missedTargetTiming});
  assert.ok(cue.has(clue.clue) && !excluded.includes(clue.clue));
  assert.ok(!buildClueLegalityFilter(board.filter(c=>!c.done).map(c=>c.word),language)(clue.clue));
  return clue;
}

function rank(name,clue,visible) {
  const scores=partners[name](clue,visible.map(c=>c.word));
  assert.ok(scores.every(Number.isFinite));
  return scores.map((similarity,i)=>({similarity,layoutId:visible[i].layoutId}))
    .sort((a,b)=>b.similarity-a.similarity);
}

function opening(id) {
  const g=initial(id);
  const board=boardForSide(g.cards,g.activeSide);
  const {suggestions,proposals}=search.analyze(board,[],methods);
  suggestions.historical=historical.analyze(board,[]).suggestions;
  const forbidden=buildClueLegalityFilter(board.map(c=>c.word),language);
  for(const lanes of Object.values(proposals)) for(const lane of lanes) {
    assert.ok(lane.every(p=>!forbidden(clues[p.index])));
  }
  const common={freshTargetCount:9,missedTargetLayoutIds:[],missedTargetTiming:settings.missedTargetTiming};
  const rows={};
  const base=new Set(proposals.four.flat().map(x=>x.index));
  const shared=proposals.swow.flat().filter(p=>proposals.four[p.targets.length-1].some(q=>q.index===p.index)).length;
  const evals=Object.keys(partners).filter(k=>k!=="same");
  const visible=board.map(({word,layoutId})=>({word,layoutId})).sort((a,b)=>a.word<b.word?-1:a.word>b.word?1:0);
  for(const [key,options] of Object.entries(suggestions)){
    const c=pick(options,common);
    const index=cue.get(c.clue);
    const hits={};
    for(const name of evals) {
      const guesses=rank(name,c.clue,visible);
      let correct=0,miss=null;
      for(const {layoutId} of guesses.slice(0,c.number)){
        const team=board.find(x=>x.layoutId===layoutId).team;
        if(team!=="friendly"){miss=team;break;}
        correct++;
      }
      hits[name]={correct,miss};
    }
    const ids=c.targets.map(t=>t.layoutId).sort((a,b)=>a-b);
    const sameLane=proposals.four[c.number-1].filter(p=>p.index===index);
    const inFour=sameLane.some(p=>p.targets.map(t=>board[t].layoutId).sort((a,b)=>a-b).join()===ids.join());
    rows[key]={index,number:c.number,ids,hits,available:base.has(index),inFour,rescued:!!c.rescued,
      candidates:options.length,vet:c.vet};
    if(smoke && key!=="historical"){
      assert.deepEqual(c,select(g,key));
      const proposed=proposals[arms[key].source][c.number-1];
      assert.ok(proposed.some(p=>p.index===index && p.targets.every(i=>ids.includes(board[i].layoutId))));
    }
  }
  return {id,shared,rows};
}

function game(board,name,blue,red) {
  const result={board,name,blue,red,turns:0,correctGuesses:0,wrongTeamHits:0,neutralHits:0,assassinHits:0,
    multi:0,early:0,immediate:0,forcedProgressGuesses:0,fallbackClues:0,actions:0,passes:0,rescued:0,clues:{}};
  let g=initial(board), passed=0;
  let first;
  while(g.phase!==GAME_PHASE.COMPLETE && result.actions<100){
    const side=g.activeSide;
    const c=select(g,result[side]);
    const {clue,number}=c;
    const intendedLayoutIds=c.targets.map(x=>x.layoutId);
    first??={clue,number,intendedLayoutIds};
    result.multi+=Number(number>1);
    result.rescued+=Number(!!c.rescued);
    result.clues[number]=(result.clues[number]??0)+1;
    result.turns++;
    result.actions++;
    g=giveClue(g,{actor:actorForSeat(g,side,PLAYER_ROLE.SPYMASTER),clue,number,intendedLayoutIds});
    const visible=g.cards.filter(c=>!c.done).map(({word,layoutId})=>({word,layoutId}));
    const ranking=rank(name,clue,visible);
    while(g.phase===GAME_PHASE.AWAITING_GUESS && result.actions<100){
      const made=g.currentTurn.guesses.length;
      const candidates=ranking.filter(x=>g.cards.some(c=>c.layoutId===x.layoutId && !c.done));
      let id=made>=number?null:chooseBotGuess({candidates,clueNumber:number,guessesMade:made,
        aggression:settings.operativeAggression,noise:settings.operativeNoise,
        ownRemaining:remainingCardsForSide(g.cards,side),opponentRemaining:remainingCardsForSide(g.cards,otherSide(side))});
      if(id===null && passed>=2){
        id=candidates[0].layoutId;
        result.forcedProgressGuesses++;
      }
      const actor=actorForSeat(g,side,PLAYER_ROLE.OPERATIVE);
      result.actions++;
      if(id===null){
        result.passes++;
        result.early+=Number(made<number);
        result.immediate+=Number(made===0);
        passed++;
        g=passTurn(g,{actor});
        break;
      }
      assert.ok(made<number);
      const role=g.cards.find(c=>c.layoutId===id).team;
      const field=role===teamForSide(side)?"correctGuesses":role==="assassin"?"assassinHits":
        role==="neutral"?"neutralHits":"wrongTeamHits";
      result[field]++;
      passed=0;
      g=guessCard(g,{layoutId:id,actor});
    }
  }
  const trace=sha(JSON.stringify(g.history.map(({side,type,clue,number,layoutId})=>[side,type,clue,number,layoutId])));
  return {...result,first,seed:g.seed,trace,stalled:g.phase!==GAME_PHASE.COMPLETE,winner:g.winner,endReason:g.endReason};
}

function preflight(){
  record.parity=record.checkedTurns=0;
  for(const name of Object.keys(partners)){
    const expected=read(dir+name+"-reference.json").policies.hybrid.gameResults;
    for(const ref of expected){
      const result=game(ref.board,name,"four","four");
      for(const k of ["board","seed","winner","endReason","turns","actions","stalled","passes","clues",
        "forcedProgressGuesses","correctGuesses","wrongTeamHits","neutralHits","assassinHits","fallbackClues"]) {
        assert.deepEqual(result[k],ref[k],name+" "+k+" "+ref.board);
      }
      for(const [k,v] of Object.entries(result.first)) assert.deepEqual(v,ref.calibrationTurns[0][k]);
      record.parity++;
    }
  }
  const board=initial(spec.preflight[0]).cards;
  for(const classify of [board,board.map(c=>({...c,team:"neutral"}))]){
    for(const name of Object.keys(partners)){
      assert.deepEqual(rank(name,clues[0],classify),rank(name,clues[0],board.map(({word,layoutId})=>({word,layoutId}))));
    }
  }
  for(const method of methods){
    const [id]=spec.preflight;
    const first=game(id,spec.primary,method,method);
    assert.deepEqual(first,game(id,spec.primary,method,method));
    assert.ok(!first.stalled);
    record.games.push(first);
  }
  const all=boardForSide(board,SIDE.BLUE);
  for(const k of ["standalone","hybrid"]){
    const separate=createSearch([k]);
    if(k==="standalone") assert.deepEqual(separate.models,{swow:12000000});
    const only=separate.analyze(all,[],[k]);
    const joint=search.analyze(all,[],["hybrid","standalone"]);
    assert.deepEqual(only.proposals.swow,joint.proposals.swow);
    assert.deepEqual(only.suggestions[k],joint.suggestions[k]);
  }
  console.log("Matched reference games",record.parity,"verified full Four shortlists",record.checkedTurns);
}

if(smoke) preflight();
if(timing){
  const [begin,end]=spec.timings;
  for(let id=begin;id<=end;id++){
    const g=initial(id);
    for(const k of methods) if(id===begin) select(g,k);
    const times={};
    for(const k of methods.slice(id%methods.length).concat(methods.slice(0,id%methods.length))){
      const start=performance.now();
      const result=select(g,k);
      times[k]=performance.now()-start;
      assert.equal(result.number,result.targets.length);
    }
    record.openings.push({id,times});
  }
} else if(stage!=="confirm"){
  const [begin,end]=smoke?spec.preflight:spec.openings;
  for(let id=begin+worker;id<=end;id+=workers) record.openings.push(opening(id));
}
if(!smoke && !timing){
  const [first,last]=spec[stage];
  for(let id=first+worker;id<=last;id+=workers){
    for(const name of Object.keys(partners)){
      for(const method of gameArms) record.games.push(game(id,name,method,method));
    }
    if((id-first-worker)%(workers*8)===0) console.log(worker,id,record.games.length);
  }
  if(stage==="confirm"){
    const [lo,hi]=spec.duels;
    for(let id=lo+worker;id<=hi;id+=workers) for(const key of gameArms.slice(1)){
      for(const [blue,red] of [[key,"four"],["four",key]]) record.duels.push(game(id,spec.primary,blue,red));
    }
  }
}
const dest=dir+stage+(smoke?"":"-"+worker)+".json";
writeFileSync(dest+".pending",JSON.stringify(record),{mode:0o600});
renameSync(dest+".pending",dest);
console.log("Wrote",dest,record.games.length);
