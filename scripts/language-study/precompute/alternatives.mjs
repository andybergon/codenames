// Fresh, paired diagnostic of the two ways to avoid E5 for an Owner.
// Both profiles see the same 25 cards. The listeners receive public data only.
import assert from "node:assert/strict";
import { createItalianBoardCache } from "../../../src/italian-board.js";
import { analyzeEmbeddedBoard } from "../../../src/model.js";
import { dotVectors } from "../../../src/play/concept-ranking.js";
import { human, bots, vectors as canonical, board, select } from "./fixture.mjs";
import { cardVectors } from "./frozen-vectors.mjs";
import { digest, environment } from "./stats.mjs";

import { makeAverage } from "./average.mjs";
import { e5, banks, listeners, embed, paired, mean, round, draws } from "./panel.mjs";
const first = 95001, count = 1024;
const cues = new Map(), links = human.italianLinks;
async function rankings(words, live, clue) {
  const row = links.id(clue);
  assert.ok(row >= 0 && row < 30000);
  const columns = words.map(w => links.id(w));
  function rank(scores) {
    return words.map((_, i) => i).sort((i, j) => scores[j] - scores[i]);
  }
  if (!cues.has(row)) cues.set(row, (await embed([clue.toLowerCase()]))[0]);
  const vector = cues.get(row);
  return {
    panel: listeners.map(table => rank(columns.map(c => table[row * 800 + c]))),
    e5: [rank(columns.map((c, i) => links.score(row, c, dotVectors(vector, live[i]))))],
  };
}
function evaluate(cards, number, orderings) {
  const score = { hits: 0, enemy: 0, neutral: 0, assassin: 0 };
  for (const order of orderings) {
    for (const pos of order.slice(0, number)) {
      const team = cards[pos].team;
      if (team !== "friendly") { score[team]++; break; }
      score.hits++;
    }
  }
  for (const k in score) score[k] /= orderings.length;
  return score;
}

const average = await makeAverage(embed);
console.error("Frozen 32-batch calibration", average.info.hash);
const trial = { human: [], pair: [] };
for (let seed = first; seed < first + count; seed++) {
  const cards = board(seed), words = cards.map(c => c.word.toLowerCase());
  const live = await embed(words);
  const arms = { live, deck: canonical(cards), packed: cardVectors(human, cards), average: average.lookup(cards) };
  const perBoard = { human: {}, pair: {} };
  for (const [arm, values] of Object.entries(arms)) {
    const italianCache = createItalianBoardCache();
    for (const [name, index] of Object.entries({ human, pair: bots })) {
      const result = analyzeEmbeddedBoard(cards, values, index, { language: "it", limit: 6, italianCache });
      const { clue, number, targets } = select(cards, result);
      const { panel, e5 } = await rankings(words, live, clue);
      perBoard[name][arm] = {
        clue, number, targets: targets.map(t => t.layoutId).join("/"),
        panel: evaluate(cards, number, panel), e5: evaluate(cards, number, e5),
      };
    }
  }
  for (const name in trial) trial[name].push(perBoard[name]);
  if ((seed - first + 1) % 128 === 0) console.error("Openings", seed - first + 1);
}
await e5.dispose();
const results = {};
for (const [name, pairs] of Object.entries(trial)) {
  const rows = {};
  for (const arm of Object.keys(pairs[0])) {
    const different = pairs.filter(p => p[arm].clue !== p.live.clue || p[arm].number !== p.live.number);
    const armReport = rows[arm] = {
      changes: different.length,
      anyChange: pairs.filter(p => p[arm].clue !== p.live.clue || p[arm].number !== p.live.number ||
        p[arm].targets !== p.live.targets).length,
      multi: pairs.filter(p => p[arm].number >= 2).length,
    };
    for (const key of ["panel", "e5"]) {
      const scores = {};
      for (const metric of ["hits", "enemy", "neutral", "assassin"]) {
        scores[metric] = round(mean(pairs.map(p => p[arm][key][metric])));
      }
      if (arm !== "live") scores.hitDelta95 = paired(pairs.map(p => p[arm][key].hits - p.live[key].hits));
      armReport[key] = scores;
    }
  }
  results[name] = rows;
}
console.log(JSON.stringify({ ...environment, first, count, draws, banks, average: average.info, hash: digest(JSON.stringify(trial)), results }, null, 2));
