// Frozen current policies, with a native clue lane separate from shortlist reranking.
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { BOARD_ORDER, createGeneratedBoardState } from "../../src/board-share.js";
import { isForbiddenClue, createFixedEnglishAnalyzer } from "../../src/model.js";
import { DEFAULT_PLAY_BOT_SETTINGS } from "../../src/play/settings.js";
import { loadPartnerEngine } from "../../server/partner-engine.js";
import { baseline, index, byWord } from "../association-study/opening-owners.mjs";
const dir = ".cache/treats-language/en/";
const read = f => JSON.parse(readFileSync(dir + f + ".json", "utf8"));
const write = (name, x) => writeFileSync(dir + name + ".json", JSON.stringify(x), {mode:0o600});
const models = ["astra", "sol", "terra"];

function board(n) {
  const b = Buffer.alloc(8);
  b.write("CODE", 0);
  b.writeUInt32BE(n, 4);
  const {cards, randomLayoutOrder: order} = createGeneratedBoardState(
    b.toString("base64url"), BOARD_ORDER.RANDOM, "official", "en");
  return cards.sort((x, y) => order.indexOf(x.layoutId) - order.indexOf(y.layoutId))
    .map(({word, team, done, layoutId}) => ({word, team, done, layoutId}));
}

function project(cards) {
  const words = team => cards.filter(c=>c.team===team).map(c=>c.word.toLowerCase());
  return {friendly:words("friendly"), neutral:words("neutral"), enemy:words("enemy"),
    assassin:words("assassin"), previous:[]};
}

function candidate(c) {
  return {clue:c.clue, number:c.number, words:c.targets.map(t=>t.word.toLowerCase())};
}

function checked({clue, number, words}, cards) {
  clue = clue.toLowerCase().trim();
  words = words.map(w=>w.trim().toLowerCase());
  const friendly = project(cards).friendly;
  const error = !/^[a-z]+$/.test(clue) ? "format" :
    !Number.isInteger(number) || number < 1 || number > friendly.length ||
    words.length !== number || new Set(words).size !== number || words.some(w=>!friendly.includes(w)) ?
      "targets" : isForbiddenClue(clue,cards.map(c=>c.word)) ? "illegal" : null;
  return {clue, number, words, error};
}

if (process.argv.includes("--prepare")) {
  const partner = await loadPartnerEngine(".");
  const fixed = createFixedEnglishAnalyzer([...byWord.keys()], [...byWord.values()], index);
  const rows = [];
  for (let n=21001;n<=21064;n++) {
    const cards = board(n);
    const bge = checked(candidate(baseline(cards, fixed)), cards);
    if (n<21004) assert.deepEqual(bge,checked(candidate(baseline(cards)),cards));
    const {missedTargetTiming:timing, multiTolerance:tolerance}=DEFAULT_PLAY_BOT_SETTINGS;
    const four = checked(candidate(partner.run({action:"four",cards,excluded:[],missed:[],timing,tolerance}).selected), cards);
    assert.ok(!bge.error && !four.error);
    rows.push({board:n,cards,options:{bge,four}});
  }
  write("open",rows);
  write("owner",rows.map(r=>project(r.cards)));
  console.log("Prepared",rows.length,"paired BGE + Four boards");
} else {
  const rows = read("open");
  const raw = Object.fromEntries(models.map(m=>[m,read("owner-"+m).results]));
  const count = raw.astra.length;
  assert.ok(models.every(m=>raw[m].length===count));
  for (const [i, row] of rows.slice(0,count).entries()) {
    for (const m of models) {
      const proposed = checked(raw[m][i], row.cards);
      if (proposed.number > 4) proposed.error="count";
      row.options[m]=proposed;
    }
  }
  write("offers", rows.slice(0,count));
  for (const m of models) console.log(m,count,"invalid",rows.slice(0,count).filter(r=>r.options[m].error).length);
}
