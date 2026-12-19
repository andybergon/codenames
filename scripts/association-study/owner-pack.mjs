// Offline 30k English Core transport. Each fixed-size card row contains four
// min/step/peak float32 headers and four independent uint8 score arrays.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { endianness } from "node:os";
import { resolve } from "node:path";

const MODELS = ["bge", "gemini", "mini", "gemma"];
const CLUES = 30_000, CARDS = 400, PER_MODEL = CLUES + 12, ROW = MODELS.length * PER_MODEL;
const FORMAT = "owner-affine-u8-peak-v1";
const BASE = ".cache/strategy-study";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const SHA256 = /^[a-f0-9]{64}$/;

function validate(info) {
  assert.equal(info.count, CLUES);
  assert.equal(info.words.length, CARDS);
  assert.equal(new Set(info.words).size, CARDS);
  assert.ok(info.words.every(w => typeof w === "string" && w && w === w.toUpperCase()));
  assert.match(info.wordsHash, SHA256);
  for (const model of MODELS) {
    const table = info.tables[model];
    assert.match(table.sha256, SHA256);
    assert.ok(Number.isFinite(table.temperature) && table.temperature > 0);
  }
}

function encode(source, block) {
  // Reserve 255 for the maximum (often a word matched with itself), so a
  // single outlier does not set the resolution of the other associations.
  let low = Infinity, peak = -Infinity, second = -Infinity;
  for (const v of source) {
    low = Math.min(low, v);
    if (v >= peak) {
      second = peak;
      peak = v;
    } else second = Math.max(second, v);
  }
  const step = Math.fround((second-low)/254);
  assert.ok(Number.isFinite(step) && step > 0 && Number.isFinite(peak));
  block.writeFloatLE(low, 0);
  block.writeFloatLE(step, 4);
  block.writeFloatLE(peak, 8);
  for (let j=0; j<CLUES; j++) {
    const value = source[j];
    block[12+j] = value === peak ? 255 : Math.min(254, Math.round((value-low)/step));
  }
}

function decode(block, temperature) {
  const low = block.readFloatLE(0), step = block.readFloatLE(4), peak = block.readFloatLE(8);
  const scores = new Float32Array(CLUES);
  for (let j=0; j<CLUES; j++) {
    const encoded = block[12+j];
    scores[j] = (encoded === 255 ? peak : low + step*encoded) * temperature;
  }
  return scores;
}

// Synchronous reads keep the benchmark analyzer deterministic. Callers treat
// the returned typed arrays as immutable and release previous board maps.
export function openCompactOwner(root, info, models) {
  validate(info);
  if (!Array.isArray(models) || !models.length || models.length > MODELS.length ||
      new Set(models).size !== models.length || ![...models].every(name => MODELS.includes(name))) {
    throw Error("Unsupported Owner models");
  }
  const dir = resolve(root, BASE, "owner-pack");
  const bytes = fs.readFileSync(resolve(dir, "manifest.json"));
  const index = JSON.parse(bytes);
  if (index.format !== FORMAT || index.source !== sha(JSON.stringify(info)) ||
      index.rowBytes !== ROW || index.hashes.length !== CARDS || !index.hashes.every(h => SHA256.test(h))) {
    throw Error("Mismatched compact Owner manifest");
  }
  const ids = new Map(info.words.map((word, i) => [word, i]));
  const specification = models.map(name => ({
    offset: MODELS.indexOf(name) * PER_MODEL, temperature: info.tables[name].temperature,
  }));
  const path = resolve(dir, "scores.bin");
  if (fs.statSync(path).size !== CARDS * ROW) throw Error("Invalid compact Owner table size");
  const scratch = Buffer.alloc(ROW), cache = new Map();
  let fd = fs.openSync(path, "r");
  function readWords(words) {
    if (fd === null) throw Error("Closed compact Owner");
    if (!Array.isArray(words) || !words.length || words.length > 25 || Object.keys(words).length !== words.length ||
        new Set(words).size !== words.length || ![...words].every(w => ids.has(w))) {
      throw Error("Expected 1 to 25 unique public Core words");
    }
    for (const word of cache.keys()) if (!words.includes(word)) cache.delete(word);
    const result = new Map();
    for (const word of words) {
      if (!cache.has(word)) {
        const i = ids.get(word);
        if (fs.readSync(fd, scratch, 0, ROW, i*ROW) !== ROW || sha(scratch) !== index.hashes[i]) {
          throw Error("Corrupt compact Owner row");
        }
        cache.set(word, specification.map(({offset, temperature}) =>
          decode(scratch.subarray(offset, offset+PER_MODEL), temperature)));
      }
      result.set(word, cache.get(word));
    }
    return result;
  }
  function close() {
    cache.clear();
    if (fd !== null) fs.closeSync(fd);
    fd = null;
  }
  return {manifestHash: sha(bytes), readWords, close};
}

function encodeBank(key, data, info) {
  const source = fs.readFileSync(resolve(BASE, "owner", key+".f32"));
  const {sha256, temperature} = info.tables[key];
  assert.equal(source.length, CARDS*CLUES*4);
  assert.equal(sha(source), sha256);
  const input = new Float32Array(source.buffer, source.byteOffset, source.length/4);
  const decoded = createHash("sha256");
  let max = 0, total = 0, maxScaled = 0, totalScaled = 0;
  for (let i=0; i<CARDS; i++) {
    const begin = i*ROW + MODELS.indexOf(key)*PER_MODEL;
    const block = data.subarray(begin, begin + PER_MODEL);
    const row = input.subarray(i*CLUES, (i+1)*CLUES);
    encode(row, block);
    const cosine = decode(block, 1);
    const scaled = decode(block, temperature);
    decoded.update(scaled);
    let worst = 0;
    for (let j=0; j<CLUES; j++) {
      const error = Math.abs(row[j]-cosine[j]);
      const scaledError = Math.abs(Math.fround(row[j]*temperature)-scaled[j]);
      total += error;
      totalScaled += scaledError;
      worst = Math.max(worst, error);
      maxScaled = Math.max(maxScaled, scaledError);
    }
    assert.ok(worst <= block.readFloatLE(4)/2 + 1e-7);
    max = Math.max(max, worst);
  }
  return {source: sha256, decoded: decoded.digest("hex"), entries: input.length,
    cosine: {meanAbs: total/input.length, maxAbs: max},
    temperatureScaled: {meanAbs: totalScaled/input.length, maxAbs: maxScaled}};
}

function verifyAndTime(info, banks) {
  const reader = openCompactOwner(".", info, MODELS);
  const hashes = MODELS.map(() => createHash("sha256"));
  const samples = [], repeat = [];
  try {
    // Visit every word once, then rotate through disjoint 25-card batches.
    for (let i=0; i<CARDS; i+=25) {
      for (const series of reader.readWords(info.words.slice(i,i+25)).values()) {
        series.forEach((v,m) => hashes[m].update(v));
      }
    }
    MODELS.forEach((m,i) => assert.equal(hashes[i].digest("hex"), banks[m].decoded));
    for (let i=0; i<96; i++) {
      const start = i*25 % CARDS;
      const board = info.words.slice(start,start+25);
      const before = performance.now();
      reader.readWords(board);
      const after = performance.now();
      reader.readWords(board);
      samples.push(after-before);
      repeat.push(performance.now()-after);
    }
  } finally { reader.close(); }
  function stats(list) {
    list.sort((a,b) => a-b);
    return {medianMs: list[Math.ceil(list.length/2)-1], p95Ms: list[Math.ceil(list.length*.95)-1]};
  }
  return {samples:samples.length, warmupBoards:CARDS/25, cards:25,
    method:"Node, warm local filesystem. Read, hash and decode four models. No search or network.",
    freshRows:stats(samples), sameRows:stats(repeat)};
}

function build() {
  assert.equal(endianness(),"LE");
  const source = fs.readFileSync(resolve(BASE,"owner/manifest.json"));
  const info = JSON.parse(source);
  validate(info);
  const data = Buffer.alloc(CARDS * ROW);
  const banks = Object.fromEntries(MODELS.map(key => [key, encodeBank(key, data, info)]));
  const hashes = info.words.map((_,i) => sha(data.subarray(i*ROW,(i+1)*ROW)));
  const manifest = Buffer.from(JSON.stringify({format:FORMAT, source:sha(JSON.stringify(info)), rowBytes:ROW, hashes}));
  const dir = resolve(BASE, "owner-pack");
  fs.mkdirSync(dir, {recursive:true});
  for (const [file, bytes] of [["scores.bin",data],["manifest.json",manifest]]) {
    const target = resolve(dir,file), temp = target+"."+process.pid;
    fs.writeFileSync(temp, bytes, {flag:"wx", mode:0o600});
    fs.renameSync(temp,target);
  }
  const report = {format:FORMAT, cards:CARDS, clues:CLUES, models:MODELS, node:process.version,
    implementation:sha(fs.readFileSync(new URL(import.meta.url))), upstream:sha(source),
    manifestHash:sha(manifest), scoresHash:sha(data), banks,
    bytes:{source:CARDS*CLUES*4*MODELS.length, table:data.length, manifest:manifest.length,
      perCard:ROW, per25Cards:25*ROW, decoded25Cards:25*CLUES*4*MODELS.length},
    timings:verifyAndTime(info,banks)};
  fs.writeFileSync("docs/evaluations/association-study/owner-pack.json", JSON.stringify(report,null,2)+"\n");
  console.log(report.bytes, report.timings);
}

if (import.meta.main) build();
