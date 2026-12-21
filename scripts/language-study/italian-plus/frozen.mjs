// Make private pure helpers available to this offline process. Load only these
// exact two source snapshots, adding exports and changing no executable logic.
// Production, the browser bundle and the original experiment hashes stay intact.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { hydrateClueShards } from "../../../src/clue-index.js";
import { readItalianAssociations } from "../../../src/italian-associations.js";
import { byWord, words } from "../italian-runtime.mjs";

export const folder = ".cache/treats-language/italian-plus/";
export const read = path => JSON.parse(readFileSync(path));
export const sha = data => createHash("sha256").update(data).digest("hex");
export function save(file, content) {
  if (existsSync(file)) assert.equal(sha(readFileSync(file)), sha(content), file);
  else writeFileSync(file, content, { flag: "wx", mode: 0o600 });
}

async function expose(path, hash, extra) {
  const target = new URL(path + "?italian-study", import.meta.url).href;
  const hook = registerHooks({
    load(url, context, next) {
      const loaded = next(url, context);
      if (url !== target) return loaded;
      assert.equal(sha(loaded.source), hash, "Reaudit the changed scorer before using it");
      return { ...loaded, source: Buffer.from(loaded.source).toString() + "\nexport { " + extra + " };\n" };
    },
  });
  try {
    return await import(target);
  } finally {
    hook.deregister();
  }
}

export const model = await expose("../../../src/model.js",
  "8fdf9c7f0096ebd13f589fd1bdcd5df1eb8366f0aee65d759bbb64dd7bd2dac4",
  "analyzeBoard, buildCandidateSimilarities, italianOrthographicForm, sharesItalianOrthographicShape");
export const search = await expose("../../association-study/listener-search.mjs",
  "bb06162a2dbf56a3268650360ee981a2a3e84fa8954a60bc7290833a1822b4d4",
  "shortlist, evaluate, BASIC");

const origin = "public/data/model-lab/it/multilingual-e5-small/";
const file = readFileSync(origin + "associations-v1.json");
assert.equal(sha(file), "cbac2269cde6ee57ea5dab4955d37d5bee70804f1b5617c724f0d434220b0e3d");
const payload = JSON.parse(file);
export const terms = payload.terms;
export const links = readItalianAssociations(payload);
export const ids = new Map(terms.map((t, i) => [t, i]));
assert.deepEqual(terms.slice(0, 800), words);
assert.equal(terms.length, 30000);

export function indexFor(depth) {
  assert.ok([10000, 30000].includes(depth));
  const path = depth === 10000 ? origin : folder + "index/";
  const manifest = read(path + "manifest.json");
  const index = hydrateClueShards(manifest, manifest.shards.map(s => read(path + s.file)), depth);
  assert.deepEqual(index.clues, terms.slice(0, depth));
  index.italianLinks = links;
  if (depth === 10000) return index;
  const { owner } = payload;
  // Reuse the production sparse decoder for both additional 10k segments.
  const tail = readFileSync(folder + "tail.u16");
  const width = 10000 * owner.width * 2;
  assert.equal(tail.length, width * 2);
  const extended = [0, 1].map(k => readItalianAssociations({ ...payload,
    owner: { ...owner, data: tail.subarray(width * k, width * (k + 1)).toString("base64") },
  }));
  index.italianLinks = {
    ...links,
    clueScore: (i, j, d) => i >= 10000
      ? extended[Math.floor(i/10000)-1].clueScore(i % 10000, j, d) : links.clueScore(i, j, d),
    warning: (i, j, d, s) => i >= 10000
      ? Math.max(s, owner.warnDirect * d, owner.warnAssociation * links.score(i, j, d))
      : links.warning(i, j, d, s),
  };
  return index;
}

export function floats(tag, size = 800 * 30000) {
  const data = readFileSync(folder + tag + ".f32mat");
  assert.equal(data.byteLength, size * 4);
  return new Float32Array(data.buffer, data.byteOffset, size);
}

export const column = word => ids.get(word.toLowerCase());
export const getVectors = cards => cards.map(c => byWord.get(c.word.toLowerCase()));
