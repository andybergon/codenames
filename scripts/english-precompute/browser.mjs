// Compare the two scorers on real centered BGE inputs. Serve local fixtures
// directly through Playwright routes. No model initialization in the timer.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { env } from "@huggingface/transformers";
import { chromium, webkit } from "playwright";
import { centerEmbeddings, embedTerms } from "../../src/embeddings.js";
import { modelOption } from "../../src/model-lab.js";
import { board, dictionary, modelHash, release, source } from "./fixture.mjs";
import { digest, environment, pairedTiming, stats } from "../language-study/precompute/stats.mjs";

const origin = "https://treats.invalid", dir = "/data/model-lab/bge-small/";
const screen = process.argv.includes("--screen");
const first = screen ? 109001 : 119001, count = screen ? 2 : 24, warmups = 2;
const model = modelOption("bge-small");
env.allowRemoteModels = false;
env.cacheDir = resolve(".cache/huggingface");
assert.equal(digest(await readFile(resolve(env.cacheDir, model.model, "onnx/model_quantized.onnx"))), modelHash);
const { centering } = await dictionary();
const boards = [], rows = [];
for (let i = -warmups; i < count; i++) {
  const { cards } = board(first + i, i % 2 ? "official" : "extended");
  const batch = await embedTerms(cards.map(c => c.word), model);
  boards.push(cards);
  for (const v of centerEmbeddings(batch, centering.mean)) rows.push(Buffer.from(v.buffer, v.byteOffset, v.byteLength));
}
const vectors = Buffer.concat(rows), runs = {};
for (const [name, engine] of Object.entries({ chromium, webkit })) {
  const browser = await engine.launch({ headless: true });
  const errors = [];
  try {
    const page = await browser.newPage({ serviceWorkers: "block" });
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", async r => {
      const url = new URL(r.request().url()), p = url.pathname;
      if (url.origin === origin) {
        if (p === "/") return r.fulfill({ contentType: "text/html", body: "<!doctype html>" });
        if (p === "/cards") return r.fulfill({ body: vectors });
        if (p === "/src/reference.js") return r.fulfill({ contentType: "text/javascript", body: source });
        if (/^\/src\/[a-z\d/-]+\.js$/.test(p))
          return r.fulfill({ contentType: "text/javascript", body: await readFile("." + p) });
        if (p.startsWith(dir) && /^[a-z0-9-]+\.json$/.test(p.slice(dir.length)))
          return r.fulfill({ contentType: "application/json", body: await readFile("public" + p) });
      }
      errors.push("Unexpected request " + p);
      await r.abort();
    });
    await page.goto(origin);
    const study = await page.evaluate(async ({ dir, boards, warmups }) => {
      const [old, app, { loadShardedClueIndex }, { boardForSide }, { createScoreCache }, { ITALIAN_DOTS }] =
        await Promise.all([import("/src/reference.js"), import("/src/model.js"), import("/src/clue-index.js"),
          import("/src/gameplay.js"), import("/src/english-board.js"), import("/src/generated/italian-dots.js")]);
      const simd = WebAssembly.validate(Uint8Array.from(atob(ITALIAN_DOTS), c => c.charCodeAt(0)));
      const index = await loadShardedClueIndex(dir + "manifest.json", 30000);
      if (!index.englishChecks) throw Error("No matching word checks");
      const data = await (await fetch("/cards")).arrayBuffer();
      const timings = { open: { released: [], cached: [] }, next: { released: [], cached: [] } };
      let matches = 0, fallbacks = 0;
      for (let i = 0; i < boards.length; i++) {
        const input = boards[i];
        const vectors = input.map((_, j) => new Float32Array(data, (i * 25 + j) * 384 * 4, 384));
        const scoreCache = createScoreCache();
        const next = boardForSide(input, "red").map((c, j) => ({ ...c,
          done: (j === 2 || j === 8) && c.team !== "assassin" }));
        const excludedClues = [];
        for (const [stage, cards] of [["open", input], ["next", next]]) {
          const opts = { language: "en", limit: 6, excludedClues };
          const outputs = {};
          const reverse = ((i >>> 1) + Number(stage === "next")) % 2;
          for (const arm of reverse ? ["released", "cached"] : ["cached", "released"]) {
            const fn = arm === "released" ? old.analyzeEmbeddedBoard : app.analyzeEmbeddedBoard;
            const options = arm === "released" ? opts : { ...opts, scoreCache };
            const t = performance.now();
            outputs[arm] = fn(cards, vectors, index, options);
            if (i >= warmups) timings[stage][arm].push(performance.now() - t);
          }
          const ref = JSON.stringify(outputs.released);
          if (JSON.stringify(outputs.cached) !== ref) throw Error("Drift on " + stage + " " + i);
          if (i >= warmups) matches++;
          if (i === 0) {
            for (const fallback of ["scalar", "unchecked"]) {
              const wasm = globalThis.WebAssembly;
              try {
                if (fallback === "scalar") globalThis.WebAssembly = undefined;
                const bank = fallback === "unchecked" ? { ...index, englishChecks: undefined } : index;
                const out = app.analyzeEmbeddedBoard(cards, vectors, bank, { ...opts, scoreCache: createScoreCache() });
                if (JSON.stringify(out) !== ref) throw Error("Fallback drift " + fallback);
                fallbacks++;
              } finally { globalThis.WebAssembly = wasm; }
            }
          }
          const clue = outputs.released.suggestions[0]?.clue;
          if (clue) excludedClues.push(clue);
        }
      }
      return { simd, matches, fallbacks, timings };
    }, { dir, boards, warmups });
    assert.equal(study.matches, count * 2);
    assert.deepEqual(errors, []);
    const { simd, matches, fallbacks, timings } = study;
    const results = Object.fromEntries(Object.entries(timings).map(([stage, t]) =>
      [stage, { released: stats(t.released), cached: stats(t.cached), paired: pairedTiming(t.released, t.cached) }]));
    runs[name] = { version: browser.version(), simd, matches, fallbacks, results };
    console.error(name, results.open.cached.median, results.next.cached.median);
  } finally { await browser.close(); }
}
console.log(JSON.stringify({ ...environment, release, first, count, warmups, modelHash,
  inputs: digest(vectors), runs }, null, 2));
