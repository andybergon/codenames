import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { env } from "@huggingface/transformers";
import { centerEmbeddings, embedTerms } from "../src/embeddings.js";
import { hydrateClueShards } from "../src/clue-index.js";
import { CLOUD_MODELS } from "../src/play/inference-models.js";
import { embedMisses } from "../server/cloud-provider.js";
import { boardWords, center, dot, readPack, sha256 } from "../server/play-pack.js";

const provider = process.argv[2];
assert(Object.hasOwn(CLOUD_MODELS, provider), "Choose google or cloudflare");
const google = provider === "google";
const modelId = CLOUD_MODELS[provider];
const dir = ".cache/embedding-experiments/" + (google ? "gemini2" : "gemma2");
const json = path => JSON.parse(readFileSync(path));
const { terms, inputHash } = json(dir + "/terms.json");
const meta = json(dir + "/vector-metadata.json");
const human = json(dir + "/index/manifest.json");
assert.equal(meta.model, google ? "google/gemini-embedding-2" : "google/embeddinggemma-2");
assert.equal(meta.model, human.model);
assert.equal(meta.inputHash, inputHash);
assert.equal(sha256(JSON.stringify(terms)), inputHash);
assert.equal(meta.dimensions, 768);
if (google) assert.equal(meta.taskPrefix, "task: sentence similarity | query: ");
else assert.equal(meta.revision, "f9972ac22e696a105c482202646979e33e4b5a1e");
const mean = human.centering.mean;
const base = "public/data/model-lab/bge-small/";
const manifest = json(base + "manifest.json");
const shards = manifest.shards.filter(s => s.start < 30_000).map(s => json(base + s.file));
const { vectors, ...index } = hydrateClueShards(manifest, shards, 30_000);
assert.deepEqual(index.clues.map(w => w.toLowerCase()), terms.slice(0, 30_000));
const bgeMeta = json(".cache/treats-study/bge-small.json");
const raw = readFileSync(".cache/treats-study/bge-small.f32");
assert.equal(bgeMeta.inputHash, inputHash);
assert.equal(bgeMeta.model, manifest.model);
assert.equal(sha256(raw), bgeMeta.sha256);
function rows(bytes, n, dim) {
  assert.equal(bytes.length, n * dim * 4);
  return Array.from({ length: n }, (_, i) =>
    new Float32Array(bytes.buffer, bytes.byteOffset + i * dim * 4, dim));
}
const bank = [];
for (const name of readdirSync(dir + "/vectors").filter(f => f.endsWith(".f32"))
  .sort((a, b) => parseInt(a) - parseInt(b))) {
  const [start, end] = name.slice(0, -4).split("-").map(Number);
  assert.equal(start, bank.length);
  bank.push(...rows(readFileSync(dir + "/vectors/" + name), end - start, 768));
}
assert.equal(bank.length, terms.length);
const lookup = new Map(terms.map((word, i) => [word, bank[i]]));
const missing = boardWords.filter(w => !lookup.has(w));
assert(missing.length < 50);
if (missing.length) {
  const words = [terms[0], ...missing];
  const fresh = google
    ? await embedMisses({ ...process.env, TREATS_CLOUD_INFERENCE: provider }, words)
    : rows(execFileSync(".cache/treats-study/env/bin/python", ["-c", [
        "import json, sys, contextlib", "sys.path.insert(0, 'scripts/association-study')",
        "from gemma import embed", "with contextlib.redirect_stdout(sys.stderr):",
        "    rows = embed(json.load(sys.stdin))", "sys.stdout.buffer.write(rows.tobytes())",
      ].join("\n")], { input: JSON.stringify(words), env: { HOME: process.env.HOME,
        PATH: process.env.PATH, HF_HUB_OFFLINE: "1" } }), words.length, 768);
  assert(dot(center(fresh[0], mean), center(bank[0], mean)) > .99);
  missing.forEach((word, i) => lookup.set(word, fresh[i + 1]));
}
env.cacheDir = ".cache/huggingface";
env.allowRemoteModels = false;
const bge = centerEmbeddings([...rows(raw, terms.length, 384).slice(0, 30_000),
  ...await embedTerms(boardWords, { model: manifest.model })], manifest.centering.mean);
const guesser = [...bank.slice(0, 30_000), ...boardWords.map(word => lookup.get(word))]
  .map(row => center(row, mean));
const info = Buffer.from(JSON.stringify({ version: 1, modelId, mean, index,
  boardHash: sha256(JSON.stringify(boardWords)) }));
const header = Buffer.alloc(4 + Math.ceil(info.length / 4) * 4, " ");
header.writeUInt32LE(header.length);
info.copy(header, 4);
const pack = Buffer.concat([header, Buffer.from(vectors.buffer), ...[...bge, ...guesser].map(row =>
  Buffer.from(row.buffer, row.byteOffset, row.byteLength))]);
const digest = sha256(pack);
readPack(pack, modelId, digest);
mkdirSync(".cache/play-packs", { recursive: true });
writeFileSync(".cache/play-packs/" + provider + ".bin", pack);
console.log(provider, pack.length, digest);
