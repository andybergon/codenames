// Compare the runtime Italian Owner on matched, non-reserved boards; evaluate
// only after projection to a public shuffled list, a clue and a number.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { analyzeEmbeddedBoard, isForbiddenClue } from "../../src/model.js";
import { evaluateBotClue } from "../../src/play/bots.js";
import { dir, language, byWord, settings, createIndex, makeBoard } from "./italian-runtime.mjs";

const [variant, firstArg, countArg, depthArg] = process.argv.slice(2);
const start = Number(firstArg);
const count = Number(countArg);
const depth = Number(depthArg ?? 10000);
assert.ok(start >= 20000 && count <= 2048 && [3000,10000].includes(depth));
const index = createIndex(variant, depth);
const rows = [];
for (let board=start; board<start+count; board++) {
  const {cards} = makeBoard(board);
  const analysis = analyzeEmbeddedBoard(cards,cards.map(c=>byWord.get(c.word.toLowerCase())),index,
    {language,limit:6,excludedClues:[]});
  const common = {analysis, ownRemaining:9, opponentRemaining:8, freshTargetCount:9,
      policy:settings.cluePolicy, multiTolerance:settings.multiTolerance};
  const {selected} = evaluateBotClue(common);
  assert.ok(selected && !isForbiddenClue(selected.clue,cards.map(c=>c.word),{language}));
  rows.push({board, cards, clue:selected.clue, number:selected.number,
    intended:selected.targets.map(x=>x.layoutId)});
}
const target = dir + [variant,depth,start,count].join("-")+".json";
writeFileSync(target,JSON.stringify(rows),{mode:0o600, flag:"wx"});
console.log(target,rows.length,"legal clues");
