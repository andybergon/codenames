// Compare every suggestion, the quality fields, legality and the hazard path.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { env } from "@huggingface/transformers";
import { analyzeEmbeddedBoard } from "../../../src/model.js";
import { buildConceptualGuessCandidates } from "../../../src/play/concept-ranking.js";
import { ITALIAN_MODEL_OPTION } from "../../../src/model-lab.js";
import { makeBoard, words } from "../italian-runtime.mjs";
import { analyzeFixed, owner, partners, rank } from "./engines.mjs";
import { getVectors, indexFor, terms, links, read } from "./frozen.mjs";

env.allowRemoteModels = false;
env.cacheDir = resolve(".cache/huggingface");
const cached = read(".cache/treats-language/it/semrich-10000-28001-100.json");
const base = owner({depth:10000});
for (const {board, cards, clue, number, intended} of cached) {
  assert.deepEqual(makeBoard(board).cards, cards);
  const c = base(cards);
  assert.deepEqual([c.clue, c.number, c.intended], [clue,number,intended]);
}
console.log("Historic control openings", cached.length);
for (const depth of [10000,30000]) {
  const idx = indexFor(depth);
  for (let b=0; b<6; b++) {
    const {cards} = makeBoard(40001+b);
    cards.slice(0,b*2).forEach(c => {if (c.team !== "assassin") c.done = true;});
    const excludedClues = b ? [terms[1200+b], terms[9800+b], terms[12111+b]] : [];
    const exact = analyzeEmbeddedBoard(cards,getVectors(cards),idx,{language:"it", limit:6, excludedClues});
    const offline = analyzeFixed(cards,depth,excludedClues);
    assert.deepEqual(offline,exact);
    const visible = cards.filter(c => !c.done).map(({layoutId,word}) => ({layoutId,word}));
    const clue = terms[[654,9900,10000,20976,26277,29999][b]];
    for (const p of [...partners,"same"]) {
      const expected = rank(visible,clue,p);
      const swapped = visible.map(c => ({...c,team:"assassin",intended:true}));
      assert.deepEqual(rank(swapped,clue,p), expected);
      assert.equal(expected.length,visible.length);
      if (p === "same") {
        const live = await buildConceptualGuessCandidates({cards:visible,
          boardVectors:getVectors(visible), clue, clueNumber:2, italianLinks:links,
          centeringMean:idx.centering.mean,embeddingOptions:ITALIAN_MODEL_OPTION});
        assert.deepEqual(live.map(({layoutId,similarity}) => ({layoutId,similarity}))
          .sort((a,b) => b.similarity-a.similarity),expected);
      }
    }
  }
  console.log("Exact analysis, guess and role parity", depth);
}
assert.deepEqual(terms.slice(0,800),words);
