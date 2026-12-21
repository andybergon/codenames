// Amortize the actual production dot products across every strategy and game.
import assert from "node:assert/strict";
import { byWord, words } from "../italian-runtime.mjs";
import { model, terms, folder, indexFor, floats, save, sha } from "./frozen.mjs";

const idx = indexFor(30000);
const entries = words.map((word, entryIndex) => ({ word, entryIndex, vector: byWord.get(word) }));
const all = Array.from(terms.keys());
const warning = new Float32Array(entries.length * all.length);
const support = model.buildCandidateSimilarities(entries, all, idx, "it", undefined, undefined, warning);
const e5 = floats("e5");
const guess = new Float32Array(e5.length);
const forms = terms.map(model.italianOrthographicForm);
const blocked = [];
const shape = [];
for (const j of words.keys()) {
  const veto = model.buildClueLegalityFilter([words[j]], "it");
  const illegal = [], falseFriend = [];
  for (const i of all) {
    const k = i * 800 + j;
    guess[k] = idx.italianLinks.score(i, j, e5[k]);
    if (veto(terms[i])) illegal.push(i);
    if (model.sharesItalianOrthographicShape(forms[i], forms[j])) falseFriend.push(i);
  }
  assert.ok(illegal.includes(j));
  blocked.push(illegal);
  shape.push(falseFriend);
  if (j % 100 === 0) console.log(j, "of", words.length);
}
for (const [k,v] of Object.entries({ support, warning, guess })) {
  assert.ok(v.every(Number.isFinite));
  save(folder + k + ".f32mat", v);
  console.log(k, sha(v));
}
save(folder + "filters.json", JSON.stringify({ blocked, shape }));
