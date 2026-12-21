import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createGeneratedBoardState, BOARD_ORDER } from "../../src/board-share.js";
import { readItalianAssociations } from "../../src/italian-associations.js";
import { hydrateClueShards } from "../../src/clue-index.js";
import { ITALIAN_EXTENDED_WORDS as words } from "../../src/word-data.js";
import { normalizePlayBotSettings } from "../../src/play/settings.js";
import { boardVectorCacheIdentity, loadOrCreateBoardVectors } from "../benchmark-board-vector-cache.mjs";

const dir = ".cache/treats-language/it/";

const source = "public/data/model-lab/it/multilingual-e5-small/";
const read = f=>JSON.parse(readFileSync(f,"utf8"));
const manifestBytes = readFileSync(source+"manifest.json");
const manifest = JSON.parse(manifestBytes);
const shards = manifest.shards.map(s=>read(source+s.file));

const language="it", wordSet="extended";
const identity = boardVectorCacheIdentity({language,wordSet,words,manifestBytes,manifest});
const cached = await loadOrCreateBoardVectors({identity,cacheDirectory:".cache/benchmark-board-vectors",
  create:async()=>{throw Error("Warm up the normal Italian benchmark first");}});
const byWord = new Map(words.map((w,i)=>[w,cached.vectors[i]]));
const settings = normalizePlayBotSettings({},language);

function createIndex(variant, depth) {
  assert.ok([3000, 10000].includes(depth) && /^[a-z0-9]+$/.test(variant));
  const index = hydrateClueShards(manifest,shards,depth);
  if (variant !== "e5") index.italianLinks = readItalianAssociations(read(dir+variant+".json"));
  return index;
}

function makeBoard(board) {
  const b = Buffer.alloc(8);
  b.write("CODE");
  b.writeUInt32BE(board,4);
  const seed = b.toString("base64url");
  const {cards,randomLayoutOrder:order} = createGeneratedBoardState(seed,BOARD_ORDER.RANDOM,wordSet,language);
  cards.sort((x,y)=>order.indexOf(x.layoutId)-order.indexOf(y.layoutId));
  return { seed, cards };
}

export { dir, language, wordSet, words, byWord, settings, createIndex, makeBoard };
