// Stress test human-clue guessers on active competitive boards. Force a fixed
// clue generator on both teams. No HTTP, paid inference, or production options.
import assert from "node:assert/strict";
import { mkdirSync,readFileSync,renameSync,writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { BOARD_ORDER,createGeneratedBoardState } from "../../src/board-share.js";
import { WORD_SET,LANGUAGE,getWordsForSet } from "../../src/word-data.js";
import { SIDE,boardForSide,teamForSide,otherSide,remainingCardsForSide } from "../../src/gameplay.js";
import { analyzeEmbeddedBoard,createFixedEnglishAnalyzer } from "../../src/model.js";
import { actorForSeat,cluesForSide,createPlayGame,GAME_PHASE,PLAYER_ROLE,
  giveClue,guessCard,passTurn,unresolvedIntendedTargetIds } from "../../src/play/game-state.js";
import { botClueExclusions,chooseBotClue,chooseBotGuess,scoreMissedTargetPreference } from "../../src/play/bots.js";
import { DEFAULT_PLAY_BOT_SETTINGS as settings } from "../../src/play/settings.js";
import { createCloudEngine } from "../../server/cloud-inference.js";
import { readPack } from "../../server/play-pack.js";
import { loadSearch } from "./listener-search.mjs";
import { createDecisionReader } from "./decision-reader.mjs";

const sha=x=>createHash("sha256").update(x).digest("hex");
const home=".cache/strategy-study/mobile/norms/";
const folder=home+"games/";
const docs="docs/evaluations/association-study/";
const protocol=readFileSync(docs+"guesser-games-protocol.json");
const spec=JSON.parse(protocol);
const version=sha(readFileSync(new URL(import.meta.url)));
const preflight=process.argv[2]==="preflight";
const workers=preflight?1:6;
const worker=preflight?0:Number(process.argv[2]);
assert.ok(Number.isInteger(worker)&&worker>=0&&worker<workers);
mkdirSync(folder,{recursive:true});
const checked=name=>{
  const raw=readFileSync(name);
  assert.equal(sha(raw),spec.hashes[name],name);
  return raw;
};
for(const name of Object.keys(spec.hashes)) if(!name.startsWith(".cache")) checked(name);
assert.equal(settings.candidateCount,30000);
assert.equal(settings.multiTolerance,10);
assert.equal(settings.operativeNoise,"none");
assert.equal(settings.bonusGuesses,"pass");
const bank=checked(home+"decision.bin");
const lookup=JSON.parse(checked(home+"lookup.json"));
const header=JSON.parse(checked(home+"decision.json"));
assert.equal(header.hash,sha(bank));
const portable=createDecisionReader(lookup,i=>bank.subarray(400*i,400*(i+1)),header.thresholds);
const pack=readPack(checked(".cache/play-packs/google.bin"),"bge-gemini-google-v1",
  spec.hashes[".cache/play-packs/google.bin"]);
const cloud=createCloudEngine(pack,()=>{throw Error("All clues must be cached");});
assert.deepEqual(pack.index.clues,lookup.clues);
const language=LANGUAGE.ENGLISH, wordSet=WORD_SET.OFFICIAL;
const core=getWordsForSet(wordSet,language);
const fixed=createFixedEnglishAnalyzer(core,core.map(pack.bge.card),pack.index);
const four=await loadSearch(".","four-legal",pack.index.clues);
assert.equal(four.identity.manifest,spec.hashes[".cache/strategy-study/owner/manifest.json"]);
const seedFor=board=>{
  const bytes=Buffer.alloc(8);
  bytes.write("CODE");
  bytes.writeUInt32BE(board,4);
  return bytes.toString("base64url");
};
function initial(board){
  const seed=seedFor(board);
  const state=createGeneratedBoardState(seed,BOARD_ORDER.RANDOM,wordSet,language);
  const order=state.randomLayoutOrder;
  const cards=state.cards.slice().sort((x,y)=>order.indexOf(x.layoutId)-order.indexOf(y.layoutId));
  return createPlayGame({cards,seed,language,wordSet,botSettings:settings,
    humanSeat:{side:SIDE.BLUE,role:PLAYER_ROLE.SPYMASTER}});
}

let parity=0;
function give(game,owner){
  const side=game.activeSide;
  const cards=boardForSide(game.cards,side);
  const teamClues=cluesForSide(game,side);
  const excludedClues=botClueExclusions(teamClues,settings.clueRepeatPolicy);
  const ownRemaining=remainingCardsForSide(game.cards,side);
  const opponentRemaining=remainingCardsForSide(game.cards,otherSide(side));
  const missedTargetLayoutIds=unresolvedIntendedTargetIds(game,side);
  const common={ownRemaining,opponentRemaining,missedTargetLayoutIds,
    freshTargetCount:ownRemaining-missedTargetLayoutIds.length,missedTargetTiming:settings.missedTargetTiming};
  let selected;
  if(owner==="bge"){
    const opts={excludedClues,limit:6,language};
    const analysis=fixed(cards,opts);
    if(preflight && parity<24) {
      const expected=analyzeEmbeddedBoard(cards,cards.map(c=>pack.bge.card(c.word)),pack.index,opts);
      assert.deepEqual(analysis,expected);
      parity++;
    }
    selected=chooseBotClue({analysis,...common,teamClues,policy:settings.cluePolicy,
      multiTolerance:settings.multiTolerance,clueRepeatPolicy:settings.clueRepeatPolicy});
  }else{
    assert.equal(owner,"four-legal");
    const scored=four.analyze(cards,excludedClues).suggestions.map(c=>({c,
      score:100*c.utility+scoreMissedTargetPreference(c,common)})).sort((a,b)=>b.score-a.score);
    selected=(scored.find(i=>i.c.number>=2 && i.score>=scored[0].score-settings.multiTolerance)??scored[0])?.c;
  }
  // Reject the whole run if an arm cannot supply an ordinary legal clue.
  assert.ok(selected && pack.clues.has(selected.clue.toLowerCase()));
  assert.ok(!excludedClues.includes(selected.clue));
  return giveClue(game,{actor:actorForSeat(game,side,PLAYER_ROLE.SPYMASTER),
    clue:selected.clue,number:selected.number,intendedLayoutIds:selected.targets.map(x=>x.layoutId)});
}

// This boundary is deliberately unable to inspect the game, its key, the
// team's intended targets or the identities of any previous misses.
async function plan(method,query){
  const {clue,number,words}=query;
  assert.deepEqual(Object.keys(query).sort(),["clue","number","words"]);
  if(method==="portable"){
    const {attempts,ranking}=portable(query);
    return (made)=>({choice:made<attempts?ranking[made]:null,best:ranking[made]});
  }
  assert.ok(method==="bge" || method==="gemini");
  const [scores]=await cloud.run({action:method==="bge"?"bot-guess":"human-guess",clues:[clue],words});
  assert.equal(scores.length,words.length);
  assert.ok(scores.every(Number.isFinite));
  const candidates=scores.map((similarity,layoutId)=>({layoutId,similarity}));
  return (made,available,ownRemaining,opponentRemaining)=>{
    const live=candidates.filter(c=>available.has(c.layoutId));
    const choice=made>=number?null:chooseBotGuess({candidates:live,clueNumber:number,
      guessesMade:made,ownRemaining,opponentRemaining,aggression:settings.operativeAggression,
      noise:settings.operativeNoise});
    return {choice,best:live.reduce((a,b)=>a.similarity>=b.similarity?a:b).layoutId};
  };
}

async function play(board,owner,blue,red){
  let g=initial(board);
  const view={board,blue,red,turns:0,correctGuesses:0,wrongTeamHits:0,assassinHits:0,neutralHits:0,
    multi:0,early:0,immediate:0,forced:0,fallbackClues:0,actions:0};
  const methods={blue,red};
  let passed=0;
  while(g.phase!==GAME_PHASE.COMPLETE && view.actions<100){
    const side=g.activeSide;
    g=give(g,owner);
    view.turns++;
    view.actions++;
    const {clue,number}=g.currentTurn;
    view.multi+=Number(number>1);
    const visible=g.cards.filter(c=>!c.done).map(c=>({word:c.word,id:c.layoutId}))
      .sort((a,b)=>a.word<b.word?-1:a.word>b.word?1:0);
    const available=new Set(visible.map((_,i)=>i));
    const pick=await plan(methods[side],{clue,number,words:visible.map(c=>c.word)});
    while(g.phase===GAME_PHASE.AWAITING_GUESS && view.actions<100){
      assert.equal(g.activeSide,side);
      const n=g.currentTurn.guesses.length;
      const {choice,best}=pick(n,available,remainingCardsForSide(g.cards,side),
          remainingCardsForSide(g.cards,otherSide(side)));
      const forced=choice===null && passed>=2;
      if(forced) view.forced++;
      const take=forced?best:choice;
      const actor=actorForSeat(g,side,PLAYER_ROLE.OPERATIVE);
      view.actions++;
      if(take===null){
        view.early+=Number(n<number);
        view.immediate+=Number(n===0);
        passed++;
        g=passTurn(g,{actor});
        break;
      }
      assert.ok(n<number && available.delete(take));
      const layoutId=visible[take].id;
      const role=g.cards.find(c=>c.layoutId===layoutId).team;
      const outcome=role===teamForSide(side)?"correctGuesses":role==="assassin"?
        "assassinHits":role==="neutral"?"neutralHits":"wrongTeamHits";
      view[outcome]++;
      passed=0;
      g=guessCard(g,{layoutId,actor});
    }
  }
  const stalled=g.phase!==GAME_PHASE.COMPLETE;
  assert.equal(g.history.filter(e=>e.type==="card-guessed").length,
    view.correctGuesses+view.neutralHits+view.wrongTeamHits+view.assassinHits);
  return {...view,stalled,winner:g.winner,reason:g.endReason,
    trace:sha(JSON.stringify(g.history.map(({type,side,clue,number,layoutId})=>[type,side,clue,number,layoutId])))};
}

const record={script:version,protocol:sha(protocol),node:process.version,worker,workers,results:{}};
if(!preflight){
  const check=JSON.parse(readFileSync(folder+"preflight.json"));
  assert.equal(check.script,version);
  assert.equal(check.protocol,record.protocol);
  assert.equal(check.parity,24);
}
for(const owner of spec.owners){
  const games=record.results[owner]={paired:[],duel:[]};
  const [first,last]=preflight?spec.preflight:spec.paired;
  for(let id=first+worker;id<=last;id+=workers){
    for(const key of spec.symmetric) games.paired.push(await play(id,owner,key,key));
    if(games.paired.length%96===0) console.log(worker,owner,"paired",games.paired.length);
  }
  const [begin,end]=preflight?spec.preflight:spec.duel;
  for(let id=begin+worker;id<=end;id+=workers){
    for(const [a,b] of [["portable","gemini"],["gemini","portable"]]) games.duel.push(await play(id,owner,a,b));
    if(games.duel.length%64===0) console.log(worker,owner,"duel",games.duel.length);
  }
}
if(preflight) {
  assert.equal(parity,24);
  record.parity=parity;
  // Same board and first guesser must reproduce the first action. Verify a
  // complete repeat independently for every path.
  for(const [owner,games] of Object.entries(record.results)){
    for(const g of [...games.paired.slice(0,3),...games.duel.slice(0,2)]){
      assert.deepEqual(await play(g.board,owner,g.blue,g.red),g);
    }
    assert.ok([...games.paired,...games.duel].every(g=>!g.stalled));
  }
}
const dest=folder+(preflight?"preflight":String(worker))+".json";
writeFileSync(dest+".pending",JSON.stringify(record),{mode:0o600});
renameSync(dest+".pending",dest);
console.log("Wrote",dest);
