// Run from the project root using cached, pre-embedded Core cards. No network.
import assert from "node:assert/strict";
import { readFileSync as file, writeFileSync as write } from "node:fs";
import { resolve } from "node:path";
import { env } from "@huggingface/transformers";
import { byWord, index as english } from "../../../scripts/association-study/opening-owners.mjs";
import { modelOption } from "../../../src/model-lab.js";
import { conceptShardForTerm } from "../../../src/play/concept-shards.js";
import { buildConceptualGuessCandidates as rank } from "../../../src/play/concept-ranking.js";
import { loadPartnerEngine } from "../../../server/partner-engine.js";
import { ITALIAN_EXTENDED_WORDS as it } from "../../../src/word-data.js";
import { embedTerms, centerEmbeddings } from "../../../src/embeddings.js";
import { decodeItalianAssociations } from "../../../src/italian-associations.js";
import { BOARD_ORDER, createGeneratedBoardState } from "../../../src/board-share.js";
env.allowRemoteModels = false;
env.cacheDir = resolve(".cache/huggingface");
const dir = "public/data/model-lab/it/multilingual-e5-small/";
const read = (s) => JSON.parse(file(s));
const italian = read(dir + "manifest.json");
const links = await decodeItalianAssociations(file(dir + italian.associations.file), italian.associations);
italian.clues = italian.shards.flatMap((s) => read(dir + s.file).clues);
const packed = await loadPartnerEngine(".");
const runs = {},
  timings = {};
const run = async (name, f, i) => {
  const t = performance.now(),
    choice = await f(),
    ms = performance.now() - t;
  assert.ok(choice);
  if (i >= 0) (runs[name] ??= []).push(ms);
  return choice;
};
const lex = new Map();
const wordsFor = (s) => {
  if (!lex.has(s)) lex.set(s, Object.entries(read("public/data/concepts/" + s + ".json").entries ?? {}));
  return lex.get(s);
};
for (const language of ["it", "en"]) {
  const local = language === "it";
  const idx = local ? italian : english,
    options = modelOption(local ? "multilingual-e5-small" : "bge-small");
  const mean = idx.centering.mean;
  const vectors = local ? new Map(it.map((w, i) => [w, i])) : byWord;
  if (local) {
    const data = [];
    for (let i = 0; i < it.length; i += 40)
      data.push(...centerEmbeddings(await embedTerms(it.slice(i, i + 40), options), mean));
    for (const [w, i] of vectors) vectors.set(w, data[i]);
  }
  const dict = new Set([...vectors.keys()].map((w) => w.toLowerCase()));
  const clues = idx.clues.filter((c) => !dict.has(c.toLowerCase()));
  const rankSort = (arr) => arr.sort((a, b) => b.rankingScore - a.rankingScore).map((c) => c.layoutId);
  let miss = 0,
    changed = 0;
  for (let i = -6; i < 128; ++i) {
    const b = Buffer.alloc(8);
    b.write("CODE");
    b.writeUInt32BE(63000 + i, 4);
    const { cards: raw } = createGeneratedBoardState(
      b.toString("base64url"),
      BOARD_ORDER.RANDOM,
      local ? "extended" : "official",
      language,
    );
    const cards = raw.map(({ word }, layoutId) => ({ word, layoutId, done: false }));
    const words = cards.map((c) => c.word),
      boardVectors = words.map((w) => vectors.get(local ? w.toLowerCase() : w));
    const clue = clues[((i + 6) * 197) % clues.length];
    const clueVector = await run(
      language + "Encode",
      async () => centerEmbeddings(await embedTerms([clue], options), mean)[0],
      i,
    );
    const input = {
      cards,
      boardVectors,
      centeringMean: mean,
      clue,
      clueNumber: 2,
      embeddingOptions: options,
      clueVector,
    };
    const direct = () => rank({ ...input, definitions: new Map() }).then(rankSort);
    const enhanced = () =>
      rank({
        ...input,
        ...(local
          ? { italianLinks: links, definitions: new Map() }
          : {
              loadDefinitions: () => new Map([...wordsFor("board"), ...wordsFor(conceptShardForTerm(clue))]),
            }),
      }).then(rankSort);
    const picks = {};
    for (const [name, fn] of i % 2
      ? [
          ["Enhanced", enhanced],
          ["Direct", direct],
        ]
      : [
          ["Direct", direct],
          ["Enhanced", enhanced],
        ]) {
      picks[name] = await run(language + name, fn, i);
      assert.equal(picks[name].length, 25);
    }
    if (i >= 0 && picks.Enhanced[0] !== picks.Direct[0]) changed++;
    if (!local) {
      const req = {
        action: "interpret",
        words,
        turns: [{ clue, number: 2, remaining: cards.map((c) => c.layoutId) }],
      };
      const [x] = await run("enCombined", () => packed.run(req), i);
      if (!x) miss++;
    }
  }
  assert.equal(miss, 0);
  timings[language] = { changed, miss };
}
for (const k of Object.keys(runs)) {
  const a = runs[k].sort((a, b) => a - b);
  assert.equal(a.length, 128);
  timings[k] = { n: a.length, median: (a[63] + a[64]) / 2, p95: a[121] };
}
const out = { node: process.version, timings };
console.log(JSON.stringify(out, null, 2));
write(new URL("readers.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
