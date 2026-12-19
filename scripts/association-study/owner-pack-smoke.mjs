// Offline transport checks. Run after the Owner pack builder.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { resolve } from "node:path";
import { mock } from "node:test";
import { openCompactOwner } from "./owner-pack.mjs";

const dir = ".cache/strategy-study/owner-pack";
const source = ".cache/strategy-study/owner";
const info = JSON.parse(fs.readFileSync(resolve(source, "manifest.json")));
const report = JSON.parse(fs.readFileSync("docs/evaluations/association-study/owner-pack.json"));
const sha = file => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
assert.equal(sha(new URL("owner-pack.mjs", import.meta.url)), report.implementation);
assert.equal(sha(resolve(source,"manifest.json")), report.upstream);
assert.equal(sha(resolve(dir,"scores.bin")), report.scoresHash);
const {perCard, table} = report.bytes;
const models = ["gemma", "mini", "gemini", "bge"];
const order = Array.from({length:25}, (_,i) => (399 + 31*i)%400);
const board = order.map(i => info.words[i]);
for (const bad of [[], ["bge", "bge"], ["linked"], new Array(1)]) {
  assert.throws(() => openCompactOwner(".", info, bad), /Unsupported Owner models/);
}
const mismatched = structuredClone(info);
mismatched.tables.bge.temperature *= .5;
assert.throws(() => openCompactOwner(".", mismatched, models), /Mismatched compact Owner/);

const pack = openCompactOwner(".", info, models);
assert.equal(pack.manifestHash, report.manifestHash);
const reads = mock.method(fs, "readSync");
let rows;
try {
  for (const bad of [[], new Array(1), [board[0].toLowerCase()], [board[0], board[0]],
    info.words.slice(0,26), [{word:board[0], team:"friendly"}], {words:board},
    Object.assign([...board], {targets:[0]})]) {
    assert.throws(() => pack.readWords(bad), /unique public Core words/);
  }
  assert.equal(reads.mock.callCount(), 0);
  rows = pack.readWords(board);
  assert.deepEqual([...rows.keys()], board);
  assert.deepEqual(reads.mock.calls.map(c => c.arguments.slice(2)), order.map(i => [0, perCard, i*perCard]));
  pack.readWords(board.slice(1).reverse());
  assert.equal(reads.mock.callCount(),25);
  pack.readWords(board);
  assert.equal(reads.mock.callCount(),26); // The dropped word has been evicted.
  assert.equal(reads.mock.calls.at(-1).arguments.at(-1), order[0]*perCard);
} finally {
  reads.mock.restore();
  pack.close();
}
pack.close();
assert.throws(() => pack.readWords(board), /Closed compact Owner/);
// Check model order, score scaling and the full clue range of one displayed card.
for (const [m,key] of models.entries()) {
  const scores = rows.get(board[0])[m];
  assert.ok(scores instanceof Float32Array && scores.length === 30_000);
  const input = new Float32Array(info.count);
  const fd = fs.openSync(resolve(source,key+".f32"),"r");
  try {
    assert.equal(fs.readSync(fd, input, 0, input.byteLength, order[0]*input.byteLength),input.byteLength);
  } finally { fs.closeSync(fd); }
  const limit = report.banks[key].temperatureScaled.maxAbs;
  assert.ok(input.every((v,i) => Math.abs(Math.fround(v*info.tables[key].temperature)-scores[i]) <= limit));
}

// Use a disposable sparse file with one intact row. Unrequested rows are
// invalid by construction, including the first one following the good row.
const tmp = fs.mkdtempSync(resolve(dir,"smoke-"));
try {
  const scratch = resolve(tmp,dir);
  fs.mkdirSync(scratch, {recursive:true});
  fs.copyFileSync(resolve(dir,"manifest.json"), resolve(scratch,"manifest.json"));
  const file = resolve(scratch,"scores.bin");
  const input = fs.openSync(resolve(dir,"scores.bin"), "r");
  const output = fs.openSync(file, "wx", 0o600);
  try {
    fs.ftruncateSync(output,table);
    const bytes = Buffer.alloc(perCard*2);
    assert.equal(fs.readSync(input,bytes,0,bytes.length,0),bytes.length);
    bytes[bytes.length-1] ^= 1;
    assert.equal(fs.writeSync(output,bytes),bytes.length);
  } finally { fs.closeSync(input); fs.closeSync(output); }
  const r = openCompactOwner(tmp,info,["bge"]);
  try {
    assert.equal(r.readWords([info.words[0]]).get(info.words[0]).length,1);
    assert.throws(() => r.readWords([info.words[1]]), /Corrupt compact Owner row/);
  } finally { r.close(); }
  fs.truncateSync(file,table-1);
  assert.throws(() => openCompactOwner(tmp,info,models), /Invalid compact Owner table size/);
} finally { fs.rmSync(tmp, {recursive:true}); }
console.log("Owner pack identity, public inputs, bounded reads, row checks and score scaling passed.");
