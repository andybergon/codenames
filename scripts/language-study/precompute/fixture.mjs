import { readFileSync as file } from "node:fs";
import { hydrateClueShards } from "../../../src/clue-index.js";
import { italianOwnerIndex, withItalianOwners, decodeItalianAssociations, decodeItalianOwners,
  decodeItalianChecks, ITALIAN_CHECKS } from "../../../src/italian-associations.js";
import { byWord, makeBoard, words, settings } from "../italian-runtime.mjs";
import { evaluateBotClue } from "../../../src/play/bots.js";
import { boardForSide } from "../../../src/gameplay.js";

export const dir = "public/data/model-lab/it/multilingual-e5-small/";
const read = f => JSON.parse(file(dir + f));
const manifest = read("manifest.json");
manifest.italianLinks = await decodeItalianAssociations(
  file(dir + manifest.associations.file), manifest.associations);
const packed = await decodeItalianOwners(file(dir + manifest.owners.file), manifest);
const checks = await decodeItalianChecks(file(dir + ITALIAN_CHECKS.file), manifest);
const base = hydrateClueShards(manifest, manifest.shards.map(s => read(s.file)), 30000);
export const human = withItalianOwners(base, packed, checks);
export const bots = italianOwnerIndex(human, false);
export const vectors = cards => cards.map(c => byWord.get(c.word.toLowerCase()));
export function board(seed, red = false) {
  const {cards} = makeBoard(seed);
  return red ? boardForSide(cards, "red") : cards;
}
export { byWord, words };
export function select(cards, analysis) {
  const left = team => cards.filter(c => !c.done && c.team === team).length;
  return evaluateBotClue({ analysis, ownRemaining: left("friendly"), opponentRemaining: left("enemy"),
    freshTargetCount: left("friendly"), policy: settings.cluePolicy,
    multiTolerance: settings.multiTolerance }).selected;
}
