import { ITALIAN_DOTS } from "./generated/italian-dots.js";

let simd;

// Pack at most 25 cards into 13 f64x2 lanes. Do not reorder additions, use
// relaxed multiply-add or round before applying the spelling and risk rules.
export function vectorizedDots(entries, { dimensions, vectors, clues }) {
  if (dimensions !== 384 || !(vectors instanceof Int8Array) ||
      vectors.length !== clues.length * dimensions || !globalThis.WebAssembly) return null;
  if (simd === undefined) {
    try {
      simd = new WebAssembly.Module(Uint8Array.from(atob(ITALIAN_DOTS), c => c.charCodeAt(0)));
    } catch {
      simd = null; // SIMD unavailable or blocked by browser policy.
    }
  }
  if (!simd) return null;
  let instance;
  try {
    instance = new WebAssembly.Instance(simd);
  } catch {
    return null;
  }
  const { memory, run } = instance.exports;
  const lanes = 26, batch = 128;
  const cards = new Float64Array(memory.buffer, 0, lanes * dimensions);
  const weights = new Int8Array(memory.buffer, cards.byteLength, batch * dimensions);
  const start = cards.byteLength + weights.byteLength;
  const rows = Array.from({ length: batch }, (_, i) =>
    new Float64Array(memory.buffer, start + i * lanes * 8, lanes));
  entries.forEach(({ vector }, col) => {
    for (let d = 0; d < dimensions; d++) cards[d * lanes + col] = vector[d];
  });
  return row => {
    if (row % batch === 0) {
      const slice = vectors.subarray(row * dimensions, (row + batch) * dimensions);
      weights.set(slice);
      run(weights.byteOffset, weights.byteOffset + slice.length, start);
    }
    return rows[row % batch];
  };
}
