// Public-card projections for openings and complete games under the Play rules.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { boardForSide, SIDE, remainingCardsForSide, otherSide, teamForSide } from "../../../src/gameplay.js";
import { chooseBotGuess, createSeededRandom } from "../../../src/play/bots.js";
import { GAME_PHASE, PLAYER_ROLE, actorForSeat, createPlayGame, giveClue, guessCard,
  cluesForSide, passTurn, unresolvedIntendedTargetIds } from "../../../src/play/game-state.js";
import { makeBoard, language, wordSet, settings } from "../italian-runtime.mjs";
import { folder, read, save, sha } from "./frozen.mjs";
import { owner, partners, rank } from "./engines.mjs";

const [file, blue, red, task, first, n, output] = process.argv.slice(2);
const start = Number(first), size = Number(n);
assert.ok(start >= 40001 && size > 0 && size <= 1024);
assert.ok(output.startsWith(folder) && !output.includes(".."));
const variants = read(file);
const meta = { blue, red, task, first:start, n:size, spec:[variants[blue],variants[red]],
  scripts:["frozen.mjs", "engines.mjs", "run.mjs"].map(f=>sha(readFileSync(new URL(f,import.meta.url)))) };
if (existsSync(output)) {
  const prior = read(output);
  assert.deepEqual(prior.meta,meta);
  assert.equal(prior.rows.length,size);
  console.log("Using verified result",output);
  process.exit(0);
}
function makeOwner(spec) {
  const start = owner(spec);
  if (!spec.switchAfter) return start;
  assert.ok(spec.four && [1,2].includes(spec.switchAfter));
  const later = owner({depth:10000});
  return (cards, prior=[], ...args) =>
    (prior.length < spec.switchAfter ? start : later)(cards, prior, ...args);
}
const a = makeOwner(variants[blue]), b = blue===red ? a : makeOwner(variants[red]);
const view = cards => cards.filter(c=>!c.done).map(({word,layoutId}) => ({word,layoutId}));
const byRole = (cards, id) => cards.find(c=>c.layoutId===id).team;
const timing = [];
function measure(f, ...args) {
  const begin = performance.now();
  const result = f(...args);
  timing.push(performance.now()-begin);
  return result;
}
function opening(board) {
  assert.equal(blue,red);
  const {cards} = makeBoard(board);
  const {pair,...natural} = measure(a,cards,[],[],true);
  function score(c) {
    if (!c) return null;
    const observers = {};
    for (const p of [...partners,"same"]) {
      const guesses = rank(view(cards),c.clue,p).slice(0,c.number).map(g=>g.layoutId);
      assert.equal(new Set(guesses).size,c.number);
      const roles = guesses.map(id=>byRole(cards,id));
      const error = roles.findIndex(r=>r!=="friendly");
      const hits = error<0 ? guesses.length : error;
      const targets = guesses.filter(id=>c.intended.includes(id)).length;
      observers[p] = { hits, error:roles[error] ?? null, targets, weak:guesses.includes(c.weak) };
    }
    return {...c,observers};
  }
  return {board,natural:score(natural),pair:score(pair)};
}

function play(board) {
  assert.ok([...partners,"same","plus"].includes(task));
  const paired = ["same","plus"].includes(task);
  const {seed,cards} = makeBoard(board);
  // Search depth belongs to the offline Owner only. Every other game rule is
  // the same on both sides, including the default pass and repeat policies.
  let game = createPlayGame({botSettings:settings, cards, seed, language, wordSet,
    humanSeat:{side:SIDE.BLUE,role:PLAYER_ROLE.SPYMASTER}});
  let actions=0, passes=0;
  const counts = () => ({turns:0, multi:0, tail:0, declared:0, correct:0, wrong:0,
    neutral:0, vet:0, rescue:0, forced:0, pass:0, early:0, twos:0, firstTwo:0, both:0});
  const sides = {[SIDE.BLUE]:counts(),[SIDE.RED]:counts()};
  while (game.phase!==GAME_PHASE.COMPLETE && actions++<200) {
    const side = game.activeSide;
    const stat = sides[side];
    const actor = role=>actorForSeat(game,side,role);
    const ownRemaining = remainingCardsForSide(game.cards,side);
    const opponentRemaining = remainingCardsForSide(game.cards,otherSide(side));
    if (game.phase===GAME_PHASE.AWAITING_CLUE) {
      const picked = measure(side===SIDE.BLUE ? a : b, boardForSide(game.cards,side),
          cluesForSide(game,side), unresolvedIntendedTargetIds(game,side));
      const {clue,number,intended} = picked;
      stat.turns++;
      stat.multi += +(number>1);
      stat.twos += +(number===2);
      stat.declared += number;
      stat.tail += +picked.extra;
      stat.rescue += +picked.rescue;
      game = giveClue(game,{clue,number,actor:actor(PLAYER_ROLE.SPYMASTER),intendedLayoutIds:intended});
      continue;
    }
    const {clue, number, guesses} = game.currentTurn;
    const candidates = rank(view(game.cards),clue,paired ? "same" : task,
      task==="plus" ? variants[side===SIDE.BLUE ? blue : red].operative : null);
    const random = createSeededRandom([game.seed,game.turnNumber,game.history.length].join(":"));
    let layoutId = guesses.length>=number ? null : paired ?
      chooseBotGuess({aggression:settings.operativeAggression,candidates,guessesMade:guesses.length,
        clueNumber:number,noise:settings.operativeNoise,ownRemaining,opponentRemaining,random}) :
      candidates[0].layoutId;
    if (layoutId===null && passes>=2) {
      layoutId=candidates[0].layoutId;
      stat.forced++;
    }
    passes = layoutId===null ? passes+1 : 0;
    const seat = actor(PLAYER_ROLE.OPERATIVE);
    if (layoutId===null) {
      stat.pass++;
      stat.early += +(guesses.length<number);
      game=passTurn(game,{actor:seat});
    } else {
      const team = byRole(game.cards,layoutId);
      if (team===teamForSide(side)) {
        stat.correct++;
        if (number===2) stat[guesses.length===0 ? "firstTwo" : "both"]++;
      } else if (team===teamForSide(otherSide(side))) stat.wrong++;
      else if (team==="neutral") stat.neutral++;
      else { assert.equal(team,"assassin"); stat.vet++; }
      game=guessCard(game,{layoutId,actor:seat});
    }
  }
  assert.equal(game.phase,GAME_PHASE.COMPLETE,"Stall on board "+board);
  const stats = Object.fromEntries(Object.keys(counts()).map(k=>[k,sides[SIDE.BLUE][k]+sides[SIDE.RED][k]]));
  assert.equal(stats.turns,game.history.filter(e=>e.type==="clue-given").length);
  assert.equal(stats.correct+stats.wrong+stats.neutral+stats.vet,
    game.history.filter(e=>e.type==="card-guessed").length);
  return {board,winner:game.winner,reason:game.endReason,...stats,...(blue!==red && sides)};
}

const rows=[];
for (let board=start; board<start+size; board++) {
  rows.push(task==="open" ? opening(board) : play(board));
  if (rows.length%64===0) console.log(blue,red,task,rows.length,size);
}
timing.sort((a,b)=>a-b);
const duration = {n:timing.length,median:timing[Math.floor(.5*timing.length)],
  p95:timing[Math.floor(.95*timing.length)], max:timing.at(-1), rss:process.resourceUsage().maxRSS};
save(output,JSON.stringify({meta,duration,rows}));
console.log(blue,red,task,size,Math.round(duration.median)+"ms",Math.round(duration.rss/1024)+"MB");
