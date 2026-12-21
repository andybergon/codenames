import assert from "node:assert/strict";
import { createSampleBoardState } from "../src/board-share.js";
import { createPlayGame } from "../src/play/game-state.js";
import { decodePlayGame, encodePlayGame } from "../src/play/game-share.js";
import { normalizePlayBotSettings, SERVER_MODEL_ID } from "../src/play/settings.js";
import { createTurnGuesser, serverGuesses } from "../src/play/server-inference.js";
import { privatePlayPage, validInferenceRequest } from "../server/play-inference.js";

const reused = '<head><meta name="treats-inference" content="cloud">' +
  '<meta name="treats-google" content="cloud">' +
  '<meta name="treats-partner" content="old"><meta name="theme-color" content="white"></head>';
const local = privatePlayPage(reused, false);
assert.ok(!local.includes("cloud") && !local.includes("treats-partner"));
assert.ok(local.includes(SERVER_MODEL_ID) && local.includes("theme-color"));
const enabled = privatePlayPage(reused, true);
assert.equal(privatePlayPage(enabled, true), enabled);
assert.equal(privatePlayPage(enabled, false), local);
assert.ok(enabled.includes("four-swow-v1"));

const { cards, wordSet } = createSampleBoardState();
const game = createPlayGame({
  cards, wordSet, seed: "private-play", humanSeat: { side: "blue", role: "operative" },
  botSettings: { modelId: SERVER_MODEL_ID, candidateCount: 3000 },
});
assert.equal(game.botSettings.candidateCount, 30_000);
assert.equal(game.botSettings.operativeConcepts, "direct");
assert.notEqual(normalizePlayBotSettings(game.botSettings, "it").modelId, SERVER_MODEL_ID);
const code = encodePlayGame(game);
assert.deepEqual(decodePlayGame(code).botSettings, game.botSettings);
const payload = JSON.parse(Buffer.from(code, "base64url").toString());
assert.equal(payload[2], 5);
payload[2] = 4;
assert.throws(() => decodePlayGame(Buffer.from(JSON.stringify(payload)).toString("base64url")));
const owner = { action: "analyze", cards, blue: [], red: [] };
assert(validInferenceRequest(owner));
for (const side of ["blue", "red"]) assert(validInferenceRequest({ ...owner, side }));
for (const side of ["both", null, []]) assert(!validInferenceRequest({ ...owner, side }));
assert(!validInferenceRequest({ ...owner, cards: cards.slice(1) }));
assert(!validInferenceRequest({ ...owner, cards: cards.map((c) => ({ ...c, team: "friendly" })) }));
const words = cards.map(({ word }) => word);
const guess = { action: "guess", words, clues: ["test"] };
assert(validInferenceRequest(guess));
assert(!validInferenceRequest({ ...guess, cards }));
assert(!validInferenceRequest({ ...guess, clues: ["x".repeat(81)] }));
assert(!validInferenceRequest({ ...guess, words: words.map(() => "MOON") }));

const originalFetch = globalThis.fetch;
const calls = [];
try {
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "/api/play-inference");
    assert.equal(options.referrerPolicy, "no-referrer");
    const body = JSON.parse(options.body);
    assert(validInferenceRequest(body));
    calls.push(body);
    return Response.json(body.clues.map(() => words.map(() => body.action === "guess" ? 0.1 : 0.2)));
  };
  const rows = await serverGuesses(
    cards.map((card, i) => ({ ...card, done: i === 0 })),
    [{ actor: "bot", clue: "stars" }, { actor: "human", clue: "test", intendedLayoutIds: [9] }],
  );
  assert.deepEqual(calls, [guess, { action: "bot-guess", words, clues: ["stars"] }]);
  assert.deepEqual(rows.map((row) => row[0].similarity), [0.2, 0.1]);
  assert.equal(rows[0].length, 24);
  const score = createTurnGuesser();
  const turn = { actor: "human", clue: "stars" };
  const revealed = cards.map((c, i) => ({ ...c, done: i === 1 }));
  const [first, second] = await Promise.all([score(cards, turn), score(revealed, turn)]);
  assert.equal(first.length, 25);
  assert.equal(second.length, 24);
  assert.equal(calls.length, 3);
  assert.equal(second.some(({ layoutId }) => layoutId === 1), false);
  await score(cards, { ...turn, actor: "bot" });
  assert.equal(calls.length, 4);
  globalThis.fetch = async () => Response.json([[null]]);
  await assert.rejects(serverGuesses(cards, [{ actor: "human", clue: "test" }]), /Invalid scores/);
} finally {
  globalThis.fetch = originalFetch;
}
console.log("Play inference request, author routing, budget and share checks passed.");
