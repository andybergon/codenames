import { ITALIAN_EXTENDED_WORDS } from "./word-data.js";

// Decode once per version even when Train and Play request the same index.
export async function decodeItalianAssociations(bytes, metadata) {
  if (bytes.byteLength !== metadata.bytes) throw new Error("Truncated Italian associations");
  if (globalThis.crypto?.subtle) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const hash = Array.from(digest, v => v.toString(16).padStart(2, "0")).join("");
    if (hash !== metadata.sha256) throw new Error("Italian association digest mismatch");
  }
  const links = readItalianAssociations(JSON.parse(new TextDecoder().decode(bytes)));
  if (links.size !== 30_000) throw new Error("Incomplete Italian association vocabulary");
  return links;
}

// Each row holds the strongest links from a clue to the Italian deck. The
// lower ten bits identify the card. The upper six store hundredths of a point.
export function readItalianAssociations({ version, terms, width, blend, scale, tail, data }) {
  const size = ITALIAN_EXTENDED_WORDS.length;
  if (version !== 1 || !Array.isArray(terms) || ![10_000, 30_000].includes(terms.length) ||
      !terms.every(w => typeof w === "string" && w && w === w.toLowerCase()) ||
      !ITALIAN_EXTENDED_WORDS.every((word, i) => terms[i] === word) ||
      !Number.isInteger(width) || width < 1 || width > 128 ||
      ![blend, tail].every(x => Number.isFinite(x) && x >= 0 && x <= 1) ||
      !Number.isFinite(scale) || scale <= 0 || scale > 2 || typeof data !== "string") {
    throw new Error("Invalid Italian association metadata");
  }
  const ids = new Map(terms.map((w, i) => [w, i]));
  const raw = atob(data);
  const links = new Uint16Array(terms.length * width);
  if (ids.size !== terms.length || raw.length !== links.length * 2) {
    throw new Error("Invalid Italian association table");
  }
  for (let i = 0; i < links.length; i++) {
    links[i] = raw.charCodeAt(2 * i) | (raw.charCodeAt(2 * i + 1) << 8);
    const card = links[i] & 1023;
    if (card >= size || (i % width !== 0 && card <= (links[i - 1] & 1023))) {
      throw new Error("Invalid Italian association column");
    }
  }

  function id(word) {
    return ids.get(word.trim().toLowerCase().normalize("NFC"));
  }

  function score(row, card, direct) {
    // Custom words and clues outside the bank retain the original E5 score.
    if (row === undefined || card === undefined || card >= size) return direct;
    let low = row * width;
    let high = low + width - 1;
    while (low <= high) {
      const mid = (low + high) >>> 1;
      const column = links[mid] & 1023;
      if (column < card) low = mid + 1;
      else if (column > card) high = mid - 1;
      else return scale * ((1 - blend) * direct + blend * ((links[mid] >>> 10) / 100));
    }
    return scale * tail * direct;
  }

  return { id, score, size: terms.length };
}
