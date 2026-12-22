import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { BOARD_ORDER, createGeneratedBoardState } from "../../src/board-share.js";
import { hydrateClueShards, prepareEnglishIndex } from "../../src/clue-index.js";
import { digest } from "../language-study/precompute/stats.mjs";

// Keep the deployed implementation in a separate module graph. In particular,
// the reference server must not call the candidate's play-analysis.js.
export const release = "313801be8b359351a349ec94704c05e69c013c7e";
const root = new URL("../../", import.meta.url);
const files = ["src/model.js", "src/italian-board.js", "server/cloud-inference.js",
  "server/play-analysis.js", "server/partner-engine.js"];
const sources = new Map(files.map(file => [new URL(file, root).href,
  execFileSync("git", ["show", release + ":" + file], { encoding: "utf8" })]));
export const source = sources.get(new URL("src/model.js", root).href);
assert.equal(digest(source), "708f3d1a768e464e5242c280bc4bfbdebd7c83b8d4a9afb44473217ae9b92625");
execFileSync("git", ["diff", "--quiet", release, "--", "src/word-data.js", "src/generated/english-word-relations.js",
  "src/gameplay.js", "src/play/bots.js", "src/play/game-state.js", "src/play/settings.js", "src/embeddings.js",
  "src/play/concept-ranking.js", "scripts/association-study/listener-search.mjs", "server/play-pack.js"]);
const suffix = "?release=" + release;
const hook = registerHooks({
  resolve(spec, ctx, next) {
    const result = next(spec, ctx);
    if (ctx.parentURL?.endsWith(suffix) && sources.has(result.url)) result.url += suffix;
    return result;
  },
  load(url, ctx, next) {
    if (!url.endsWith(suffix)) return next(url, ctx);
    const source = sources.get(url.slice(0, -suffix.length));
    assert.ok(source);
    return { format: "module", source, shortCircuit: true };
  },
});
let prior;
try {
  const load = file => import(new URL(file, root).href + suffix);
  prior = { ...await load("src/model.js"), ...await load("server/cloud-inference.js"),
    ...await load("server/partner-engine.js") };
} finally {
  hook.deregister();
}
export { prior };

export async function dictionary(model = "bge-small", count = 30000) {
  const path = "public/data/model-lab/" + model + "/";
  const read = file => JSON.parse(readFileSync(path + file));
  const manifest = read("manifest.json");
  const shards = manifest.shards.filter(s => s.start < count).map(s => read(s.file));
  const data = await prepareEnglishIndex(hydrateClueShards(manifest, shards, count));
  assert.ok(data.englishChecks, "Missing matching word checks");
  return data;
}

export function board(i, wordSet = "official") {
  const bytes = Buffer.alloc(8);
  bytes.write("CODE");
  bytes.writeUInt32BE(i, 4);
  const seed = bytes.toString("base64url");
  const { cards, randomLayoutOrder: order } =
    createGeneratedBoardState(seed, BOARD_ORDER.RANDOM, wordSet, "en");
  cards.sort((a, b) => order.indexOf(a.layoutId) - order.indexOf(b.layoutId));
  return { cards, seed, wordSet, language: "en" };
}

export const modelHash = "6c9c6101a956d62dfb5e7190c538226c0c5bb9cb27b651234b6df063ee7dbfe4";
export const packHash = "ee354765e505398111956ffaca88cf99157f46af0c5bef7a1864db06bb63063b";
