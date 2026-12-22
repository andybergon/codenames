// Run from the repository root with the verified English Core research cache.
import assert from "node:assert/strict";
import { BOARD_ORDER, createGeneratedBoardState } from "../../../src/board-share.js";
import { prior, release } from "./release.mjs";
import { DEFAULT_PLAY_BOT_SETTINGS } from "../../../src/play/settings.js";
import { chooseFour, loadPartnerEngine, validPartnerRequest } from "../../../server/partner-engine.js";
import { loadSearch, VARIANTS } from "../../association-study/listener-search.mjs";
import { baseline, index, byWord } from "../../association-study/opening-owners.mjs";
import { digest, environment, rotate, round, stats } from "./stats.mjs";

const { missedTargetTiming: timing, multiTolerance: tolerance } = DEFAULT_PLAY_BOT_SETTINGS;
const start = performance.now();
const fixed = prior.createFixedEnglishAnalyzer([...byWord.keys()], [...byWord.values()], index);
const buildMs = performance.now() - start;
// Research-only variant. Keep even the early legality gate identical to production.
const name = "single-early-test";
assert.ok(!Object.hasOwn(VARIANTS, name));
VARIANTS[name] = { ...VARIANTS["four-legal"], models: ["bge"] };
const single = await loadSearch(".", name, index.clues);
delete VARIANTS[name];
const t0 = performance.now();
const full = await loadPartnerEngine(".");
const engineMs = performance.now() - t0;
const run = {
  standard: body => baseline(body.cards, (board, options) =>
    prior.analyzeEmbeddedBoard(board, board.map(c => byWord.get(c.word)), index, options)),
  fixed: body => baseline(body.cards, fixed),
  single: body => {
    assert.ok(validPartnerRequest(body));
    return chooseFour(single.analyze(body.cards, body.excluded).suggestions, body).selected;
  },
  four: body => full.run(body).selected,
};
function board(i) {
  const code = Buffer.alloc(8);
  code.write("CODE");
  code.writeUInt32BE(i, 4);
  const { cards, randomLayoutOrder: order } = createGeneratedBoardState(
    code.toString("base64url"), BOARD_ORDER.RANDOM, "official", "en");
  cards.sort((x, y) => order.indexOf(x.layoutId) - order.indexOf(y.layoutId));
  return { action: "four", cards: cards.map(({word, team, done, layoutId}) => ({word, team, done, layoutId})),
    excluded: [], missed: [], timing, tolerance };
}
const names = Object.keys(run);
const series = Object.fromEntries(names.map(k => [k, []]));
const choices = Object.fromEntries(names.map(k => [k, []]));
const count = 64;
const rounds = 2;
const first = 21001;
for (let r = 0; r < rounds; r++) {
  for (let j = r ? 0 : -5; j < count; j++) {
    const i = r ? count - 1 - j : j;
    const body = board(first + i);
    const results = {};
    for (const k of rotate(names, j + count, r)) {
      const t = performance.now();
      const c = run[k](body);
      const elapsed = performance.now() - t;
      results[k] = c;
      if (j < 0) continue;
      series[k].push(elapsed);
      const stamp = [c.clue, c.number, ...c.targets.map(t => t.layoutId)];
      if (r) assert.deepEqual(stamp, choices[k][i]);
      else choices[k].push(stamp);
    }
    assert.deepEqual(results.standard, results.fixed);
  }
}
console.log(JSON.stringify({
  ...environment, release, first, count, rounds, warmup: 5, buildFixedMs: round(buildMs),
  loadPartnerEngineMs: round(engineMs), modelOrder: VARIANTS["four-legal"].models,
  modelTableBytes: index.clues.length * byWord.size * 4,
  differentClueOrNumber: choices.single.filter(([c, n], i) =>
    c !== choices.four[i][0] || n !== choices.four[i][1]).length,
  results: Object.fromEntries(names.map(k => [k, { ...stats(series[k]), hash: digest(JSON.stringify(choices[k])) }])),
}, null, 2));
