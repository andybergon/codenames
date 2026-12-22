// Compare the shipped code on identical boards. No inference provider is contacted.
import assert from "node:assert/strict";
import { readFileSync as file, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { cpus } from "node:os";
import { analyzeEmbeddedBoard } from "../../../src/model.js";
import { evaluateBotClue } from "../../../src/play/bots.js";
import { makeBoard, byWord, settings } from "../../../scripts/language-study/italian-runtime.mjs";
import { hydrateClueShards } from "../../../src/clue-index.js";
import {
  italianOwnerIndex,
  withItalianOwners,
  decodeItalianAssociations,
  decodeItalianOwners,
} from "../../../src/italian-associations.js";
const dir = "public/data/model-lab/it/multilingual-e5-small/";
const read = (s) => JSON.parse(file(dir + s));
const manifest = read("manifest.json");
manifest.italianLinks = await decodeItalianAssociations(
  file(dir + manifest.associations.file),
  manifest.associations,
);
const packed = await decodeItalianOwners(file(dir + manifest.owners.file), manifest);
const load = (n) =>
  hydrateClueShards(
    manifest,
    manifest.shards.filter((s) => s.start < n).map((s) => read(s.file)),
    n,
  );
const revised = withItalianOwners(load(30000), packed);
const arms = { small: load(3000), control: load(10000), wide: italianOwnerIndex(revised, false), revised };
export function choose(cards, idx) {
  const analysis = analyzeEmbeddedBoard(
    cards,
    cards.map((c) => byWord.get(c.word.toLowerCase())),
    idx,
    { language: "it", limit: 6, excludedClues: [] },
  );
  return evaluateBotClue({
    analysis,
    ownRemaining: 9,
    opponentRemaining: 8,
    freshTargetCount: 9,
    policy: settings.cluePolicy,
    multiTolerance: settings.multiTolerance,
  }).selected;
}
const boards = Array.from({ length: 32 }, (_, i) => makeBoard(50501 + i).cards);
const stored = {};
const run = (name, i, first) => {
  const t = performance.now();
  const c = choose(boards[i], arms[name]);
  const dt = performance.now() - t;
  const stamp = [c.clue, c.number, ...c.targets.map((t) => t.layoutId)].join("|");
  if (first) stored[name].order[i] = stamp;
  else assert.equal(stamp, stored[name].order[i]);
  stored[name].ms.push(dt);
};
const names = Object.keys(arms);
for (const n of names) {
  stored[n] = { ms: [], order: [] };
  for (let i = 0; i < 4; i++) choose(boards[i], arms[n]);
}
for (let round = 0; round < 2; round++) {
  for (let j = 0; j < boards.length; j++) {
    const i = round ? boards.length - 1 - j : j;
    for (let k = 0; k < names.length; k++) {
      const n = names[(i + (round ? names.length - 1 - k : k)) % names.length];
      run(n, i, round === 0);
    }
  }
}
const results = {};
for (const n of names) {
  const { ms, order } = stored[n];
  ms.sort((a, b) => a - b);
  results[n] = {
    samples: ms.length,
    median: (ms[31] + ms[32]) / 2,
    p95: ms[60],
    hash: createHash("sha256").update(JSON.stringify(order)).digest("hex"),
  };
}
console.log(results);
writeFileSync(
  new URL("runtime.json", import.meta.url),
  JSON.stringify({ node: process.version, cpu: cpus()[0].model, results }, null, 2) + "\n",
);
