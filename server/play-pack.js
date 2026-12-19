import { createHash } from "node:crypto";
import { DEFAULT_BOARD, EXTENDED_WORDS } from "../src/word-data.js";
import { CLOUD_MODELS } from "../src/play/inference-models.js";

export const boardWords = [...new Set([...EXTENDED_WORDS, ...DEFAULT_BOARD.map(c => c.word)]
  .map(word => word.toLowerCase()))];
export const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
export const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
export function unit(row) {
  const length = Math.sqrt(dot(row, row));
  if (!Number.isFinite(length) || !length) throw Error("Invalid vector");
  return Float32Array.from(row, value => value / length);
}
export function center(row, mean) {
  return unit(unit(row).map((v, i) => v - mean[i]));
}

// An aligned JSON header followed by contiguous typed arrays. No executable
// model, training turns, extra benchmark terms or API keys belong in the pack.
export function readPack(bytes, modelId, digest) {
  if (!digest || sha256(bytes) !== digest) throw Error("Incorrect Play pack digest");
  const size = bytes.readUInt32LE(0);
  const info = JSON.parse(bytes.toString("utf8", 4, size));
  const { index, mean } = info;
  if (info.version !== 1 || info.modelId !== modelId || !Object.values(CLOUD_MODELS).includes(modelId) ||
      info.boardHash !== sha256(JSON.stringify(boardWords)) || index.dimensions !== 384 ||
      index.clues.length !== 30_000 || index.frequencies.length !== 30_000 ||
      mean.length !== 768 || !mean.every(Number.isFinite)) throw Error("Incompatible Play pack");
  let offset = size;
  function take(Type, n) {
    const view = new Type(bytes.buffer, bytes.byteOffset + offset, n);
    offset += view.byteLength;
    return view;
  }
  index.vectors = take(Int8Array, 30_000 * 384);
  const clues = new Map(index.clues.map((word, i) => [word.toLowerCase(), i]));
  const cards = new Map(boardWords.map((word, i) => [word, i + 30_000]));
  function bank(dim) {
    const values = take(Float32Array, (30_000 + cards.size) * dim);
    function row(i) {
      if (i === undefined) throw Error("Unknown term");
      return values.subarray(i * dim, (i + 1) * dim);
    }
    return {
      card: word => row(cards.get(word.toLowerCase())),
      clue: word => row(clues.get(word.toLowerCase())),
    };
  }
  const bge = bank(384);
  const human = bank(768);
  if (offset !== bytes.length || clues.size !== 30_000) throw Error("Malformed Play pack");
  return { index, clues, mean, bge, human };
}
