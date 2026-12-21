// Read only stimulus words. The Python scorer holds the participants' responses.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { env } from "@huggingface/transformers";
import { decodeItalianAssociations } from "../../src/italian-associations.js";
import { isForbiddenClue } from "../../src/model.js";
import { ITALIAN_MODEL_OPTION } from "../../src/model-lab.js";
import { buildConceptualGuessCandidates } from "../../src/play/concept-ranking.js";
import { centerEmbeddings, embedTerms } from "../../src/embeddings.js";
import { dir, language, words, byWord, createIndex } from "./italian-runtime.mjs";

env.allowRemoteModels = false;
env.cacheDir = resolve(".cache/huggingface");
const { name,sha256 } = JSON.parse(readFileSync("docs/evaluations/language-study/selection.json"));
const bytes = readFileSync(dir+name+".json");
const selected = await decodeItalianAssociations(bytes, {sha256, bytes:bytes.length}, {guesserOnly:true});
const {centering:{mean}} = createIndex("e5",10000);
const cues = JSON.parse(readFileSync(0,"utf8"));
assert.equal(new Set(cues).size,62);
const output = {};
for (const clue of cues) {
  const clueVector = centerEmbeddings(await embedTerms([clue],ITALIAN_MODEL_OPTION),mean)[0];
  const cards = words.filter(w=>!isForbiddenClue(clue,[w],{language}))
    .map((word,layoutId)=>({word,layoutId,done:false}));
  const boardVectors = cards.map(t=>byWord.get(t.word));
  const result = { covered:selected.id(clue)!==undefined };
  for (const [arm,italianLinks] of Object.entries({baseline:null,candidate:selected})) {
    const choices = await buildConceptualGuessCandidates({clue,clueNumber:1,clueVector,
      boardVectors,cards,italianLinks});
    assert.ok(choices.length === cards.length && choices.every(t=>Number.isFinite(t.rankingScore)));
    choices.sort((a,b)=>b.rankingScore-a.rankingScore || a.layoutId-b.layoutId);
    result[arm] = choices.map(t=>cards[t.layoutId].word);
  }
  if (!result.covered) assert.deepEqual(result.baseline,result.candidate);
  output[clue] = result;
}
process.stdout.write(JSON.stringify(output));
