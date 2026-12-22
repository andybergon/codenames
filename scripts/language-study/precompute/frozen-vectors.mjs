// Exploration only. Freeze the 800 card vectors. These can
// change the chosen clue and must never silently replace the live E5 batch.
export function cardVectors(index, cards, packed, limit = 800) {
  const { dimensions, vectors, quantization: { scale } } = index;
  return cards.map(c => {
    const id = index.italianLinks.id(c.word);
    if (!(id >= 0 && id < limit)) throw Error("Outside the precomputed experiment");
    const start = id * dimensions, end = start + dimensions;
    if (packed instanceof Float32Array) return packed.subarray(start, end);
    if (packed instanceof Int8Array) {
      const weights = packed.subarray(start, end);
      const norm = Math.sqrt(weights.reduce((s, x) => s + x*x, 0));
      return Float32Array.from(weights, x => x / norm);
    }
    const v = Float32Array.from(vectors.subarray(start, end), x => x / scale);
    const length = Math.sqrt(v.reduce((sum, x) => sum + x*x, 0));
    for (let j = 0; j < dimensions; j++) v[j] /= length;
    return v;
  });
}
