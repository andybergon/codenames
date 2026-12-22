// Ask about the same second turn with and without seven other boards in
// between. Requests remain serial. No parallel inference or network traffic.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createCloudEngine } from "../../server/cloud-inference.js";
import { loadPartnerEngine, validPartnerRequest } from "../../server/partner-engine.js";
import { readPack } from "../../server/play-pack.js";
import { CLOUD_MODELS } from "../../src/play/inference-models.js";
import { board, prior, packHash, release } from "./fixture.mjs";
import { environment, digest, rotate, stats } from "../language-study/precompute/stats.mjs";

const first = 120001, count = 64, windowSize = 8;
const pack = readPack(await readFile(".cache/play-packs/cloudflare.bin"), CLOUD_MODELS.cloudflare, packHash);
const never = () => { throw Error("Unexpected provider call"); };
const results = {};
for (const kind of ["bge", "four"]) {
  const factory = kind === "four" ? () => loadPartnerEngine(".") : () => createCloudEngine(pack, never);
  const engines = {
    released: kind === "four" ? await prior.loadPartnerEngine(".") : prior.createCloudEngine(pack, never),
    solo: await factory(), interleaved: await factory(),
  };
  const names = Object.keys(engines);
  const times = Object.fromEntries(names.map(name => [name, []])), signatures = [];
  for (let start = -windowSize; start < count; start += windowSize) {
    const group = Array.from({ length: windowSize }, (_, j) => {
      const cards = board(first + start + j).cards.map(({ word, layoutId, team, done }) => ({ word, layoutId, team, done }));
      const friendly = cards.find(c => c.team === "friendly"), neutral = cards.find(c => c.team === "neutral");
      const next = cards.map(c => ({ ...c, done: c === friendly || c === neutral }));
      const request = cards => kind === "four"
        ? { action: "four", excluded: [], missed: [], timing: "late", tolerance: 10, cards }
        : { action: "analyze", cards, blue: [], red: [], side: "blue" };
      if (kind === "four") assert.ok(validPartnerRequest(request(next)));
      return { initial: request(cards), request: request(next), answers: {} };
    });
    for (const name of rotate(names, start / windowSize + 1)) {
      const engine = engines[name];
      if (name === "interleaved") for (const row of group) await engine.run(row.initial);
      for (const row of group) {
        if (name === "solo") await engine.run(row.initial);
        const t = performance.now();
        row.answers[name] = await engine.run(row.request);
        const ms = performance.now() - t;
        if (start >= 0) times[name].push(ms);
      }
    }
    for (const { answers } of group) {
      assert.deepEqual(answers.solo, answers.released);
      assert.deepEqual(answers.interleaved, answers.released);
      if (start >= 0) signatures.push(digest(JSON.stringify(answers.released)));
    }
  }
  results[kind] = { matches: signatures.length, hash: digest(JSON.stringify(signatures)),
    ...Object.fromEntries(names.map(name => [name, stats(times[name])])) };
}
console.log(JSON.stringify({ ...environment, release, first, count, warmups: windowSize, windowSize, results }, null, 2));
