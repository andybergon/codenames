// Isolated browser CPU test. Everything, including the reference, is served
// from this checkout through Playwright routes. No external traffic or server.
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { byWord, board } from "./fixture.mjs";
import { environment, stats } from "./stats.mjs";
import { release, source } from "./release.mjs";

const origin = "https://treats.invalid";
const dir = "/data/model-lab/it/multilingual-e5-small/";
const vectors = Buffer.concat([...byWord.values()].map(v =>
  Buffer.from(v.buffer, v.byteOffset, v.byteLength)));
const first = 50501, count = 32, warmups = 3;
const boards = Array.from({ length: count + warmups }, (_, i) => board(first - warmups + i));
const runs = {};
for (const [name, engine] of Object.entries({ chromium, webkit })) {
  const b = await engine.launch({ headless: true });
  const errors = [];
  try {
    const page = await b.newPage({ serviceWorkers: "block" });
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", async r => {
      const url = new URL(r.request().url()), path = url.pathname;
      if (url.origin === origin) {
        if (path === "/") return r.fulfill({ contentType: "text/html", body: "<!doctype html>" });
        if (path === "/cards") return r.fulfill({body: vectors});
        if (path === "/src/reference.js") return r.fulfill({contentType: "text/javascript", body: source});
        if (/^\/src\/[a-z\d/-]+\.js$/.test(path))
          return r.fulfill({contentType: "text/javascript", body: await readFile("." + path)});
        if (path.startsWith(dir) && /^[a-z0-9-]+\.(?:json|bin)$/.test(path.slice(dir.length)))
          return r.fulfill({body: await readFile("public" + path)});
      }
      errors.push("Unexpected request " + path);
      return r.abort();
    });
    await page.goto(origin);
    const study = await page.evaluate(async ({ dir, boards, warmups }) => {
      const [old, app, { loadShardedClueIndex }, { italianOwnerIndex }, { boardForSide },
        { createItalianBoardCache }, { ITALIAN_DOTS }] = await Promise.all([
        import("/src/reference.js"), import("/src/model.js"), import("/src/clue-index.js"),
        import("/src/italian-associations.js"), import("/src/gameplay.js"), import("/src/italian-board.js"),
        import("/src/generated/italian-dots.js"),
      ]);
      const simd = WebAssembly.validate(Uint8Array.from(atob(ITALIAN_DOTS), c => c.charCodeAt(0)));
      const idx = await loadShardedClueIndex(dir + "manifest.json", 30000);
      if (!idx.italianBoard) throw Error("Missing spelling checks");
      const data = await (await fetch("/cards")).arrayBuffer();
      const bank = new Map(idx.clues.slice(0, 800).map((w, j) =>
        [w, new Float32Array(data, j * 384 * 4, 384)]));
      const times = {};
      let matches = 0;
      for (let i = 0; i < boards.length; i++) {
        const first = boards[i], second = boardForSide(first, "red");
        second[2].done = true;
        second[8].done = true;
        const vectors = first.map(c => bank.get(c.word.toLowerCase()));
        for (const useRevised of [!!(i % 2), !(i % 2)]) {
          const cache = createItalianBoardCache();
          const excluded = [];
          for (const cards of [first, second]) {
            const revised = cards === first ? useRevised : !useRevised;
            const index = italianOwnerIndex(idx, revised);
            const results = [];
            for (const fast of (i + Number(revised)) % 2 ? [false, true] : [true, false]) {
              const opts = { language: "it", limit: 6, excludedClues: excluded,
                ...(fast && { italianCache: cache }) };
              const pipeline = fast ? app : old;
              const t = performance.now();
              const a = pipeline.analyzeEmbeddedBoard(cards, vectors, index, opts);
              const elapsed = performance.now() - t;
              if (i >= warmups) {
                const name = (fast ? "fast" : "release") + (cards === first ? "Open" : "Switch");
                (times[name] ??= []).push(elapsed);
                (times[name + (revised ? "Human" : "Pair")] ??= []).push(elapsed);
              }
              results.push(a);
            }
            if (JSON.stringify(results[0]) !== JSON.stringify(results[1])) throw Error("Ranking drift " + i);
            if (i >= warmups) matches++;
            const prior = results[0].suggestions[0]?.clue;
            if (prior) excluded.push(prior);
          }
        }
      }
      return { times, matches, simd };
    }, { dir, boards, warmups });
    assert.equal(study.matches, count * 4);
    assert.deepEqual(errors, []);
    runs[name] = { version: b.version(), simd: study.simd, matches: study.matches,
      results: Object.fromEntries(Object.entries(study.times).map(([k, t]) => [k, stats(t)])) };
    console.error(name, "passed");
  } finally { await b.close(); }
}
console.log(JSON.stringify({ ...environment, release, first, count, warmups, runs }, null, 2));
