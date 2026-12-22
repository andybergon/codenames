import { vectorizedDots } from "./candidate-dots.js";

// The checks refer to positions in a particular ordered vocabulary. A
// different language, stale shard or unknown prefix keeps the ordinary rules.
export function withEnglishChecks(index, { vocabularyHashes, blockedByWord }, digest) {
  const { clues } = index;
  if (!digest || vocabularyHashes[clues.length] !== digest) return index;
  return { ...index, englishChecks: { clues, blockedByWord } };
}

// These vocabularies have unique, already-normalized entries. A veto by
// any one active word is sufficient, including compounds and inflections.
export function blockedEnglishClues(cards, excluded, clues, blockedByWord) {
  const blocked = new Uint8Array(clues.length);
  for (const { word } of cards) {
    for (const row of blockedByWord.get(word)) {
      if (row >= clues.length) break;
      blocked[row] = 1;
    }
  }
  for (const term of excluded) {
    const row = clues.indexOf(term);
    if (row >= 0) blocked[row] = 1;
  }
  return blocked;
}

// A local caller owns one board's worth of columns. A warm server instance
// can reuse individual public dictionary words across requests. No role,
// layout, reveal, user identifier, clue history or choice enters a slot.
const scores = new WeakMap();
export function createScoreCache({ shared = false } = {}) {
  return { capacity: shared ? 100 : 25 };
}

export function getEnglishBoard(cache, entries, index, { dotRows, boardScores }) {
  const { clues, vectors, dimensions, quantization, englishChecks } = index;
  if (englishChecks?.clues !== clues || entries.length > 25 ||
      dimensions !== 384 || !(vectors instanceof Int8Array) ||
      vectors.length !== clues.length * dimensions || !(quantization?.scale > 0)) return null;
  const { blockedByWord } = englishChecks;
  const active = new Set(entries.map(e => e.word));
  if (active.size !== entries.length || entries.some(e => !blockedByWord.has(e.word))) return null;
  const scale = quantization.scale;
  const stride = cache.capacity === 100 ? 100 : 25;
  let state = scores.get(cache);
  if (!state || state.vectors !== vectors || state.clues !== clues ||
      state.scale !== scale || state.stride !== stride) {
    state = { vectors, clues, scale, stride, columns: new Map(), next: 0,
      words: Array(stride), inputs: Array(stride), candidates: new Float32Array(stride * clues.length) };
    scores.set(cache, state);
  }
  const { columns, inputs, words, candidates } = state;
  const missing = [];
  for (const entry of entries) {
    let col = columns.get(entry.word);
    if (col === undefined) {
      // Never replace a hit still needed later in this same request.
      while (active.has(words[state.next])) state.next = (state.next + 1) % stride;
      col = state.next;
      state.next = (col + 1) % stride;
      columns.delete(words[col]);
      columns.set(entry.word, col);
      words[col] = entry.word;
      inputs[col] = null;
    }
    entry.entryIndex = col;
    // The local encoder can produce slightly different values for a word
    // in a new batch. Check actual centered inputs even on a word hit.
    const old = inputs[col];
    if (!old || !old.every((x, d) => x === entry.vector[d])) {
      missing.push({ vector: entry.vector, col, entryIndex: missing.length });
    }
  }
  if (missing.length) {
    const dot = vectorizedDots(missing, index) ?? dotRows(missing, index);
    for (let i = 0, pos = 0; i < clues.length; i++, pos += stride) {
      const totals = dot(i);
      for (let j = 0; j < missing.length; j++) candidates[pos + missing[j].col] = totals[j] / scale;
    }
    for (const { col, vector } of missing) inputs[col] = vector.slice();
  }
  return {
    candidates, stride, board: boardScores(entries, undefined, stride),
    legal(cards, excluded) {
      const blocked = blockedEnglishClues(cards, excluded, clues, blockedByWord);
      const legal = [];
      for (let i = 0; i < blocked.length; i++) if (!blocked[i]) legal.push(i);
      return legal;
    },
  };
}
