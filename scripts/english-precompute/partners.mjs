// Compare every surviving suggestion, including floating point risk fields,
// before the final choice and the usual response truncation. No private rows
// or recorded guesses are written by this test.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { board, dictionary, prior, release } from "./fixture.mjs";
import { digest, environment, stats } from "../language-study/precompute/stats.mjs";
import { boardForSide } from "../../src/gameplay.js";
import { buildClueLegalityFilter } from "../../src/model.js";
import { PLAY_MISSED_TARGET_TIMING } from "../../src/play/settings.js";
import { loadSearch } from "../association-study/listener-search.mjs";
import { loadFourSearch } from "../../server/four-search.js";
import { chooseFour, validPartnerRequest } from "../../server/partner-engine.js";

const dir = ".cache/strategy-study/owner";
const verified = async (path, hash) => {
  const b = await readFile(path);
  assert.equal(digest(b), hash);
  return b;
};
const manifest = "6b1eadfd693dea37870c7e57fa65eb064da32c3e17aa580378db66f04dcfd2f9";
const info = JSON.parse(await verified(dir + "/manifest.json", manifest));
const { clues } = await dictionary();
const reference = await loadSearch(".", "four-legal", clues);
const cached = await loadFourSearch(dir, info, clues, verified);
const first = 116001, count = 64, samples = [], choices = [];
const timings = Object.values(PLAY_MISSED_TARGET_TIMING);
const cases = ["opening", "other side", "partial", "one left", "reordered", "undo"];
let suggestions = 0, repeated = 0, rescued = 0;
for (let i = 0; i < count; i++) {
  const cards = board(first + i).cards.map(({ word, layoutId, team, done }) => ({ word, layoutId, team, done }));
  const red = boardForSide(cards, "red");
  const side = i % 2 ? cards : red;
  const last = side.find(c => c.team === "friendly");
  const active = side.map(c => ({ ...c, done: c.team === "friendly" && c !== last }));
  const seen = side.map((c, j) => ({ ...c, done: j % 3 === 0 && c.team !== "assassin" &&
    c !== last && c !== side.find(x => x.team === "enemy") }));
  let opener;
  for (const [j, input] of [cards, red, seen, active, side.toReversed(), cards].entries()) {
    const excluded = j < 2 || j === 5 ? [] :
      [opener.selected.clue.toUpperCase(), " " + opener.selected.clue + " ", ...clues.slice(0, i % 18)];
    const missed = input.filter(c => !c.done && c.team === "friendly").slice(0, (i + j) % 4).map(c => c.layoutId);
    const body = { action: "four", cards: input, excluded, missed,
      timing: timings[(i + j) % timings.length], tolerance: (i * 3 + j) % 21 };
    assert.ok(validPartnerRequest(body));
    const expected = reference.analyze(input, excluded).suggestions;
    const actual = cached(input, excluded);
    assert.deepEqual(actual, expected, "Four ranking drift at " + i + "/" + j);
    const chosen = chooseFour(actual, body);
    assert.deepEqual(chosen, prior.chooseFour(expected, body));
    if (j === 0) opener = chosen;
    if (j === 5) {
      assert.deepEqual(chooseFour(actual, { ...body, timing: timings[i % timings.length],
        tolerance: (i * 3) % 21, missed: input.filter(c => c.team === "friendly").slice(0, i % 4)
          .map(c => c.layoutId) }), opener);
      repeated++;
    }
    assert.ok(!excluded.includes(chosen.selected.clue.toUpperCase()));
    samples.push(actual.length);
    suggestions += actual.length;
    rescued += Number(Boolean(chosen.selected.rescued));
    choices.push([chosen.selected.clue, chosen.selected.number, chosen.selected.targets.map(c => c.layoutId)]);
  }
}

// Force the all-unsafe branch and exact ties. The real private tables above
// cannot guarantee either. Flat evidence orders by clue index and input order.
const tied = await loadFourSearch(dir, info, clues, () => Buffer.alloc(4 * clues.length * info.words.length));
let forcedRescues = 0;
for (let i = 0; i < 8; i++) {
  const input = board(first + i).cards;
  if (i & 1) input.reverse();
  const veto = buildClueLegalityFilter(input.map(c => c.word), "en");
  const expected = clues.slice(i).find(c => !veto(c));
  const result = tied(input, clues.slice(0, i));
  assert.equal(result.length, 1);
  const [picked] = result;
  assert.equal(picked.rescued, true);
  assert.equal(picked.number, 1);
  assert.equal(picked.clue, expected);
  assert.equal(picked.targets[0].layoutId, input.find(c => c.team === "friendly").layoutId);
  assert.ok(Math.abs(picked.vet - 1 / 25) < 1e-14);
  forcedRescues++;
}
console.log(JSON.stringify({ ...environment, release, manifest, first, count, cases,
  rankings: samples.length, suggestions, length: stats(samples), repeated, rescued, forcedRescues,
  mismatches: 0, choices: digest(JSON.stringify(choices)) }, null, 2));
