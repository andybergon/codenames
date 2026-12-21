// Supplementary cue test. Receive the stimulus names only. Compare the
// target and warning channels separately, before any team-specific scoring.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { adjustSemanticSimilarity, isForbiddenClue } from "../../src/model.js";
import { language, words, byWord, createIndex } from "./italian-runtime.mjs";

const selection = JSON.parse(readFileSync("docs/evaluations/language-study/meaning-selection.json"));
const index = createIndex("e5", 10000);
const tables = { e5: null, prior: createIndex(selection.prior, 10000).italianLinks,
  candidate: createIndex(selection.name, 10000).italianLinks };
const cues = JSON.parse(readFileSync(0, "utf8"));
assert.equal(new Set(cues).size, 62);

function cosine(i, word) {
  const offset = index.dimensions * i;
  const board = byWord.get(word);
  let total = 0;
  for (let d=0; d<index.dimensions; d++) total += board[d] * index.vectors[offset+d];
  return total / index.quantization.scale;
}

const output = {};
for (const cue of cues) {
  const i = index.clues.indexOf(cue);
  if (i<0) continue;  // Clue giving can only search the first 10k words.
  const cards = words.filter(w=>!isForbiddenClue(cue,[w],{language}));
  const scores = cards.map(w => cosine(i,w));
  const result = {};
  for (const [arm, links] of Object.entries(tables)) {
    if (links) assert.equal(links.id(cue),i);
    const pairs = cards.map((word,j)=>{
      const direct = scores[j];
      const support = links ? links.clueScore(i, links.id(word), direct) : direct;
      const target = Math.fround(adjustSemanticSimilarity(cue, word, support, {language}));
      const warning = links ? Math.fround(links.warning(i, links.id(word), direct, support)) : target;
      assert.ok(Number.isFinite(target) && Number.isFinite(warning));
      return {word,target,warning};
    });
    const rank = key => pairs.toSorted((a,b)=>b[key]-a[key]).map(c=>c.word);
    result[arm] = {target:rank("target"), warning:rank("warning")};
  }
  output[cue] = result;
}
process.stdout.write(JSON.stringify(output));
