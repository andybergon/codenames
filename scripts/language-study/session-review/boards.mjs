import { readFileSync as file, writeFileSync as save } from "node:fs";
import { env } from "@huggingface/transformers";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { BOARD_ORDER, createGeneratedBoardState } from "../../../src/board-share.js";
import { byWord, index, baseline } from "../../../scripts/association-study/opening-owners.mjs";
import { modelOption } from "../../../src/model-lab.js";
import { OFFICIAL_WORDS } from "../../../src/word-data.js";
import { conceptShardForTerm } from "../../../src/play/concept-shards.js";
import { buildConceptualGuessCandidates } from "../../../src/play/concept-ranking.js";
import { loadPartnerEngine } from "../../../server/partner-engine.js";
import { analyzeEmbeddedBoard } from "../../../src/model.js";
import { evaluateBotClue } from "../../../src/play/bots.js";
import {
  italianOwnerIndex,
  withItalianOwners,
  decodeItalianOwners,
  decodeItalianAssociations,
} from "../../../src/italian-associations.js";
import { hydrateClueShards } from "../../../src/clue-index.js";
import { byWord as itWords } from "../../../scripts/language-study/italian-runtime.mjs";
import { centerEmbeddings, embedTerms } from "../../../src/embeddings.js";
env.allowRemoteModels = false;
env.cacheDir = resolve(".cache/huggingface");
const read = (p) => JSON.parse(file(p));
const partner = await loadPartnerEngine(".");
const root = "public/data/model-lab/it/multilingual-e5-small/";
const manifest = read(root + "manifest.json");
manifest.italianLinks = await decodeItalianAssociations(
  file(root + manifest.associations.file),
  manifest.associations,
);
const hydrate = (n) =>
  hydrateClueShards(
    manifest,
    manifest.shards.filter((x) => x.start < n).map((s) => read(root + s.file)),
    n,
  );
const it10 = hydrate(10000),
  it30 = withItalianOwners(
    hydrate(30000),
    await decodeItalianOwners(file(root + manifest.owners.file), manifest),
  );
const original = { ...it10, italianLinks: undefined };
const lex = (name) => Object.entries(read("public/data/concepts/" + name + ".json").entries ?? {});
function board(n, language) {
  const b = Buffer.alloc(8);
  b.write("CODE");
  b.writeUInt32BE(n, 4);
  const { cards, randomLayoutOrder: order } = createGeneratedBoardState(
    b.toString("base64url"),
    BOARD_ORDER.RANDOM,
    language === "en" ? "official" : "extended",
    language,
  );
  return cards
    .sort((x, y) => order.indexOf(x.layoutId) - order.indexOf(y.layoutId))
    .map(({ word, team, layoutId, done }) => ({ word, team, layoutId, done }));
}
const pick = (c) => ({
  clue: c.clue.toUpperCase(),
  n: c.number,
  targets: c.targets.map((v) => v.word.toUpperCase()),
});
const simple = (c) => c.map(({ word, team }) => [word.toUpperCase(), team]);
function opinion(words, clue, number) {
  const [result] = partner.run({
    action: "interpret",
    words,
    turns: [{ clue, number, remaining: words.map((_, i) => i) }],
  });
  return result
    ? { picks: result.ranking.slice(0, number).map((i) => words[i]), attempts: result.attempts }
    : null;
}
const cases = [];
for (const n of [21005, 21041]) {
  const cards = board(n, "en");
  const old = pick(baseline(cards));
  const after = pick(
    partner.run({ action: "four", cards, excluded: [], missed: [], timing: "late", tolerance: 10 }).selected,
  );
  for (const x of [old, after])
    x.reader = opinion(
      cards.map((c) => c.word),
      x.clue,
      x.n,
    );
  cases.push({ n, language: "en", cards: simple(cards), old, after });
}
for (const n of [50501, 50510, 50512]) {
  const cards = board(n, "it"),
    vec = cards.map((c) => itWords.get(c.word.toLowerCase()));
  const run = (index) =>
    pick(
      evaluateBotClue({
        analysis: analyzeEmbeddedBoard(cards, vec, index, { language: "it", limit: 6, excludedClues: [] }),
        ownRemaining: 9,
        opponentRemaining: 8,
        freshTargetCount: 9,
        policy: "hybrid",
        multiTolerance: 10,
      }).selected,
    );
  cases.push({
    n,
    language: "it",
    cards: simple(cards),
    old: run(original),
    ten: run(it10),
    wide: run(italianOwnerIndex(it30, false)),
    after: run(it30),
  });
}
const controls = read("docs/evaluations/association-study/decision-examples.json").examples;
for (const { clue, number, words: given } of controls) {
  if (clue !== "apple") continue;
  const words = [...new Set([...given, ...board(21003, "en").map((c) => c.word)])]
    .filter((w) => w.toLowerCase() !== clue)
    .slice(0, 25);
  if (words.length !== 25 || !words.every((w) => OFFICIAL_WORDS.includes(w))) continue;
  const after = opinion(words, clue, number);
  const cand = await buildConceptualGuessCandidates({
    cards: words.map((word, layoutId) => ({ word, layoutId, done: false })),
    boardVectors: words.map((w) => byWord.get(w)),
    centeringMean: index.centering.mean,
    clue,
    clueNumber: number,
    embeddingOptions: modelOption("bge-small"),
    loadDefinitions: () => new Map([...lex("board"), ...lex(conceptShardForTerm(clue))]),
  });
  const sorted = (field) =>
    [...cand]
      .sort((a, b) => b[field] - a[field])
      .slice(0, number)
      .map((c) => words[c.layoutId]);
  cases.push({
    n: clue,
    language: "en",
    words,
    old: sorted("rankingScore"),
    raw: sorted("similarity"),
    after,
  });
}
{
  const b = Buffer.alloc(8);
  b.write("CODE");
  b.writeUInt32BE(26101, 4);
  const { cards } = createGeneratedBoardState(b.toString("base64url"), BOARD_ORDER.RANDOM, "extended", "it");
  cards.find((card) => card.team === "friendly").word = "OMBRELLO";
  cards.find((card) => card.team === "enemy").word = "SPIAGGIA";
  const words = cards.map((c) => c.word);
  const opt = modelOption("multilingual-e5-small");
  const boardVectors = centerEmbeddings(await embedTerms(words, opt), it30.centering.mean);
  const [clueVector] = centerEmbeddings(await embedTerms(["pioggia"], opt), it30.centering.mean);
  async function ranked(links) {
    const r = await buildConceptualGuessCandidates({
      cards: words.map((word, layoutId) => ({ word, layoutId, done: false })),
      boardVectors,
      clueVector,
      clue: "pioggia",
      clueNumber: 1,
      italianLinks: links,
    });
    return r
      .sort((a, b) => b.rankingScore - a.rankingScore)
      .slice(0, 3)
      .map((c) => words[c.layoutId]);
  }
  const old = await ranked(),
    after = await ranked(it30.italianLinks);
  assert.equal(after[0], "OMBRELLO");
  cases.push({ n: "pioggia", language: "it", cards: simple(cards), words, old, after });
}
for (const c of cases) {
  const words = c.words ?? c.cards.map(([w]) => w);
  assert.equal(new Set(words).size, 25);
}
assert.equal(cases.length, 7);
save(new URL("cases.json", import.meta.url), JSON.stringify(cases, null, 2) + "\n");
