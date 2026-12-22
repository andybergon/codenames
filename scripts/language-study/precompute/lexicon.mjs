// Compile only public word/spelling rules. No embeddings or saved games are required.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { buildClueLegalityFilter, isOrthographicFalseFriend, normalizeTerm } from "../../../src/model.js";
import { ITALIAN_EXTENDED_WORDS as cards } from "../../../src/word-data.js";
import { ITALIAN_CHECKS } from "../../../src/italian-associations.js";
import { digest, round } from "./stats.mjs";

const source = "public/data/model-lab/it/multilingual-e5-small/";
const { associations } = JSON.parse(readFileSync(source + "manifest.json"));
const bytes = readFileSync(source + associations.file);
assert.equal(digest(bytes), associations.sha256);
const { terms } = JSON.parse(bytes);
assert.equal(terms.length, 30000);
assert.deepEqual(terms.slice(0, cards.length), cards);
assert.deepEqual(terms.map(normalizeTerm), terms);
const t = performance.now();
const output = [];
let vetoes = 0, penalties = 0;
for (const word of cards) {
  const veto = buildClueLegalityFilter([word], "it");
  const blocked = [], spelling = [];
  for (let i = 0; i < terms.length; i++) {
    if (veto(terms[i])) blocked.push(i);
    if (isOrthographicFalseFriend(terms[i], [word], { language: "it" })) spelling.push(i);
  }
  assert.ok(blocked.includes(terms.indexOf(word)));
  vetoes += blocked.length;
  penalties += spelling.length;
  output.push(blocked.length, ...blocked, spelling.length, ...spelling);
}
const data = Buffer.alloc(2 * output.length);
output.forEach((v, i) => data.writeUInt16LE(v, 2 * i));
console.log(JSON.stringify({ base: associations.sha256, sha256: digest(data), bytes: data.length,
  gzipBytes: gzipSync(data).length, vetoes, penalties, buildMs: round(performance.now()-t) }, null, 2));
assert.equal(associations.sha256, ITALIAN_CHECKS.base);
assert.equal(digest(data), ITALIAN_CHECKS.sha256);
const path = source + ITALIAN_CHECKS.file;
if (process.argv.includes("--write")) writeFileSync(path, data);
else assert.ok(data.equals(readFileSync(path)), "Rebuild the Italian spelling file");
