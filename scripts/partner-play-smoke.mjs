import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BOARD_ORDER, createGeneratedBoardState } from "../src/board-share.js";
import { boardForSide } from "../src/gameplay.js";
import { buildClueLegalityFilter } from "../src/model.js";
import { WORD_SET } from "../src/word-data.js";
import { scoreMissedTargetPreference } from "../src/play/bots.js";
import {
  createPlayGame,
  giveClue,
  guessCard,
  passTurn,
  restorePlayGame,
  undoPlayGame,
} from "../src/play/game-state.js";
import { encodePlayGame, decodePlayGame } from "../src/play/game-share.js";
import {
  needsFour,
  partnerGuess,
  remainingAtClue,
  supportsPartner,
} from "../src/play/human-partner.js";
import { SERVER_MODEL_ID, CLOUD_MODELS, partnerModel } from "../src/play/inference-models.js";
import { createTurnGuesser, serverGuesses } from "../src/play/server-inference.js";
import { chooseFour, loadPartnerEngine, validPartnerRequest } from "../server/partner-engine.js";
import { cloudPartnerHandler, PARTNER_ROOT } from "../server/partner-inference.js";
import { stagePartnerPack } from "./stage-partner-pack.mjs";
import { loadSearch } from "./association-study/listener-search.mjs";
import { createDecisionReader } from "./association-study/decision-reader.mjs";

function board(n, wordSet = WORD_SET.OFFICIAL) {
  const b = Buffer.alloc(8);
  b.write("CODE");
  b.writeUInt32BE(n, 4);
  const seed = b.toString("base64url");
  const { cards } = createGeneratedBoardState(seed, BOARD_ORDER.RANDOM, wordSet, "en");
  return { seed, wordSet, cards };
}
const { cards } = board(0);
const words = cards.map((c) => c.word);
const available = remainingAtClue(cards);
const friendly = cards.filter((c) => c.team === "friendly").slice(0, 2);
const owner = { action: "four", cards, excluded: [], missed: [], timing: "late", tolerance: 10 };
const turn = { clue: "ocean", number: 2, remaining: available };
const guess = { action: "interpret", words, turns: [turn] };
assert.ok(validPartnerRequest(owner));
assert.ok(validPartnerRequest(guess));
assert.ok(supportsPartner("en", "official", cards));
assert.ok(!supportsPartner("en", "extended"));
assert.ok(!supportsPartner("it", "official"));
assert.ok(!supportsPartner("en", "official", board(0, WORD_SET.EXTENDED).cards));
for (const bad of [
  { ...owner, missed: [cards.find((c) => c.team === "neutral").layoutId] },
  { ...owner, tolerance: 21 },
  { ...owner, timing: "unknown" },
  { ...owner, excluded: Array(65).fill("a") },
  { ...owner, cards: board(0, WORD_SET.EXTENDED).cards },
  { ...guess, words: words.map(() => words[0]) },
  { ...guess, turns: [] },
  { ...guess, turns: Array(33).fill(turn) },
  { ...guess, cards },
  { ...guess, turns: [{ ...turn, number: 10 }] },
  ...[
    { remaining: [0, 0] },
    { remaining: [0, 25] },
    { remaining: [0] },
    { number: 0 },
    { clue: " " },
    { team: "friendly" },
    { intendedLayoutIds: [0] },
    { analysis: {} },
    { guesses: [] },
  ].map((extra) => ({ ...guess, turns: [{ ...turn, ...extra }] })),
])
  assert.equal(validPartnerRequest(bad), false);

for (const provider of [SERVER_MODEL_ID, ...Object.values(CLOUD_MODELS)]) {
  for (const role of ["spymaster", "operative"])
    for (const side of ["blue", "red"]) {
      const modelId = partnerModel(provider);
      const game = createPlayGame({ ...board(0), humanSeat: { side, role }, botSettings: { modelId } });
      assert.equal(needsFour(game), side === "blue" && role === "operative");
      assert.equal(needsFour({ ...game, activeSide: "red" }), side === "red" && role === "operative");
      const code = encodePlayGame(game);
      const restored = decodePlayGame(code);
      assert.deepEqual(restored.botSettings, game.botSettings);
      assert.equal(restored.history[0].botSettings.modelId, modelId);
      const payload = JSON.parse(Buffer.from(code, "base64url"));
      assert.equal(payload[2], 6);
      const invalid = () => decodePlayGame(Buffer.from(JSON.stringify(payload)).toString("base64url"));
      payload[2] = 5;
      assert.throws(invalid);
      payload[2] = 6;
      payload[7][0] = provider;
      assert.throws(invalid);
      payload[7][0] = "four-swow-v2";
      assert.throws(invalid);
    }
}
assert.equal(partnerModel("unknown"), null);
const game = createPlayGame({
  ...board(0),
  humanSeat: { side: "blue", role: "spymaster" },
  botSettings: { modelId: partnerModel(SERVER_MODEL_ID) },
});
const opened = giveClue(game, {
  actor: "human",
  clue: turn.clue,
  number: 2,
  intendedLayoutIds: friendly.map((c) => c.layoutId),
});
const made = guessCard(opened, { actor: "bot", layoutId: friendly[0].layoutId });
const resumed = restorePlayGame(decodePlayGame(encodePlayGame(made)));
assert.deepEqual(
  remainingAtClue(
    resumed.cards,
    resumed.currentTurn.guesses.map((g) => g.layoutId),
  ),
  available,
);
assert.equal(undoPlayGame(resumed).botSettings.modelId, game.botSettings.modelId);
assert.equal(passTurn(resumed, { actor: "bot" }).activeSide, "red");
const ended = guessCard(opened, {
  actor: "bot",
  layoutId: cards.find((c) => c.team === "assassin").layoutId,
});
assert.equal(decodePlayGame(encodePlayGame(ended)).phase, "complete");
// Preserve the historical-review contract for unsupported completed exports.
// The same mismatch is never playable, even with working server credentials.
for (const version of [4, 5, 6, 99]) {
  const completed = JSON.parse(Buffer.from(encodePlayGame(ended), "base64url"));
  completed[2] = version;
  if (version === 6) completed[7][0] = SERVER_MODEL_ID;
  const historical = decodePlayGame(Buffer.from(JSON.stringify(completed)).toString("base64url"));
  assert.equal(historical.reviewCompatibility, "history-only");
  assert.deepEqual(historical.shareMetadata.rawSettings, completed[7]);
}

const single = { number: 1, utility: 1, targets: [friendly[0]] };
const pair = { number: 2, utility: 0.94, targets: friendly };
assert.equal(chooseFour([single, pair], owner).selected, pair);
assert.equal(chooseFour([single, pair], { ...owner, tolerance: 0 }).selected, single);
assert.throws(() => chooseFour([], owner));

const headers = {
  "content-type": "application/json",
  "sec-fetch-site": "same-origin",
  "x-treats-model": partnerModel(CLOUD_MODELS.google),
};
const env = { TREATS_HUMAN_PLAY: "1", TREATS_CLOUD_INFERENCE: "google", GEMINI_API_KEY: "test" };
const account = "a".repeat(64);
async function send(handler, request = {}) {
  const res = {
    code: 200,
    writeHead(status) {
      this.code = status;
      return this;
    },
    setHeader() {},
    end() {},
  };
  await handler({ method: "POST", body: guess, headers, ...request }, res, account);
  return res.code;
}
assert.equal(await send(cloudPartnerHandler({})), 404);
assert.equal(await send(cloudPartnerHandler({ ...env, TREATS_HUMAN_PLAY: "" })), 404);
const blocked = cloudPartnerHandler(env, { admission: () => ({ acquire: async () => null }) });
assert.equal(await send(blocked), 429);
assert.equal(
  await send(blocked, { headers: { ...headers, "x-treats-model": CLOUD_MODELS.google } }),
  409,
);
assert.equal(await send(blocked, { headers: { ...headers, "sec-fetch-site": "cross-site" } }), 403);
assert.equal(await send(blocked, { body: { ...guess, targets: [] } }), 400);
let loaded = 0,
  released = 0;
const handler = cloudPartnerHandler(env, {
  admission: () => ({
    acquire: async (...args) => {
      assert.deepEqual(args, ["play_inference", 1, account]);
      return { release: async () => released++ };
    },
  }),
  load: async () => {
    if (!loaded++) throw Error("Unavailable");
    return { run: () => [null] };
  },
});
assert.equal(await send(handler), 503);
assert.equal(await send(handler), 200);
assert.equal(await send(handler), 200);
assert.deepEqual([loaded, released], [2, 3]);

const originalFetch = globalThis.fetch;
const plan = {
  ranking: [1, 0],
  confidence: [0.9, 0.55],
  attempts: 1,
  thresholds: { first: 0.2, later: 0.7 },
  scores: words.map((_, i) => (i < 2 ? 1 : 0)),
};
const calls = [];
try {
  globalThis.fetch = async (url, options) => {
    assert.equal(options.referrerPolicy, "no-referrer");
    assert.equal(options.credentials, "omit");
    const body = JSON.parse(options.body);
    calls.push(body);
    if (url === "/api/play-partner") {
      assert.ok(validPartnerRequest(body));
      return Response.json(
        body.turns.map((t) => (t.clue === "unknown" ? null : t.clue === "malformed" ? {} : plan)),
      );
    }
    assert.equal(url, "/api/play-inference");
    return Response.json(body.clues.map(() => words.map(() => 0.4)));
  };
  const lookup = createTurnGuesser();
  const human = {
    ...turn,
    actor: "human",
    intendedLayoutIds: [0],
    team: "blue",
    analysis: { key: true },
  };
  const first = await lookup(cards, human, false, true);
  assert.deepEqual(calls, [guess]);
  assert.equal(partnerGuess(first, 0).layoutId, cards[1].layoutId);
  const next = await lookup(
    cards.map((c, i) => ({ ...c, done: i === 1 })),
    human,
    false,
    true,
  );
  assert.equal(partnerGuess(next, 1).layoutId, null);
  assert.equal(calls.length, 1);
  await lookup(cards, { ...human, remaining: available.slice(0, -1) }, false, true);
  assert.equal(calls.length, 2);
  const mixed = await serverGuesses(
    cards,
    [human, { ...human, clue: "unknown" }, { actor: "bot", clue: "test" }],
    true,
    true,
  );
  assert.equal(mixed[1][0].fallback, true);
  assert.equal(partnerGuess(mixed[1], 0), null);
  assert.equal(partnerGuess(mixed[2], 0), null);
  assert.deepEqual(calls.slice(-2), [
    { action: "guess", words, clues: ["unknown"] },
    { action: "bot-guess", words, clues: ["test"] },
  ]);
  await assert.rejects(lookup(cards, { ...human, clue: "malformed" }, false, true), /Invalid partner/);
  assert.equal(calls.at(-1).action, "interpret");
} finally {
  globalThis.fetch = originalFetch;
}
// Simulate a private Blob build without reading any real data or credentials.
// Check packaging permissions and remove all partial output on a failed fetch.
const cwd = process.cwd();
const scratch = await mkdtemp(join(tmpdir(), "treats-partner-"));
try {
  process.chdir(scratch);
  const hosted = { TREATS_HUMAN_PLAY: "1", VERCEL: "1" };
  await assert.rejects(stagePartnerPack(hosted, null), /configured Play provider/);
  await assert.rejects(stagePartnerPack(hosted, CLOUD_MODELS.google), /Missing private/);
  const configured = { ...hosted, BLOB_READ_WRITE_TOKEN: "test" };
  for (const prefix of ["../raw", "a/../b", "/root", "https://example.org", "a\\b"]) {
    await assert.rejects(
      stagePartnerPack(
        {
          ...configured,
          TREATS_PARTNER_BLOB_PREFIX: prefix,
        },
        CLOUD_MODELS.google,
        () => assert.fail("Invalid prefix reached Blob"),
      ),
      /Blob pathname/,
    );
  }
  const target = join(PARTNER_ROOT, ".cache/strategy-study/owner/manifest.json");
  let fetched = 0;
  const blob = async (path, options) => {
    assert.equal(options.access, "private");
    if (++fetched === 1) {
      assert.equal(path, "fixture/owner/manifest.json");
      return { statusCode: 200, stream: new Response("mock").body };
    }
    if (process.platform !== "win32") {
      assert.equal((await stat(target)).mode & 0o777, 0o644);
      for (const dir of ["", ".cache", ".cache/strategy-study", ".cache/strategy-study/owner"]) {
        assert.equal((await stat(join(PARTNER_ROOT, dir))).mode & 0o777, 0o755);
      }
    }
    return null;
  };
  await assert.rejects(
    stagePartnerPack(
      {
        ...configured,
        TREATS_PARTNER_BLOB_PREFIX: "fixture/",
      },
      CLOUD_MODELS.google,
      blob,
    ),
    /file unavailable/,
  );
  assert.equal(fetched, 2);
  await assert.rejects(stat(target), { code: "ENOENT" });
} finally {
  process.chdir(cwd);
  await rm(scratch, { recursive: true, force: true });
}
console.log(
  "Partner seats, settings v6, replay, projection, stopping, cache, admission and staging passed.",
);

if (process.argv.includes("--private")) {
  const engine = await loadPartnerEngine(".");
  const source = ".cache/strategy-study/mobile/norms/";
  const dictionary = JSON.parse(await readFile(source + "lookup.json"));
  const bytes = await readFile(source + "decision.bin");
  const { thresholds } = JSON.parse(await readFile(source + "decision.json"));
  const reader = createDecisionReader(
    dictionary,
    (i) => bytes.subarray(i * 400, (i + 1) * 400),
    thresholds,
  );
  const four = await loadSearch(".", "four-legal", dictionary.clues);
  let checked = 0;
  for (let n = 0; n < 16; n++)
    for (const side of ["blue", "red"]) {
      const oriented = boardForSide(board(31_000 + n).cards, side);
      const cards = oriented.map((c, i) => ({ ...c, done: i < n % 7 && c.team !== "assassin" }));
      const own = cards.filter((c) => !c.done && c.team === "friendly");
      const missed = own.slice(0, n % 3).map((c) => c.layoutId);
      const excluded = n % 2 ? [four.analyze(cards, []).suggestions[0].clue] : [];
      const decision = engine.run({ ...owner, cards, missed, excluded });
      const options = four
        .analyze(cards, excluded)
        .suggestions.map((c) => ({
          c,
          score:
            100 * c.utility +
            scoreMissedTargetPreference(c, {
              missedTargetLayoutIds: missed,
              freshTargetCount: own.length - missed.length,
              missedTargetTiming: "late",
            }),
        }))
        .sort((a, b) => b.score - a.score);
      const expected = (
        options.find((x) => x.c.number >= 2 && x.score >= options[0].score - 10) ?? options[0]
      ).c;
      assert.deepEqual(decision.selected, expected);
      const remaining = remainingAtClue(cards).reverse(),
        words = cards.map((c) => c.word);
      const forbidden = buildClueLegalityFilter(
        remaining.map((i) => words[i]),
        "en",
      );
      assert.ok(!forbidden(expected.clue) && !excluded.includes(expected.clue));
      const turns = Array.from({ length: 9 }, (_, i) => ({
        clue: i ? dictionary.clues[((n * 9 + i) * 137) % 30000] : expected.clue,
        number: i + 1,
        remaining,
      }));
      const plans = engine.run({ action: "interpret", words, turns });
      for (const [i, t] of turns.entries()) {
        const expected = reader({
          clue: t.clue,
          number: t.number,
          words: remaining.map((j) => words[j]),
        });
        assert.deepEqual(
          plans[i].ranking,
          expected.ranking.map((j) => remaining[j]),
        );
        assert.deepEqual(plans[i].confidence, expected.confidence);
        assert.equal(plans[i].attempts, expected.attempts);
        checked++;
      }
    }
  assert.deepEqual(engine.run({ ...guess, turns: [{ ...turn, clue: "zorbglimmer" }] }), [null]);
  console.log(
    "Matched frozen Four selections on 32 side/board pairs and",
    checked,
    "Combined + SWOW plans.",
  );
}
