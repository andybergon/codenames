// Two Owners can play different strategies on the same board. In transfer
// games, guesses are compulsory through the number, with no free bonus guess.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { analyzeEmbeddedBoard } from "../../src/model.js";
import { boardForSide, SIDE, remainingCardsForSide, otherSide, teamForSide } from "../../src/gameplay.js";
import { botClueExclusions, chooseBotClue, chooseBotGuess, createSeededRandom } from "../../src/play/bots.js";
import { GAME_PHASE, PLAYER_ROLE, actorForSeat, createPlayGame, giveClue, guessCard,
  cluesForSide, passTurn, unresolvedIntendedTargetIds } from "../../src/play/game-state.js";
import { dir, language, wordSet, byWord, settings, createIndex, makeBoard } from "./italian-runtime.mjs";

const [blue, red, partner, first, n, k="10000"] = process.argv.slice(2);
const start = Number(first);
const count = Number(n);
const depth = Number(k);
const paired = partner === "same";
assert.ok(["qwen","labse","same","e5","bge3","itbert","use"].includes(partner) &&
  count>0 && count<=2048 && start>=1);
const indexes = Object.fromEntries([...new Set([blue,red])].map(a=>[a,createIndex(a,depth)]));
const all = depth === 10000 ? indexes[blue].clues : createIndex("e5", 10000).clues;
const position = new Map(all.map((w,i)=>[w,i]));
const bytes = readFileSync(dir+"matrix-"+(paired ? "e5" : partner)+".bin");
const m = new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
assert.equal(m.length, 800 * 10000);

function play(board) {
  const {seed, cards} = makeBoard(board);
  let game = createPlayGame({botSettings:{...settings,candidateCount:depth}, cards, seed, language, wordSet,
    humanSeat:{side:SIDE.BLUE,role:PLAYER_ROLE.SPYMASTER}});
  const vectors = cards.map(c=>byWord.get(c.word.toLowerCase()));
  let actions=0, passes=0, forced=0, fallback=0;
  let opening;
  while (game.phase!==GAME_PHASE.COMPLETE && actions++<200) {
    const side = game.activeSide;
    const index = indexes[side===SIDE.BLUE ? blue : red];
    const actor = role=>actorForSeat(game,side,role);
    const ownRemaining = remainingCardsForSide(game.cards,side);
    const opponentRemaining = remainingCardsForSide(game.cards,otherSide(side));
    const random = createSeededRandom([game.seed,game.turnNumber,game.history.length].join(":"));
    if (game.phase===GAME_PHASE.AWAITING_CLUE) {
      const teamClues = cluesForSide(game,side);
      const {clueRepeatPolicy,missedTargetTiming,multiTolerance,cluePolicy:policy} = settings;
      const excludedClues=botClueExclusions(teamClues,clueRepeatPolicy);
      const analysis=analyzeEmbeddedBoard(boardForSide(game.cards,side),vectors,index,{language,limit:6,excludedClues});
      const missedTargetLayoutIds=unresolvedIntendedTargetIds(game,side);
      const picked=chooseBotClue({analysis,ownRemaining,opponentRemaining,policy,
        missedTargetLayoutIds,missedTargetTiming,multiTolerance,teamClues,clueRepeatPolicy,random,
        freshTargetCount:ownRemaining-missedTargetLayoutIds.length});
      assert.ok(picked,"Empty legal set at board "+board+" turn "+game.turnNumber);
      if (picked===analysis.botFallback) fallback++;
      const {clue,number,targets}=picked;
      opening ??= [clue,number];
      game=giveClue(game,{clue,number,actor:actor(PLAYER_ROLE.SPYMASTER),intendedLayoutIds:targets.map(t=>t.layoutId)});
      continue;
    }
    const {clue, number, guesses} = game.currentTurn;
    const row = position.get(clue.toLowerCase());
    const links = paired && index.italianLinks;
    const candidates = game.cards.filter(c=>!c.done).map(({layoutId,word})=>{
      const column=position.get(word.toLowerCase());
      const direct=m[800*row+column];
      assert.ok(column<800 && Number.isFinite(direct));
      return {layoutId,similarity:links ? links.score(links.id(clue),links.id(word),direct) : direct};
    });
    const best = ()=>candidates.reduce((a,b)=>a.similarity>=b.similarity?a:b).layoutId;
    let layoutId=guesses.length>=number ? null : paired ?
      chooseBotGuess({aggression:settings.operativeAggression,candidates,guessesMade:guesses.length,
        clueNumber:number,noise:settings.operativeNoise,ownRemaining,opponentRemaining,random}) : best();
    if (layoutId===null && passes>=2) {
      layoutId=best();
      forced++;
    }
    passes=layoutId===null ? passes+1 : 0;
    const seat = actor(PLAYER_ROLE.OPERATIVE);
    game=layoutId===null ? passTurn(game,{actor:seat}) : guessCard(game,{layoutId,actor:seat});
  }
  assert.equal(game.phase,GAME_PHASE.COMPLETE);
  function stats(side) {
    const h=game.history.filter(e=>!side || e.side===side);
    const clues=h.filter(e=>e.type==="clue-given");
    const hits=h.filter(e=>e.type==="card-guessed");
    return {turns:clues.length, multi:clues.filter(e=>e.number>=2).length,
      correct:hits.filter(e=>e.team===teamForSide(e.side)).length,
      wrong:hits.filter(e=>e.team===teamForSide(otherSide(e.side))).length,
      neutral:hits.filter(e=>e.team==="neutral").length, vet:hits.filter(e=>e.team==="assassin").length};
  }
  return {board,winner:game.winner,reason:game.endReason,opening,forced,...stats(),...(fallback && {fallback}),
    ...(blue!==red && {blue:stats(SIDE.BLUE),red:stats(SIDE.RED)})};
}

const target=dir+"games-"+[blue,red,partner,depth,start,count].join("-")+".json";
const rows=Array.from({length:count},(_,i)=>play(start+i));
writeFileSync(target,JSON.stringify(rows),{mode:0o600, flag:"wx"});
const sum=key=>rows.reduce((n,r)=>n+r[key],0);
console.log(target, "hits/turn", (sum("correct")/sum("turns")).toFixed(3),
  "turns/game", (sum("turns")/rows.length).toFixed(2), "Vet", sum("vet"));
