// Read clue words alone. Stop before the external test harness joins the answers.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { env } from "@huggingface/transformers";
import { centerEmbeddings, embedTerms } from "../../../src/embeddings.js";
import { ITALIAN_MODEL_OPTION } from "../../../src/model-lab.js";
import { dotVectors } from "../../../src/play/concept-ranking.js";
import { byWord, words } from "../italian-runtime.mjs";
import { model, links, indexFor } from "./frozen.mjs";

env.allowRemoteModels = false;
env.cacheDir = resolve(".cache/huggingface");
const {centering:{mean}} = indexFor(10000);
const cues = JSON.parse(readFileSync(0));
assert.ok(cues.length < 1000 && new Set(cues).size === cues.length);
const rows = [];
for (const cue of cues) {
  const i = links.id(cue);
  const [v] = centerEmbeddings(await embedTerms([cue],ITALIAN_MODEL_OPTION),mean);
  rows.push(words.map((w,j) => {
    if (model.isForbiddenClue(cue,[w],{language:"it"})) return null;
    const direct = dotVectors(v,byWord.get(w));
    return i === undefined ? direct : links.score(i,j,direct);
  }));
}
process.stdout.write(JSON.stringify(rows));
