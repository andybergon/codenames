import { ITALIAN_EXTENDED_WORDS } from "./word-data.js";

// Decode once per version even when Train and Play request the same index.
export async function decodeItalianAssociations(bytes, metadata, { guesserOnly = false } = {}) {
  if (bytes.byteLength !== metadata.bytes) throw new Error("Truncated Italian associations");
  if (globalThis.crypto?.subtle) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const hash = Array.from(digest, v => v.toString(16).padStart(2, "0")).join("");
    if (hash !== metadata.sha256) throw new Error("Italian association digest mismatch");
  }
  const links = readItalianAssociations(JSON.parse(new TextDecoder().decode(bytes)));
  if (links.size !== 30_000 || (!guesserOnly && (!links.clueScore || !links.warning))) {
    throw new Error("Incomplete Italian association table");
  }
  return links;
}

// Each row holds the strongest links from a clue to the Italian deck. The
// lower ten bits identify the card. The upper six store hundredths of a point.
export function readItalianAssociations({ version, terms, owner, ...guesser }) {
  const size = ITALIAN_EXTENDED_WORDS.length;
  if (version !== 1 || !Array.isArray(terms) || ![10_000, 30_000].includes(terms.length) ||
      !terms.every(w => typeof w === "string" && w && w === w.toLowerCase()) ||
      !ITALIAN_EXTENDED_WORDS.every((word, i) => terms[i] === word)) {
    throw new Error("Invalid Italian association metadata");
  }
  const ids = new Map(terms.map((w, i) => [w, i]));
  if (ids.size !== terms.length) throw new Error("Duplicate Italian association word");
  const id = (word) => ids.get(word.trim().toLowerCase().normalize("NFC"));
  const table = decodeTable(guesser, terms.length, size);
  const score = makeScore(guesser, table, size);
  const entries = { id, score, size: terms.length };
  if (owner === undefined) return entries;
  if (!owner || typeof owner !== "object" || Array.isArray(owner)) {
    throw new Error("Invalid Italian clue metadata");
  }
  const ownerTable = owner.data === undefined ? table : decodeTable(owner, 10_000, size);
  const clueScore = makeScore(owner, ownerTable, size);
  const { warnDirect = 0, warnAssociation = 0, extraVet = 0 } = owner;
  if (![warnDirect, warnAssociation, extraVet].every(x => Number.isFinite(x) && x >= 0 && x <= 2)) {
    throw new Error("Invalid Italian hazard weights");
  }
  const warning = warnDirect || warnAssociation
    ? (row, card, direct, support) => {
        if (row === undefined || row >= ownerTable.rows || card === undefined || card >= size) return direct;
        return Math.max(support, direct * warnDirect, score(row, card, direct) * warnAssociation);
      }
    : null;
  return { ...entries, clueScore, warning, extraVet };
}

function decodeTable({ width, data }, rows, size) {
  if (!Number.isInteger(width) || width < 1 || width > 128 || typeof data !== "string") {
    throw new Error("Invalid Italian association metadata");
  }
  const raw = atob(data);
  const links = new Uint16Array(rows * width);
  if (raw.length !== links.length * 2) {
    throw new Error("Invalid Italian association table");
  }
  for (let i = 0; i < links.length; i++) {
    links[i] = raw.charCodeAt(2 * i) | (raw.charCodeAt(2 * i + 1) << 8);
    const card = links[i] & 1023;
    if (card >= size || (i % width !== 0 && card <= (links[i - 1] & 1023))) {
      throw new Error("Invalid Italian association column");
    }
  }

  return { width, links, rows };
}

function makeScore({ blend, scale, tail }, { width, links, rows }, size) {
  if (![blend, tail].every(x => Number.isFinite(x) && x >= 0 && x <= 1) ||
      !Number.isFinite(scale) || scale <= 0 || scale > 2) {
    throw new Error("Invalid Italian association metadata");
  }
  return function score(row, card, direct) {
    // Custom words and clues outside the bank retain the original E5 score.
    if (row === undefined || row >= rows || card === undefined || card >= size) return direct;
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
  };
}
