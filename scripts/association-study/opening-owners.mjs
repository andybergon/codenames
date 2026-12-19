// Hydrate the two private English Core clue selectors for offline replay.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hydrateClueShards } from "../../src/clue-index.js";
import { analyzeEmbeddedBoard } from "../../src/model.js";
import { evaluateBotClue, PLAY_CLUE_POLICY } from "../../src/play/bots.js";
import { WORD_SET, LANGUAGE, getWordsForSet } from "../../src/word-data.js";
import { boardVectorCacheIdentity, loadOrCreateBoardVectors } from "../benchmark-board-vector-cache.mjs";
import { loadSearch } from "./listener-search.mjs";

const out = "docs/evaluations/association-study/";
const source = "public/data/model-lab/bge-small/";
const read = f=>JSON.parse(readFileSync(f,"utf8"));
export const protocol = read(out+"strategy-protocol.json");
export const manifestBytes = readFileSync(source+"manifest.json");
const manifest = JSON.parse(manifestBytes);
const shards = manifest.shards.filter(x=>x.start<30000).map(x=>read(source+x.file));
export const index = hydrateClueShards(manifest,shards,30000);
const language = LANGUAGE.ENGLISH;
const wordSet = WORD_SET.OFFICIAL;
const words = getWordsForSet(wordSet,language);
export const identity = boardVectorCacheIdentity({language,wordSet,words,manifestBytes,manifest});
const cached = await loadOrCreateBoardVectors({identity,cacheDirectory:".cache/benchmark-board-vectors",
  create:async()=>{throw Error("Run the BGE 30k comparator once to hydrate board vectors");}});
export const byWord = new Map(words.map((w,i)=>[w,cached.vectors[i]]));
export const search = await loadSearch(".",protocol.main,index.clues);
assert.equal(search.identity.manifest,protocol.hashes.manifest);
const followUp = read(out+"sensitivity-protocol.json");
assert.equal(search.identity.implementation,followUp.hashes.implementation);
assert.deepEqual(search.identity.config,protocol.settings);

export function baseline(board, fixed) {
  const options = {limit:6,language,excludedClues:[],similarityCalibration:{scale:1,offset:0}};
  const analysis = fixed ? fixed(board,options)
    : analyzeEmbeddedBoard(board,board.map(c=>byWord.get(c.word)),index,options);
  const left = team=>board.filter(c=>c.team===team && !c.done).length;
  const ownRemaining = left("friendly");
  return evaluateBotClue({analysis,ownRemaining,opponentRemaining:left("enemy"),freshTargetCount:ownRemaining,
      policy:PLAY_CLUE_POLICY.HYBRID,multiTolerance:10}).selected;
}
export function choose(analysis) {
  const ranked = analysis.suggestions.sort((a,b)=>b.utility-a.utility);
  return ranked.find(s=>s.number>=2 && s.utility*100>=ranked[0].utility*100-10) ?? ranked[0];
}
