// The play rules and public turn policy are shared by all variants.
import assert from "node:assert/strict";
import { boardForSide, SIDE, remainingCardsForSide, otherSide, teamForSide } from "../../../src/gameplay.js";
import { chooseBotGuess, createSeededRandom } from "../../../src/play/bots.js";
import { GAME_PHASE, PLAYER_ROLE, actorForSeat, createPlayGame, giveClue, guessCard,
  cluesForSide, passTurn, unresolvedIntendedTargetIds } from "../../../src/play/game-state.js";
import { makeBoard, language, wordSet, settings } from "../italian-runtime.mjs";
import { partners, rank } from "../italian-plus/engines.mjs";
import { guesses, visible } from "./binding.mjs";

export function opening(board,full,forced,readers) {
  const {cards}=makeBoard(board);
  const {pair,...natural}=full(cards,[],[],true);
  const extra=forced ? forced(cards,[],[],true).pair : null;
  if (pair) assert.equal(pair.number,2);
  if (extra) assert.ok(extra.extra && extra.number===2);
  const score=c=>{
    if (!c) return null;
    const observers={};
    for (const p of readers) {
      const ids=guesses(cards,c.clue,p).slice(0,c.number).map(g=>g.layoutId);
      assert.equal(new Set(ids).size,c.number);
      const roles=ids.map(id=>cards.find(t=>t.layoutId===id).team);
      const err=roles.findIndex(role=>role!=="friendly");
      observers[p]={hits:err<0 ? ids.length : err,error:roles[err]??null,
        targets:ids.filter(i=>c.intended.includes(i)).length,weak:ids.includes(c.weak)};
    }
    return {...c,observers};
  };
  return {board,natural:score(natural),pair:score(pair),extra:score(extra)};
}

function stats() {
  return {turns:0, multi:0, tail:0, declared:0, correct:0, wrong:0,
    neutral:0, vet:0, rescue:0, forced:0, pass:0, early:0, twos:0, firstTwo:0, both:0,
    extraCorrect:0, extraWrong:0, extraNeutral:0, extraVet:0, extraEarly:0, extraTargets:0,
    targetHits:0, extraExact:0, exact:0, extraTwos:0};
}

export function play(board,blue,red,task,duel) {
  assert.ok([...partners,"same"].includes(task));
  const {seed,cards}=makeBoard(board);
  let game=createPlayGame({botSettings:settings,cards,seed,language,wordSet,
    humanSeat:{side:SIDE.BLUE,role:PLAYER_ROLE.SPYMASTER}});
  let actions=0,passes=0,picked,matched=0;
  const sides={[SIDE.BLUE]:stats(),[SIDE.RED]:stats()};
  while (game.phase!==GAME_PHASE.COMPLETE && actions++<200) {
    const side=game.activeSide;
    const stat=sides[side];
    const actor=role=>actorForSeat(game,side,role);
    const ownRemaining=remainingCardsForSide(game.cards,side);
    const opponentRemaining=remainingCardsForSide(game.cards,otherSide(side));
    if (game.phase===GAME_PHASE.AWAITING_CLUE) {
      picked=(side===SIDE.BLUE ? blue : red)(boardForSide(game.cards,side),
          cluesForSide(game,side),unresolvedIntendedTargetIds(game,side));
      const {clue,number,intended,extra}=picked;
      matched=0;
      stat.turns++;
      stat.multi+=+(number>1);
      stat.twos+=+(number===2);
      stat.extraTwos+=+(number===2 && extra);
      stat.declared+=number;
      stat.tail+=+extra;
      stat.rescue+=+picked.rescue;
      game=giveClue(game,{clue,number,actor:actor(PLAYER_ROLE.SPYMASTER),intendedLayoutIds:intended});
      continue;
    }
    const {clue,number,guesses:made}=game.currentTurn;
    const active=game.cards.filter(c=>!c.done);
    const candidates=rank(visible(game.cards),clue,task);
    const random=createSeededRandom([game.seed,game.turnNumber,game.history.length].join(":"));
    let position=made.length>=number ? null : task==="same" ?
      chooseBotGuess({aggression:settings.operativeAggression,candidates,guessesMade:made.length,
        clueNumber:number,noise:settings.operativeNoise,ownRemaining,opponentRemaining,random}) :
      candidates[0].layoutId;
    if (position===null && passes>=2) {
      position=candidates[0].layoutId;
      stat.forced++;
    }
    passes=position===null ? passes+1 : 0;
    const seat=actor(PLAYER_ROLE.OPERATIVE);
    if (position===null) {
      stat.pass++;
      stat.early+=+(made.length<number);
      stat.extraEarly+=+(made.length<number && picked.extra);
      game=passTurn(game,{actor:seat});
    } else {
      const {layoutId,team}=active[position];
      const outcome=team===teamForSide(side)?"correct":team===teamForSide(otherSide(side))?"wrong":
        team==="neutral"?"neutral":team==="assassin"?"vet":null;
      assert.ok(outcome);
      stat[outcome]++;
      if (picked.extra) stat["extra"+outcome[0].toUpperCase()+outcome.slice(1)]++;
      if (outcome==="correct") {
        if (number===2) stat[made.length===0?"firstTwo":"both"]++;
        if (picked.intended.includes(layoutId)) {
          matched++;stat.targetHits++;
          stat.extraTargets+=+picked.extra;
          if (number===2 && matched===2) {stat.exact++;stat.extraExact+=+picked.extra;}
        }
      }
      game=guessCard(game,{layoutId,actor:seat});
    }
  }
  assert.equal(game.phase,GAME_PHASE.COMPLETE,"Stall on board "+board);
  const counts=Object.fromEntries(Object.keys(stats()).map(k=>[k,sides[SIDE.BLUE][k]+sides[SIDE.RED][k]]));
  assert.equal(counts.turns,game.history.filter(e=>e.type==="clue-given").length);
  assert.equal(counts.correct+counts.wrong+counts.neutral+counts.vet,
    game.history.filter(e=>e.type==="card-guessed").length);
  assert.ok(counts.extraExact<=counts.exact && counts.exact<=counts.both);
  assert.equal(counts.vet,+(game.endReason==="assassin"));
  return {board,winner:game.winner,reason:game.endReason,...counts,...(duel && sides)};
}
