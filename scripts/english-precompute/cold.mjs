// Fresh Node process for each first request, local packs and ordinary OS
// file caching. Exclude module imports, HTTP transport, auth and admission.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createCloudEngine } from "../../server/cloud-inference.js";
import { loadPartnerEngine, validPartnerRequest } from "../../server/partner-engine.js";
import { readPack } from "../../server/play-pack.js";
import { CLOUD_MODELS } from "../../src/play/inference-models.js";
import { environment, digest, pairedTiming, stats, rotate } from "../language-study/precompute/stats.mjs";
import { board, prior, packHash, release } from "./fixture.mjs";

const first = 117001, count = 8;
async function trial(kind, arm, seed) {
  const { cards } = board(Number(seed));
  const body = kind === "four"
    ? { action: "four", excluded: [], missed: [], timing: "late", tolerance: 10,
      cards: cards.map(({ layoutId, word, team, done }) => ({ layoutId, word, team, done })) }
    : { action: "analyze", cards, blue: [], red: [], side: "blue" };
  if (kind === "four") assert.ok(validPartnerRequest(body));
  const api = arm === "released" ? prior : { loadPartnerEngine, createCloudEngine };
  const t = performance.now();
  const engine = kind === "four" ? await api.loadPartnerEngine(".") :
    api.createCloudEngine(readPack(await readFile(".cache/play-packs/cloudflare.bin"),
      CLOUD_MODELS.cloudflare, packHash), () => { throw Error("Unexpected provider call"); });
  const ready = performance.now();
  const result = await engine.run(body);
  const end = performance.now();
  const again = await engine.run(body);
  const repeat = performance.now() - end;
  assert.deepEqual(result, again);
  return { load: ready - t, firstSearch: end - ready, total: end - t,
    repeat, hash: digest(JSON.stringify(result)) };
}
if (process.argv[2] === "--one") {
  console.log(JSON.stringify(await trial(...process.argv.slice(3))));
} else {
  const results = {};
  for (const kind of ["bge", "four"]) {
    const samples = { released: [], cached: [] };
    const hashes = [];
    for (let i = 0; i < count; i++) {
      for (const arm of rotate(Object.keys(samples), i)) {
        const out = execFileSync(process.execPath, [fileURLToPath(import.meta.url),
          "--one", kind, arm, String(first + i)], { encoding: "utf8" });
        samples[arm].push(JSON.parse(out));
      }
      assert.equal(samples.released[i].hash, samples.cached[i].hash);
      hashes.push(samples.cached[i].hash);
    }
    const result = { choices: digest(JSON.stringify(hashes)), mismatches: 0 };
    for (const [arm, rows] of Object.entries(samples)) {
      result[arm] = Object.fromEntries(["load", "firstSearch", "total", "repeat"].map(
        name => [name, stats(rows.map(r => r[name]))]));
    }
    result.paired = pairedTiming(...Object.values(samples).map(rows => rows.map(r => r.total)));
    results[kind] = result;
  }
  console.log(JSON.stringify({ ...environment, release, first, count, results }, null, 2));
}
