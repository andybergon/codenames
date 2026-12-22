// Complete paired games. One fixed public listener per board substitutes
// for the human guesser. Swap sides and cluster both games under their board.
import assert from "node:assert/strict";
import { teamForSide } from "../../../src/gameplay.js";
import { buildConceptualGuessCandidates } from "../../../src/play/concept-ranking.js";
import { analyzeEmbeddedBoard } from "../../../src/model.js";
import { createItalianBoardCache } from "../../../src/italian-board.js";
import { makeBoard } from "../italian-runtime.mjs";
import { playBoth } from "./simulate.mjs";
import { e5, banks, listeners, embed, paired, mean, round, draws } from "./panel.mjs";
import { human, vectors as canonical } from "./fixture.mjs";
import { cardVectors } from "./frozen-vectors.mjs";
import { digest, environment } from "./stats.mjs";
import { makeAverage } from "./average.mjs";

const first = 97001, count = 512;
const trial = [], cues = new Map(), links = human.italianLinks;
const arms = ["live", "deck", "packed", "both", "average"];
const average = await makeAverage(embed);
function outcome({ game, forced, turns }, seat) {
  function stats(role) {
    const history = game.history.filter(e => (e.side === seat) === (role === "human"));
    const clues = history.filter(e => e.type === "clue-given");
    const hits = history.filter(e => e.type === "card-guessed");
    return { clues: clues.length, hits: hits.filter(e => e.team === teamForSide(e.side)).length,
      vets: hits.filter(e => e.team === "assassin").length,
      wrong: hits.filter(e => e.team !== "assassin" && e.team !== teamForSide(e.side)).length };
  }
  const human = stats("human"), pair = stats("pair");
  assert.equal(human.clues + pair.clues, turns);
  assert.equal(human.vets + pair.vets, Number(game.endReason === "assassin"));
  return { win: Number(game.winner === seat), turns, forced, human, pair };
}

for (let i = 0; i < count; i++) {
  const { seed, cards } = makeBoard(first + i);
  const listener = listeners[i % listeners.length];
  const live = await embed(cards.map(c => c.word.toLowerCase()));
  const packed = cardVectors(human, cards);
  const deck = canonical(cards);
  const current = new Map(cards.map((c, j) => [links.id(c.word), live[j]]));
  const matches = {};
  for (const arm of arms) {
    const ownerVectors = arm === "live" ? live : arm === "deck" ? deck :
      arm === "average" ? average.lookup(cards) : packed;
    const skipE5 = arm === "both" || arm === "average";
    const italianCache = createItalianBoardCache();
    matches[arm] = [];
    for (const seat of ["blue", "red"]) {
      const completed = await playBoth({
        cards, seed, seat,
        owner({ oriented, index, options, pick }) {
          return pick(analyzeEmbeddedBoard(oriented, ownerVectors, index, { ...options, italianCache }));
        },
        async guess({ cards: visible, clue, number, humanSide }) {
          const row = links.id(clue);
          assert.ok(row >= 0 && row < 30000);
          if (humanSide) {
            const candidates = visible.filter(c => !c.done).map(({ word, layoutId }) => ({
              layoutId, rankingScore: listener[row * 800 + links.id(word)],
            }));
            return { candidates, compulsory: true };
          }
          let clueVector;
          if (skipE5) {
            [clueVector] = cardVectors(human, [{ word: clue }], null, 30000);
          } else {
            if (!current.has(row) && !cues.has(row)) cues.set(row, (await embed([clue.toLowerCase()]))[0]);
            clueVector = current.get(row) ?? cues.get(row);
          }
          const ranked = await buildConceptualGuessCandidates({
            cards: visible, clue, clueVector, clueNumber: number, italianLinks: links,
            boardVectors: skipE5 ? ownerVectors : live,
          });
          return { candidates: ranked.filter(c => !c.done) };
        },
      });
      matches[arm].push(outcome(completed, seat));
    }
  }
  trial.push(matches);
  if ((i + 1) % 64 === 0) console.error("Paired boards", i + 1);
}
await e5.dispose();
const results = {};
const sum = a => a.reduce((s, x) => s + x, 0);
for (const arm of arms) {
  const games = trial.flatMap(t => t[arm]);
  const summary = results[arm] = { games: games.length, humanWins: sum(games.map(t => t.win)),
    meanTurns: round(mean(games.map(t => t.turns))), forced: sum(games.map(t => t.forced)) };
  if (arm !== "live") summary.winDelta95 = paired(trial.map(t =>
    mean(t[arm].map(x => x.win)) - mean(t.live.map(x => x.win))));
  for (const name of ["human", "pair"]) {
    const total = field => sum(games.map(t => t[name][field]));
    const hits = total("hits"), turns = total("clues");
    const result = summary[name] = { hits, turns, hitsPerTurn: round(hits / turns),
      wrongOrNeutral: total("wrong"), vetLosses: total("vets") };
    if (arm !== "live") result.vetDelta95 = paired(trial.map(t =>
      mean(t[arm].map(x => x[name].vets)) - mean(t.live.map(x => x[name].vets))));
  }
}
console.log(JSON.stringify({ ...environment, first, count, draws, banks, average: average.info,
  hash: digest(JSON.stringify(trial)), results }, null, 2));
