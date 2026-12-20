import assert from "node:assert/strict";
import { createSampleBoardState } from "../src/board-share.js";
import { createCloudEngine, cloudHandler } from "../server/cloud-inference.js";
import { embedMisses } from "../server/cloud-provider.js";
import { CLOUD_MODELS } from "../src/play/inference-models.js";
import { center, readPack } from "../server/play-pack.js";
import { createPlayGame } from "../src/play/game-state.js";
import { decodePlayGame, encodePlayGame } from "../src/play/game-share.js";

const { cards, wordSet } = createSampleBoardState();
const words = cards.map(c => c.word);
const body = { action: "guess", words, clues: ["CAT", "outside", "outside"] };
const cached = Array(768).fill(0);
cached[0] = 1;
const unknown = [...cached].reverse();
const mean = Array(768).fill(0);
const vectors = { card: () => cached, clue: () => cached };
const pack = { human: vectors, bge: vectors, index: { clues: ["cat"] },
  clues: new Set(["cat"]), mean };
const common = { TREATS_CLOUD_INFERENCE: "google", GEMINI_API_KEY: "test" };
const headers = { "content-type": "application/json", "sec-fetch-site": "same-origin",
  "x-treats-model": CLOUD_MODELS.google };
const account = "a".repeat(64);
async function send(handler, request) {
  const res = {
    code: 200, writeHead(status) { this.code = status; return this; },
    setHeader() {}, end() {},
  };
  await handler({ method: "POST", headers, body, ...request }, res, account);
  return res.code;
}
assert.equal(await send(cloudHandler({})), 404);
let released = 0;
const blocked = cloudHandler(common, { admission: () => ({ acquire: async () => null }) });
assert.equal(await send(blocked), 429);
assert.equal(await send(blocked, { body: { ...body, clues: Array(33).fill("cat") } }), 400);
assert.equal(await send(blocked, { headers: { ...headers, "x-treats-model": CLOUD_MODELS.cloudflare } }), 409);
assert.equal(await send(blocked, { body: { ...body, cards } }), 400);
assert.equal(await send(blocked, { body: "a".repeat(33_000) }), 413);
assert.equal(await send(blocked, { headers: {} }), 403);
const broken = cloudHandler(common, {
  admission: () => ({ acquire: async (...args) => {
    assert.deepEqual(args, ["play_inference", 1, account]);
    return { release: async () => released++ };
  } }), load: async () => Buffer.alloc(0),
});
assert.equal(await send(broken), 503);
assert.equal(released, 1);
assert.throws(() => readPack(Buffer.alloc(2), CLOUD_MODELS.google, "bad"));
assert.throws(() => center(mean, mean));
for (const [provider, modelId] of Object.entries(CLOUD_MODELS)) {
  const game = createPlayGame({ cards, wordSet, seed: "cloud", botSettings: { modelId },
    humanSeat: { side: "blue", role: "operative" } });
  assert.equal(decodePlayGame(encodePlayGame(game)).botSettings.modelId, modelId);
  let calls = 0;
  const env = { ...common, TREATS_CLOUD_INFERENCE: provider, WORKERS_AI_TOKEN: "test",
    CLOUDFLARE_ACCOUNT_ID: "a".repeat(32) };
  const engine = createCloudEngine(pack, batch => embedMisses(env, batch, async (url, opts) => {
    calls++;
    const input = JSON.parse(opts.body);
    const google = provider === "google";
    const terms = google ? input.requests.map(r => r.content.parts[0].text) : input.input;
    assert.deepEqual(terms, ["cat", "outside"].map(t => "task: sentence similarity | query: " + t));
    assert(!opts.body.includes(words[0]));
    assert(url.includes(google ? "gemini-embedding-2" : "embeddinggemma-2"));
    assert.equal(opts.redirect, "error");
    return Response.json(google ? { embeddings: [cached, unknown].map(values => ({ values })) }
      : { result: { data: [cached, unknown].map(embedding => ({ embedding })) } });
  }));
  await engine.run({ ...body, clues: ["cat"] });
  await assert.rejects(engine.run({ ...body, action: "bot-guess" }));
  assert.equal(calls, 0);
  assert.deepEqual((await engine.run(body)).map(scores => scores[0]), [1, 0, 0]);
  assert.equal(calls, 1);
  await assert.rejects(embedMisses(env, ["test"], async () => Response.json({})));
  await assert.rejects(embedMisses(env, ["test"], async () => new Response("", { status: 401 })));
  await assert.rejects(createCloudEngine(pack, async () => [unknown, cached]).run(body));
}
console.log("Cloud consent IDs, admission, provider isolation and cache checks passed.");
