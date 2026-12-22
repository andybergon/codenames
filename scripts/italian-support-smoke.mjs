import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  decodeItalianAssociations, decodeItalianOwners, italianOwnerIndex, readItalianAssociations,
  decodeItalianChecks, ITALIAN_CHECKS,
} from "../src/italian-associations.js";
import { ITALIAN_CANDIDATE_OPTIONS } from "../src/model-lab.js";
import { createItalianBoardCache } from "../src/italian-board.js";
import { ITALIAN_DOTS } from "../src/generated/italian-dots.js";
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
    [10_000, 30_000],
  ],
);

const directory = resolve(ROOT, "public/data/model-lab/it/multilingual-e5-small");
const metadata = manifest.associations;
const bytes = await readFile(resolve(directory, metadata.file));
const owners = await readFile(resolve(directory, manifest.owners.file));
await assert.rejects(decodeItalianOwners(owners.subarray(1), manifest), /Truncated/);
await assert.rejects(decodeItalianOwners(owners, {
  ...manifest, owners: { ...manifest.owners, base: "0".repeat(64) },
}), /Unsupported/);
const corrupt = Buffer.from(owners);
corrupt[1] ^= 128;
await assert.rejects(decodeItalianOwners(corrupt, manifest), /digest/);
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
    assert.ok(["manifest.json", metadata.file, manifest.owners.file, ITALIAN_CHECKS.file, ...manifest.shards.map(s => s.file)].includes(file));
    hits.set(file, (hits.get(file) ?? 0) + 1);
    return new Response(await readFile(resolve(directory, file)));
  };
  const { loadClueIndexManifest, loadShardedClueIndex, hydrateClueShards } =
    await import("../src/clue-index.js?italian-test");
  const guessOnly = await loadClueIndexManifest("/manifest.json");
  assert.equal(hits.size, 2);
  const legacy = await loadShardedClueIndex("/manifest.json", 10_000);
  assert.equal(legacy.italianLinks, guessOnly.italianLinks);
  assert.equal(hits.size, 4);
  assert.equal(hits.has(manifest.owners.file), false);
  assert.equal(hits.has(manifest.shards[2].file), false);
  const indices = await Promise.all(ITALIAN_CANDIDATE_OPTIONS.map(({count}) =>
    loadShardedClueIndex("/manifest.json", count)));
  for (const [i, index] of indices.entries()) {
    const option = ITALIAN_CANDIDATE_OPTIONS[i];
    assert.equal(index.clues.length, option.count);
    assert.equal(index.loadedBytes, option.indexBytes);
    assert.equal(index.italianLinks.score, guessOnly.italianLinks.score);
    if (option.count <= 10_000) assert.equal(italianOwnerIndex(index, false), index);
  }
  assert.ok([...hits.values()].every(n => n === 1));
  assert.equal(hits.size, 7);
  const full = indices.at(-1);
  const nativeDecoder = Object.getOwnPropertyDescriptor(Uint8Array, "fromBase64");
  if (nativeDecoder?.configurable) {
    try {
      delete Uint8Array.fromBase64;
      const scalar = await loadShardedClueIndex("/manifest.json", 30_000);
      assert.deepEqual(scalar.vectors, full.vectors);
    } finally { Object.defineProperty(Uint8Array, "fromBase64", nativeDecoder); }
  }
  assert.equal(full.italianBoard.checks.length, 800);
  const checks = await readFile(resolve(directory, ITALIAN_CHECKS.file));
  await assert.rejects(decodeItalianChecks(checks.subarray(2), manifest), /Truncated/);
  const changed = Buffer.from(checks);
  changed[30] ^= 1;
  await assert.rejects(decodeItalianChecks(changed, manifest), /digest/);
  await assert.rejects(decodeItalianChecks(checks, { associations: {} }), /mismatch/);
  const partial = await loadShardedClueIndex("/manifest.json", 20_000);
  assert.equal(partial.clues.length, 20_000);
  assert.ok(partial.italianBotLinks);
  assert.equal(partial.italianBoard, undefined);
  assert.equal(partial.loadedBytes, full.loadedBytes - ITALIAN_CHECKS.bytes);
  assert.throws(() => hydrateClueShards(guessOnly, [], 30_000), /do not cover/);
  const bots = italianOwnerIndex(full, false);
  const human = italianOwnerIndex(full, true);
  assert.equal(human, full);
  assert.equal(human.vectors, bots.vectors);
  assert.equal(human.italianLinks.score, bots.italianLinks.score);
  const citrus = links.id("agrumi"), orange = links.id("arancia"), garlic = links.id("aglio");
  assert.equal(bots.italianLinks.clueScore(citrus, orange, 0), 1.28 * 0.39);
  assert.equal(human.italianLinks.clueScore(citrus, orange, 0), 1.28 * 0.62);
  assert.equal(bots.italianLinks.clueScore(citrus, garlic, 0), 1.28 * 0.46);
  assert.ok(human.italianLinks.clueScore(citrus, garlic, 0) < 1.28 * 0.46);
  for (const row of [0, 9_999, 10_000, citrus, 29_999]) {
    for (let card = 0; card < 800; card++) {
      const d = (card % 100 - 25) / 100;
      const old = bots.italianLinks.clueScore(row, card, d);
      const revised = human.italianLinks.clueScore(row, card, d);
      const risk = bots.italianLinks.warning(row, card, d, old);
      assert.equal(human.italianLinks.warning(row, card, d, revised), Math.max(risk, revised));
      if (row < 10_000) {
        assert.equal(old, links.clueScore(row, card, d));
        assert.equal(revised, old);
        assert.equal(risk, links.warning(row, card, d, old));
      }
    }
  }
  assert.deepEqual(await rank(visible, human.italianLinks, "agrumi"),
    await rank(visible, bots.italianLinks, "agrumi"));
  assert.equal(human.italianLinks.clueScore(citrus, undefined, 0.51), 0.51);
  assert.equal(human.italianLinks.clueScore(undefined, orange, 0.51), 0.51);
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
  assert.ok(WebAssembly.validate(Buffer.from(ITALIAN_DOTS, "base64")));
  const italianCache = createItalianBoardCache();
  const someVectors = board.map(card => {
    const start = links.id(card.word) * full.dimensions;
    return Float32Array.from(full.vectors.subarray(start, start + full.dimensions),
      v => v / full.quantization.scale);
  });
  function compare(cards, vectors, index, options = blue) {
    const reference = analyzeEmbeddedBoard(cards, vectors, index, options);
    const result = analyzeEmbeddedBoard(cards, vectors, index, { ...options, italianCache });
    assert.deepEqual(result, reference);
    return result;
  }
  const open = compare(board, someVectors, human);
  const opposite = boardForSide(board, SIDE.RED);
  opposite[3].done = true;
  opposite[8].done = true;
  compare(opposite, someVectors, bots, {
    ...red, excludedClues: ["  " + open.suggestions[0].clue.toUpperCase() + "! ", "unknown"],
  });
  compare([...opposite].reverse(), [...someVectors].reverse(), human);
  assert.deepEqual(compare(board, someVectors.map(v => v.slice()), human), open);
  compare(board, someVectors, bots, { ...red, similarityCalibration: { scale: .9, offset: .1 } });
  compare(board, zeroes, bots);
  compare(board, someVectors, human);
  const custom = structuredClone(board);
  custom[0].word = "PAROLAPERILTEST";
  compare(custom, someVectors, bots);
  custom[0].word = custom[1].word;
  compare(custom, someVectors, human);
  const fastPair = analyzeEmbeddedBoardPair(board, someVectors, human, {
    blue: { ...blue, italianCache }, red: { ...red, italianCache },
  });
  assert.deepEqual(fastPair, analyzeEmbeddedBoardPair(board, someVectors, human, { blue, red }));
  // Force a real last-card rescue, then restore a previously blocked clue.
  const finish = [board[0], board.at(-1)].map((c, i) => ({...c, team: i ? "assassin" : "friendly"}));
  const legalWeak = full.clues.find((term, i) =>
    !isForbiddenClue(term, finish.map(c => c.word), blue) &&
    human.italianLinks.clueScore(i, links.id(finish[0].word), 0) < .04);
  const rescue = compare(finish, zeroes.slice(0, 2), human,
    { ...blue, excludedClues: full.clues.filter(c => c !== legalWeak) });
  assert.equal(rescue.botFallback?.clue, legalWeak);
  assert.ok(legalWeak);
  const normal = globalThis.WebAssembly;
  try {
    globalThis.WebAssembly = { Instance: class { constructor() { throw Error("Blocked"); } } };
    compare(board, someVectors, bots);
    globalThis.WebAssembly = undefined;
    compare(board, zeroes, bots); // Fresh board, scalar fallback.
  } finally { globalThis.WebAssembly = normal; }
  const serve = globalThis.fetch;
  globalThis.fetch = url => url.includes(ITALIAN_CHECKS.file)
    ? new Response(changed) : serve(url);
  const fallbackLoader = await import("../src/clue-index.js?failed-checks");
  const fallbackIndex = await fallbackLoader.loadShardedClueIndex("/manifest.json", 30_000);
  assert.equal(fallbackIndex.italianBoard, undefined);
  assert.deepEqual(analyzeEmbeddedBoard(board, someVectors, fallbackIndex, { ...blue, italianCache }), open);
  for (const reason of ["timeout", "503"]) {
    let attempts = 0;
    globalThis.fetch = url => {
      if (!url.includes(ITALIAN_CHECKS.file)) return serve(url);
      attempts++;
      return reason === "503" ? new Response("", { status: 503 }) : new Promise(() => {});
    };
    const loader = await import("../src/clue-index.js?checks-" + reason);
    const loaded = await loader.loadShardedClueIndex("/manifest.json", 30_000, {
      onRetry() { assert.fail("Optional lookup cannot delay game startup with retries"); },
    });
    assert.equal(attempts, 1);
    assert.equal(loaded.italianBoard, undefined);
  }
  assert.throws(() => hydrateClueShards(guessOnly, [{clues:["wrong"], frequencies:[1]}], 1),
    /do not match/);
} finally {
  globalThis.fetch = savedFetch;
  if (savedLocation === undefined) delete globalThis.location;
  else globalThis.location = savedLocation;
}

console.log("Italian support implementation smoke checks passed");
