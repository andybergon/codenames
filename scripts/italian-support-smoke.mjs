import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodeItalianAssociations, readItalianAssociations } from "../src/italian-associations.js";
import { ITALIAN_CANDIDATE_OPTIONS } from "../src/model-lab.js";
import { buildConceptualGuessCandidates } from "../src/play/concept-ranking.js";
import { chooseBotClue } from "../src/play/bots.js";
import { boardForSide, SIDE } from "../src/gameplay.js";
import {
  BOARD_ORDER,
  createGeneratedBoardState,
  decodeBoardParam,
  encodeBoardParam,
} from "../src/board-share.js";
import {
  adjustSemanticSimilarity,
  analyzeEmbeddedBoard,
  analyzeEmbeddedBoardPair,
  isForbiddenClue,
  isOrthographicFalseFriend,
  normalizeTerm,
} from "../src/model.js";
import {
  ITALIAN_EXTENDED_WORDS,
  ITALIAN_WORD_REPORT,
  LANGUAGE,
  ROLE_SEQUENCE,
  WORD_SET,
} from "../src/word-data.js";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const report = JSON.parse(
  await readFile(
    resolve(ROOT, "scripts/generated/italian-embedding-feasibility.json"),
    "utf8",
  ),
);

assert.match(report.methodology.fixture, /no official Codenames vocabulary/i);
assert.equal(report.results.length, 3);
assert.deepEqual(
  report.results.map(({ id }) => id),
  [
    "bge-small-en",
    "multilingual-e5-small",
    "paraphrase-multilingual-minilm-l12",
  ],
);
assert.ok(
  report.results.every(
    ({ raw, centered }) =>
      raw.semantic.turns === 16 &&
      centered.semantic.turns === 16 &&
      raw.morphology.pairs === 15 &&
      centered.morphology.pairs === 15,
  ),
);
assert.equal(ITALIAN_EXTENDED_WORDS.length, 800);
assert.equal(new Set(ITALIAN_EXTENDED_WORDS).size, 800);
assert.equal(ITALIAN_WORD_REPORT.id, "it:extended-v1");
assert.equal(ITALIAN_WORD_REPORT.license, "CC0 1.0");
assert.match(ITALIAN_WORD_REPORT.method, /not copied from.*official/i);
assert.equal(normalizeTerm("CITTÀ"), "città");
assert.equal(normalizeTerm("CAFFÈ"), "caffè");
assert.equal(normalizeTerm("L’ACQUA"), "l acqua");
assert.equal(
  isForbiddenClue("cani", ["cane"], { language: LANGUAGE.ITALIAN }),
  true,
);
assert.equal(
  isForbiddenClue("citta", ["città"], { language: LANGUAGE.ITALIAN }),
  true,
);
assert.equal(
  isForbiddenClue("attrice", ["attore"], { language: LANGUAGE.ITALIAN }),
  true,
);
assert.equal(
  isForbiddenClue("abbraccia", ["braccio"], {
    language: LANGUAGE.ITALIAN,
  }),
  true,
);
assert.equal(
  isForbiddenClue("scritto", ["scrivere"], { language: LANGUAGE.ITALIAN }),
  true,
);
assert.equal(
  isForbiddenClue("monologo", ["mongolfiera"], {
    language: LANGUAGE.ITALIAN,
  }),
  false,
);
for (const [clue, word] of [
  ["monologo", "mongolfiera"],
  ["partono", "pantera"],
  ["partono", "burattino"],
]) {
  assert.equal(
    isOrthographicFalseFriend(clue, [word], {
      language: LANGUAGE.ITALIAN,
    }),
    true,
  );
}
for (const [clue, word] of [
  ["viaggio", "valigia"],
  ["spazio", "razzo"],
  ["giustizia", "giudice"],
]) {
  assert.equal(
    isOrthographicFalseFriend(clue, [word], {
      language: LANGUAGE.ITALIAN,
    }),
    false,
  );
}
assert.equal(
  isOrthographicFalseFriend("partono", ["pantera"], {
    language: LANGUAGE.ENGLISH,
  }),
  false,
);
assert.equal(
  adjustSemanticSimilarity("monologo", "mongolfiera", 0.4211, {
    language: LANGUAGE.ITALIAN,
  }).toFixed(4),
  "0.1911",
);
assert.equal(
  adjustSemanticSimilarity("partono", "pantera", 0.3568, {
    language: LANGUAGE.ITALIAN,
  }).toFixed(4),
  "0.1268",
);
assert.equal(
  adjustSemanticSimilarity("partono", "burattino", 0.3161, {
    language: LANGUAGE.ITALIAN,
  }).toFixed(4),
  "0.0861",
);
assert.equal(
  adjustSemanticSimilarity("monologo", "mongolfiera", 0.4211, {
    language: LANGUAGE.ENGLISH,
  }),
  0.4211,
);

const falseFriendBoard = [
  { word: "MONGOLFIERA", team: "friendly", layoutId: 0 },
  { word: "PANTERA", team: "friendly", layoutId: 1 },
  { word: "BURATTINO", team: "friendly", layoutId: 2 },
  { word: "SERVER", team: "assassin", layoutId: 3 },
];
const falseFriendVectors = [
  Float32Array.from([0.35, 0.4, 0]),
  Float32Array.from([0.35, 0.4, 0]),
  Float32Array.from([0.35, 0.4, 0]),
  Float32Array.from([0, 0, 1]),
];
const falseFriendClueIndex = {
  clues: ["monologo", "partono", "viaggio"],
  dimensions: 3,
  frequencies: [5, 5, 5],
  quantization: { scale: 127 },
  vectors: Int8Array.from([
    127, 0, 0,
    127, 0, 0,
    0, 127, 0,
  ]),
};
const falseFriendAnalysis = analyzeEmbeddedBoard(
  falseFriendBoard,
  falseFriendVectors,
  falseFriendClueIndex,
  { language: LANGUAGE.ITALIAN },
);
assert.equal(falseFriendAnalysis.summary.candidateTotal, 3);
assert.ok(falseFriendAnalysis.suggestions.length > 0);
assert.ok(
  falseFriendAnalysis.suggestions.every(
    ({ clue, targets }) =>
      targets.every(
        ({ word }) =>
          !isOrthographicFalseFriend(clue, [word], {
            language: LANGUAGE.ITALIAN,
          }),
      ),
  ),
);

for (const { term, current } of report.normalizationCases) {
  assert.equal(
    normalizeTerm(term),
    current,
    `Refresh the Italian feasibility report after changing normalization for ${term}`,
  );
}

const cards = Array.from({ length: 25 }, (_, layoutId) => ({
  word: layoutId === 0 ? "CITTÀ" : `PAROLA ${layoutId}`,
  team: ROLE_SEQUENCE[layoutId],
  done: false,
  layoutId,
}));
const randomLayoutOrder = cards.map(({ layoutId }) => layoutId).reverse();
const encoded = encodeBoardParam({
  cards,
  randomLayoutOrder,
  order: BOARD_ORDER.RANDOM,
  source: { type: "explicit", version: "3" },
  wordSet: WORD_SET.OFFICIAL,
});
const decoded = decodeBoardParam(encoded);

assert.equal(decoded.cards[0].word, "CITTÀ");
assert.deepEqual(decoded.randomLayoutOrder, randomLayoutOrder);
assert.equal(decoded.order, BOARD_ORDER.RANDOM);

const italianBoard = createGeneratedBoardState(
  "AQIDBAUGBwg",
  BOARD_ORDER.RANDOM,
  WORD_SET.EXTENDED,
  LANGUAGE.ITALIAN,
);
const italianSeedCode = encodeBoardParam(italianBoard);
assert.equal(italianSeedCode, "4sAQIDBAUGBwgi1xr");
assert.deepEqual(decodeBoardParam(italianSeedCode), italianBoard);
assert.ok(
  italianBoard.cards.every(({ word }) => ITALIAN_EXTENDED_WORDS.includes(word)),
);
assert.equal(italianBoard.language, LANGUAGE.ITALIAN);

const italianExplicit = structuredClone(italianBoard);
italianExplicit.cards[0].word = "CITTÀ";
italianExplicit.source = { type: "explicit", version: "4" };
const italianExplicitCode = encodeBoardParam(italianExplicit);
assert.ok(italianExplicitCode.startsWith("4ei1x"));
assert.equal(
  decodeBoardParam(italianExplicitCode).cards[0].word,
  "CITTÀ",
);
assert.throws(
  () => decodeBoardParam("4sAQIDBAUGBwgi2xr"),
  /Unsupported board code/,
);
assert.throws(
  () =>
    createGeneratedBoardState(
      "AQIDBAUGBwg",
      BOARD_ORDER.RANDOM,
      WORD_SET.OFFICIAL,
      LANGUAGE.ITALIAN,
    ),
  /Official words are not available/,
);

const manifest = JSON.parse(
  await readFile(
    resolve(
      ROOT,
      "public/data/model-lab/it/multilingual-e5-small/manifest.json",
    ),
    "utf8",
  ),
);
assert.equal(manifest.language, LANGUAGE.ITALIAN);
assert.equal(manifest.wordSet, "it:extended-v1");
assert.equal(manifest.modelRevision.length, 40);
assert.equal(manifest.taskPrefix, "query: ");
assert.equal(manifest.centering.count, 30_000);
assert.deepEqual(
  manifest.shards.map(({ start, end }) => [start, end]),
  [
    [0, 3_000],
    [3_000, 10_000],
  ],
);

const directory = resolve(ROOT, "public/data/model-lab/it/multilingual-e5-small");
const metadata = manifest.associations;
const bytes = await readFile(resolve(directory, metadata.file));
const links = await decodeItalianAssociations(bytes, metadata);
assert.equal(links.size, 30_000);
assert.equal(links.id("  CAFFE\u0300 "), links.id("caffè"));
assert.ok(links.id("caffè") < 800);
assert.equal(links.id("zzzzprova"), undefined);
assert.equal(links.score(undefined, links.id("miele"), 0.398), 0.398);
assert.equal(links.score(links.id("gioielli"), undefined, 0.398), 0.398);
assert.equal(links.score(links.id("gioielli"), links.id("agrumi"), 0.398), 0.398);
assert.ok(links.id("agrumi") > 10_000);
assert.ok(links.score(links.id("agrumi"), links.id("limone"), 0) > 0.2);
await assert.rejects(decodeItalianAssociations(bytes.subarray(1), metadata), /Truncated/);
await assert.rejects(decodeItalianAssociations(bytes, { ...metadata, sha256: "0".repeat(64) }), /digest/);
const raw = JSON.parse(bytes);
const ownerPolicy = JSON.parse(await readFile(resolve(ROOT,
  "docs/evaluations/language-study/meaning-selection.json")));
assert.equal(metadata.sha256, ownerPolicy.sha256);
const { data: packedOwner, ...weights } = raw.owner;
assert.deepEqual(weights, ownerPolicy.owner);
assert.equal(links.extraVet, weights.extraVet);
// The old Owner preferred a spelling coincidence (chiude → chiodo + scudo).
// Preserve the risk that a teammate could still choose the similar-looking word.
const chiude = links.id("chiude"), chiodo = links.id("chiodo");
const support = links.clueScore(chiude, chiodo, .691);
assert.ok(support < .45);
assert.ok(links.warning(chiude, chiodo, .691, support) >= .691);
assert.ok(links.clueScore(links.id("dentista"), links.id("bocca"), .178) > .55);
const rain = links.id("pioggia"), umbrella = links.id("ombrello"), beach = links.id("spiaggia");
assert.ok(links.score(rain, umbrella, .01) > links.score(rain, beach, .35));
assert.ok(links.score(links.id("ape"), links.id("miele"), 0) >
          links.score(links.id("ape"), links.id("gorilla"), 0));
const owner = Buffer.from(packedOwner, "base64");
const codes = Array.from({ length: weights.width }, (_, i) =>
  owner.readUInt16LE(2 * (rain * weights.width + i)));
const entry = codes.find(code => (code & 1023) === umbrella);
assert.ok(entry);
assert.equal(links.clueScore(rain, umbrella, .01), weights.scale * ((entry >>> 10) / 100));
assert.equal(links.warning(rain, umbrella, .01, 0), weights.warnAssociation * links.score(rain, umbrella, .01));
assert.equal(links.warning(rain, beach, .8, 0), weights.warnDirect * .8);
assert.equal(links.warning(rain, beach, .01, 1), 1);
assert.equal(links.clueScore(links.id("agrumi"), links.id("limone"), .24), .24);
assert.equal(links.warning(rain, undefined, .24, .45), .24);
assert.throws(() => readItalianAssociations({ ...raw, owner: null }), /metadata/);
assert.throws(() => readItalianAssociations({ ...raw, owner: { ...raw.owner, extraVet: -1 } }), /hazard/);
assert.throws(() => readItalianAssociations({ ...raw, owner: { ...raw.owner, data: "" } }), /table/);
assert.throws(() => readItalianAssociations({ ...raw, width: 0 }), /metadata/);
assert.throws(() => readItalianAssociations({ ...raw, blend: -1 }), /metadata/);
assert.throws(() => readItalianAssociations({ ...raw, data: "" }), /table/);
const damaged = Buffer.from(raw.data, "base64");
damaged.writeUInt16LE(1023);
assert.throws(() => readItalianAssociations({ ...raw, data: damaged.toString("base64") }), /column/);

// The guesser must ignore the key, even when a client accidentally supplies it.
const visible = ["anello", "giocattolo", "gatto"].map((word, layoutId) => ({
  layoutId, word, done: layoutId === 2,
}));
const vectors = [0.2, 0.25, 0.1].map(score => Float32Array.of(score));
const rank = (cards, italianLinks, clue = "gioielli") =>
  buildConceptualGuessCandidates({
    cards, clue, clueVector: Float32Array.of(1), clueNumber: 1, boardVectors: vectors, italianLinks,
  });
const direct = await rank(visible);
const assisted = await rank(visible, links);
assert.ok(direct[0].rankingScore < direct[1].rankingScore);
assert.ok(assisted[0].rankingScore > assisted[1].rankingScore);
assert.deepEqual(assisted, await rank(visible.map((card, i) => ({
  ...card, team: ["assassin", "friendly", "enemy"][i], intended: i !== 0,
})), links));
assert.deepEqual(await rank(visible, links, "zzzzprova"), direct);

// Verify the real loader, including a guess-only request and simultaneous
// Train loads. This fetch serves only the checked public index.
const savedFetch = globalThis.fetch;
const savedLocation = globalThis.location;
const hits = new Map();
try {
  globalThis.location = { origin: "https://treats.invalid" };
  globalThis.fetch = async (url) => {
    const file = new URL(url, location.origin).pathname.slice(1);
    assert.ok(["manifest.json", metadata.file, ...manifest.shards.map(s => s.file)].includes(file));
    hits.set(file, (hits.get(file) ?? 0) + 1);
    return new Response(await readFile(resolve(directory, file)));
  };
  const { loadClueIndexManifest, loadShardedClueIndex, hydrateClueShards } =
    await import("../src/clue-index.js?italian-test");
  const guessOnly = await loadClueIndexManifest("/manifest.json");
  assert.equal(hits.size, 2);
  const indices = await Promise.all(ITALIAN_CANDIDATE_OPTIONS.map(({count}) =>
    loadShardedClueIndex("/manifest.json", count)));
  for (const [i, index] of indices.entries()) {
    const option = ITALIAN_CANDIDATE_OPTIONS[i];
    assert.equal(index.clues.length, option.count);
    assert.equal(index.loadedBytes, option.indexBytes);
    assert.equal(index.italianLinks, guessOnly.italianLinks);
  }
  assert.ok([...hits.values()].every(n => n === 1));
  // The key changes across sides. Shared support and risk arrays must give
  // exactly the same decisions as two independent searches.
  const [small] = indices;
  // Late in the game a weak target can miss the normal scoring threshold
  // for every clue. Only a bot may use the backup, and it must still be legal.
  const last = [
    { layoutId: 0, word: "LUNA", team: "friendly" },
    { layoutId: 1, word: "GIORNO", team: "assassin" },
  ];
  const sparse = {
    clues: ["luna", "pioggia", "musica", "dolce"],
    frequencies: [1, 1, 1, 1],
    quantization: { scale: 100 }, dimensions: 1, vectors: new Int8Array(4),
    italianLinks: {
      id: () => 0, clueScore: () => 0.02, score: () => 0.02, warning: () => 0.5,
    },
  };
  const endgame = (excludedClues, language = LANGUAGE.ITALIAN) =>
    analyzeEmbeddedBoard(last, last.map(() => Float32Array.of(0)), sparse,
      { language, excludedClues });
  const weak = endgame(["pioggia"]);
  assert.deepEqual(weak.suggestions, []);
  const select = analysis => chooseBotClue({
    analysis, ownRemaining: 1, opponentRemaining: 1, random: () => 0,
  });
  const single = select(weak);
  assert.equal(single, weak.botFallback);
  assert.equal(single.number, 1);
  assert.equal(single.targets[0].word, "LUNA");
  assert.ok(["musica", "dolce"].includes(single.clue));
  assert.equal(select(endgame(sparse.clues)), null);
  assert.equal(endgame([], LANGUAGE.ENGLISH).botFallback, undefined);
  const board = italianBoard.cards;
  const zeroes = board.map(() => new Float32Array(small.dimensions));
  const blue = { language: LANGUAGE.ITALIAN, limit: 3 };
  const red = { ...blue, excludedClues: ["pioggia", "musica"] };
  const pair = analyzeEmbeddedBoardPair(board, zeroes, small, { blue, red });
  assert.ok(pair.blue.suggestions.length && pair.red.suggestions.length);
  assert.deepEqual(pair.blue, analyzeEmbeddedBoard(board, zeroes, small, blue));
  assert.deepEqual(pair.red, analyzeEmbeddedBoard(boardForSide(board, SIDE.RED), zeroes, small, red));
  assert.throws(() => hydrateClueShards(guessOnly, [{clues:["wrong"], frequencies:[1]}], 1),
    /do not match/);
} finally {
  globalThis.fetch = savedFetch;
  if (savedLocation === undefined) delete globalThis.location;
  else globalThis.location = savedLocation;
}

console.log("Italian support implementation smoke checks passed");
