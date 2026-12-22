// Repeatable click-to-DOM trials against two real builds. Serve known local
// files only, seed the browser's model cache, instantiate BGE on each new page.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { chromium, webkit } from "playwright";
import { build } from "vite";
import { modelOption } from "../../src/model-lab.js";
import { createPlayGame } from "../../src/play/game-state.js";
import { encodePlayGame } from "../../src/play/game-share.js";
import { ITALIAN_DOTS } from "../../src/generated/italian-dots.js";
import { board, release, modelHash } from "./fixture.mjs";
import { digest, environment, stats, pairedTiming } from "../language-study/precompute/stats.mjs";

const origin = "https://treats.invalid";
const model = modelOption("bge-small").model;
const path = resolve(".cache/huggingface", model);
const weights = join(path, "onnx/model_quantized.onnx");
const remote = "https://huggingface.co/" + model + "/resolve/main/";
assert.equal(digest(await readFile(weights)), modelHash);
const root = resolve(".cache/en-precompute");
await mkdir(root, { recursive: true });
const dir = await mkdtemp(join(root, "hints-"));
const old = join(dir, "original");
const labels = ["released", "cached"], sizes = {}, samples = { released: [], cached: [] };
const screen = process.argv.includes("--screen");
const count = screen ? 2 : 24, warmups = 2, first = screen ? 104001 : 114001;
const engine = process.argv.includes("--webkit") ? webkit : chromium;
const browser = await engine.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 },
  locale: "en-GB", serviceWorkers: "block" });
const errors = [], choices = [];
let apiRequests = 0;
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
  for (const label of labels) {
    const outDir = join(dir, label);
    await build({ root: label === "released" ? old : process.cwd(), envFile: false, publicDir: false,
      logLevel: "error", configFile: false, build: { outDir, emptyOutDir: true } });
    sizes[label] = {};
    for (const file of await readdir(join(outDir, "assets"))) {
      if (!/^(index|english-checks)-.*\.js$/.test(file)) continue;
      const bytes = await readFile(join(outDir, "assets", file));
      sizes[label][file.startsWith("index") ? "main" : "checks"] = {
        bytes: bytes.length, gzip: gzipSync(bytes).length, sha256: digest(bytes),
      };
    }
    assert.ok(sizes[label].main);
  }
  const init = await context.newPage();
  await init.route("**/*", route => route.request().url() === origin + "/weights"
    ? route.fulfill({ path: weights, contentType: "application/octet-stream" })
    : route.fulfill({ body: "<!doctype html>", contentType: "text/html" }));
  await init.goto(origin);
  // Keep the seeding page alive. Some ephemeral WebKit contexts discard
  // caches when the last page closes. Verify the actual response bytes.
  const cachedHash = await init.evaluate(async url => {
    const cache = await caches.open("transformers-cache");
    const data = await (await fetch("/weights")).arrayBuffer();
    await cache.put(url, new Response(data, { headers: { "content-length": String(data.byteLength) } }));
    const check = await (await cache.match(url)).arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", check));
    return Array.from(hash, b => b.toString(16).padStart(2, "0")).join("");
  }, remote + "onnx/model_quantized.onnx");
  assert.equal(cachedHash, modelHash);
  for (let i = -warmups; i < count; i++) {
    const spec = board(first + i, (i & 2) ? "extended" : "official");
    const code = encodePlayGame(createPlayGame({ ...spec, humanSeat: { side: "blue", role: "spymaster" } }));
    const outputs = {};
    for (const label of i % 2 ? labels : [...labels].reverse()) {
      const page = await context.newPage(), requests = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.addInitScript(encoded => {
        localStorage.clear();
        sessionStorage.clear();
        // Instrument the real scoring kernel, excluding the ONNX modules.
        const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
        const modules = new WeakSet();
        window.instances = 0;
        WebAssembly.Module = new Proxy(WebAssembly.Module, {
          construct(target, args) {
            const m = Reflect.construct(target, args);
            if (args[0].length === bytes.length && bytes.every((v, j) => v === args[0][j])) modules.add(m);
            return m;
          },
        });
        WebAssembly.Instance = new Proxy(WebAssembly.Instance, {
          construct(target, args) {
            const instance = Reflect.construct(target, args);
            if (modules.has(args[0])) window.instances++;
            return instance;
          },
        });
      }, ITALIAN_DOTS);
      await page.route("**/*", async r => {
        const u = new URL(r.request().url());
        const p = u.pathname, name = basename(p);
        const headers = { "access-control-allow-origin": "*", "cross-origin-resource-policy": "cross-origin" };
        if (u.origin === origin) {
          if (p === "/") return r.fulfill({ path: join(dir, label, "index.html"), contentType: "text/html" });
          if (/^\/assets\/[\w.-]+$/.test(p)) {
            if (name.startsWith("english-checks-")) requests.push(name);
            return r.fulfill({ path: join(dir, label, p) });
          }
          if (/^\/data\/model-lab\/bge-small\/[\w.-]+\.json$/.test(p)) {
            requests.push(name);
            return r.fulfill({ path: join("public", p) });
          }
          if (/^\/api\/(play-(inference|partner)|explain-recommendations)/.test(p)) apiRequests++;
        } else if (u.href.startsWith(remote) && ["config.json", "tokenizer.json", "tokenizer_config.json"].includes(name)) {
          return r.fulfill({ path: join(path, name), headers });
        } else if (u.hostname === "cdn.jsdelivr.net" && /^ort-wasm-[-.a-z0-9]+\.(mjs|wasm)$/.test(name)) {
          return r.fulfill({ path: join("node_modules/onnxruntime-web/dist", name), headers,
            contentType: name.endsWith(".wasm") ? "application/wasm" : "text/javascript" });
        }
        if (name.endsWith(".onnx") || name.endsWith(".wasm")) errors.push("Unexpected asset " + p);
        return r.abort("blockedbyclient");
      });
      await page.goto(origin + "/?mode=play&g=" + encodeURIComponent(code));
      await page.locator("#play-clue-form").waitFor();
      assert.deepEqual(requests, [], "Owner resources loaded without a hint request");
      const result = await page.evaluate(() => new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error("Hint timeout")), 30000);
        const observer = new MutationObserver(() => {
          const picks = [...document.querySelectorAll(".play-suggestion strong")].map(e => e.textContent);
          if (!picks.length) return;
          observer.disconnect();
          clearTimeout(timeout);
          resolve({ elapsed: performance.now() - start, picks, instances: window.instances });
        });
        observer.observe(document.body, { childList: true, subtree: true });
        const start = performance.now();
        document.getElementById("toggle-play-suggestions").click();
      }));
      assert.deepEqual(errors, []);
      assert.equal(result.instances, Number(label === "cached"), "Unexpected scoring kernel count");
      assert.equal(requests.filter(f => f.startsWith("clues-")).length, 3);
      outputs[label] = result.picks;
      if (i >= 0) samples[label].push(result.elapsed);
      await page.close();
    }
    assert.deepEqual(outputs.cached, outputs.released);
    if (i >= 0) choices.push(outputs.released);
    if ((i + 1) % 4 === 0) console.error("Paired hint requests", i + 1);
  }
  assert.equal(apiRequests, 0);
  console.log(JSON.stringify({ ...environment, release, engine: engine.name(), version: browser.version(), first, count, warmups,
    modelHash, apiRequests, sizes, matches: count, choices: digest(JSON.stringify(choices)),
    paired: pairedTiming(samples.released, samples.cached),
    released: stats(samples.released), cached: stats(samples.cached) }, null, 2));
} finally {
  await browser.close();
  await rm(dir, { recursive: true, force: true });
}
