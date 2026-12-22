// First explicit request for human hints, with the shipped UI, local assets
// and real E5. A new page instantiates the model on each trial. The browser
// cache already holds the weights. This is not a WAN or physical phone test.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, rm, readFile, readdir } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { join, resolve } from "node:path";
import { build } from "vite";
import { release } from "./release.mjs";
import { stats, environment, digest, rotate, pairedTiming } from "./stats.mjs";
import { byWord } from "../italian-runtime.mjs";
import { cardVectors } from "./frozen-vectors.mjs";
import { meanHash, meanPath } from "./average.mjs";
import { BOARD_ORDER, createGeneratedBoardState } from "../../../src/board-share.js";
import { createPlayGame } from "../../../src/play/game-state.js";
import { encodePlayGame } from "../../../src/play/game-share.js";
import { ITALIAN_CHECKS } from "../../../src/italian-associations.js";

function fixture(i) {
  const b = Buffer.alloc(8);
  b.write("CODE");
  b.writeUInt32BE(i, 4);
  const seed = b.toString("base64url");
  const { cards } = createGeneratedBoardState(seed, BOARD_ORDER.RANDOM, "extended", "it");
  return encodePlayGame(createPlayGame({
    language: "it", seed, cards, wordSet: "extended", humanSeat: { side: "blue", role: "spymaster" },
  }));
}

// Three lab-only builds skip E5 on supported Owner boards. Isolate that
// behavior in the test build. Any attempt to embed a term fails the trial.
function noModel(label) {
  const marker = "const [index, vectors] = await Promise.all([";
  const array = label === "average" ? "Int8Array" : "Float32Array";
  const fetchCards = 'fetch("/test-cards").then(r => r.arrayBuffer()).then(buf => new ' + array + '(buf))';
  return {
    name: "test-frozen-cards",
    enforce: "pre",
    transform(code, id) {
      if (id.endsWith("/src/embeddings.js")) {
        const head = "export async function embedTerms(terms, options = {}) {";
        assert.ok(code.includes(head));
        return code.replace(head, head + ' throw Error("Unexpected E5 encoding");');
      }
      if (!id.endsWith("/src/play/mode.js")) return;
      assert.equal(code.split(marker).length, 2);
      return code.replace(marker, `
        if (withClues && language === "it" && candidateCount === 30000) {
          const [index, frozen] = await Promise.all([clueIndexPromises.get(configuration),
            ${label === "packed" ? "null" : fetchCards}
          ]);
          const centered = (${cardVectors.toString()})(index, current.cards, frozen);
          return { index, centered, embeddingOptions };
        }
        ${marker}`);
    },
  };
}

export async function measure({ browser, origin, localOnly, seedModelCache }) {
  await mkdir(".cache/it-precompute", { recursive: true });
  const dir = await mkdtemp(resolve(".cache/it-precompute/sites-"));
  const old = join(dir, "release");
  const context = await browser.newContext({ viewport: { width: 390, height: 844 },
    locale: "it-IT", serviceWorkers: "block" });
  try {
    await mkdir(old);
    execFileSync("tar", ["-x", "-C", old], {
      input: execFileSync("git", ["archive", release, "index.html", "src", "package.json",
        "scripts/generated/model-picker-benchmark.json", "scripts/generated/play-clue-bias-analysis.json",
        "scripts/generated/play-model-benchmark.json", "scripts/generated/play-model-comparison-v3.json",
        "docs/evaluations/play-default-audit/play-default-audit.json",
        "docs/evaluations/subscription-cli-reranker/subscription-cli-reranker-screen.json",
      ], { maxBuffer: 8 << 20 }),
    });
    const mainJs = {}, labels = ["released", "cached", "deck", "packed", "average"];
    const meanBytes = await readFile(meanPath);
    assert.equal(digest(meanBytes), meanHash);
    const cardBytes = Buffer.concat([...byWord.values()].map(v =>
      Buffer.from(v.buffer, v.byteOffset, v.byteLength)));
    for (const label of labels) {
      const root = label === "released" ? old : process.cwd();
      const outDir = join(dir, label + "-build");
      await build({ root, logLevel: "error", envFile: false, publicDir: false, configFile: false,
        plugins: ["deck", "packed", "average"].includes(label) ? [noModel(label)] : [],
        build: { outDir, emptyOutDir: true } });
      const chunks = (await readdir(join(outDir, "assets"))).filter(f => /^index-.*\.js$/.test(f));
      assert.equal(chunks.length, 1);
      const bytes = await readFile(join(outDir, "assets", chunks[0]));
      mainJs[label] = { bytes: bytes.length, gzip: gzipSync(bytes).length, sha256: digest(bytes) };
    }
    const blank = await context.newPage();
    await seedModelCache(blank);
    await blank.close();
    const first = 92001, count = 16, warmups = 2;
    const series = Object.fromEntries(labels.map(k => [k, []]));
    const changed = { deck: 0, packed: 0, average: 0 };
    let apiRequests = 0;
    for (let i = -warmups; i < count; i++) {
      const code = fixture(first + i);
      const outputs = {};
      for (const label of rotate(labels, i + labels.length, Math.floor((i + labels.length) / labels.length))) {
        const page = await context.newPage();
        const errors = [], requests = [];
        await localOnly(page, requests, errors);
        await page.addInitScript(() => { localStorage.clear(); sessionStorage.clear(); });
        const root = join(dir, label + "-build");
        await page.route(origin.href + "**", async route => {
          const path = new URL(route.request().url()).pathname;
          if (path === "/test-cards") {
            assert.ok(label === "deck" || label === "average");
            return route.fulfill({ body: label === "deck" ? cardBytes : meanBytes });
          }
          if (path === "/") return route.fulfill({ path: join(root, "index.html"), contentType: "text/html" });
          if (/^\/assets\/[A-Za-z0-9._-]+$/.test(path)) {
            const contentType = path.endsWith(".js") ? "text/javascript" :
              path.endsWith(".wasm") ? "application/wasm" : "text/css";
            return route.fulfill({ path: join(root, path), contentType });
          }
          if (/^\/api\/(?:play-(?:partner|inference)|explain-recommendations)/.test(path)) apiRequests++;
          return route.fallback();
        });
        await page.goto(new URL("?mode=play&g=" + encodeURIComponent(code), origin).href);
        await page.locator("#play-clue-form").waitFor();
        assert.deepEqual(requests, []);
        const result = await page.evaluate(() => new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(Error("Hint timeout")), 30000);
          const observer = new MutationObserver(() => {
            const picks = [...document.querySelectorAll(".play-suggestion strong")].map(e => e.textContent);
            if (!picks.length) return;
            observer.disconnect();
            clearTimeout(timeout);
            resolve({ elapsed: performance.now() - start, picks });
          });
          observer.observe(document.body, { childList: true, subtree: true });
          const start = performance.now();
          document.getElementById("toggle-play-suggestions").click();
        }));
        assert.deepEqual(errors, []);
        assert.equal(requests.includes(ITALIAN_CHECKS.file), label !== "released");
        assert.equal(requests.filter(name => name.startsWith("clues-")).length, 3);
        // The first page downloads tokenizer metadata. Subsequent pages can
        // retrieve it from Transformers.js's own persistent cache.
        if (label === "cached" || label === "released") assert.ok(await page.evaluate(async () => {
          const cache = await caches.open("transformers-cache");
          const urls = (await cache.keys()).map(req => req.url);
          return urls.some(u => u.endsWith("/tokenizer.json")) &&
            urls.some(u => u.endsWith("/model_quantized.onnx"));
        }), "Missing local E5 cache");
        outputs[label] = result.picks;
        if (i >= 0) series[label].push(result.elapsed);
        await page.close();
      }
      assert.deepEqual(outputs.cached, outputs.released);
      if (i >= 0) {
        for (const k of Object.keys(changed))
          if (outputs[k][0] !== outputs.released[0]) changed[k]++;
      }
      console.error("Paired hint requests", i + 1);
    }
    assert.equal(apiRequests, 0);
    console.log(JSON.stringify({ ...environment, release, version: browser.version(),
      first, count, warmups, apiRequests, mainJs, matches: count, paired: pairedTiming(series.released, series.cached),
      changed, deckBytes: cardBytes.length, deckGzip: gzipSync(cardBytes).length,
      ...Object.fromEntries(labels.map(k => [k, stats(series[k])])) }, null, 2));
  } finally {
    await context.close();
    await rm(dir, { recursive: true, force: true });
  }
}
