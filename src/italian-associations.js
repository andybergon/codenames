import { ITALIAN_EXTENDED_WORDS } from "./word-data.js";

// Keep the decoded sparse links private. A 30k Owner can use these to skip
// binary searches for the many card/clue pairs with no stored association.
const associationTables = new WeakMap();

async function verifyBytes(bytes, metadata) {
  if (bytes.byteLength !== metadata.bytes) throw new Error("Truncated Italian associations");
  if (globalThis.crypto?.subtle) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const hash = Array.from(digest, v => v.toString(16).padStart(2, "0")).join("");
    if (hash !== metadata.sha256) throw new Error("Italian association digest mismatch");
  }
}

export async function decodeItalianAssociations(bytes, metadata, { guesserOnly = false } = {}) {
  await verifyBytes(bytes, metadata);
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
  const { width, scale, blend, tail } = owner;
  const ownerWeights = { width, scale, blend, tail, warnDirect, warnAssociation };
  const result = { ...entries, clueScore, warning, extraVet, ownerWeights };
  associationTables.set(result, { table, ownerTable, tail: guesser.scale * guesser.tail });
  return result;
}

export const ITALIAN_CHECKS = {
  file: "checks-30k-v1.bin", bytes: 138764,
  sha256: "c1e7963a51f154178259626b321c0cac561d540e1b524faf951dd44f8d964396",
  base: "cbac2269cde6ee57ea5dab4955d37d5bee70804f1b5617c724f0d434220b0e3d",
};

// Two sorted lists per card, with lengths and clue indices as little-endian uint16.
export async function decodeItalianChecks(bytes, manifest) {
  if (manifest.associations?.sha256 !== ITALIAN_CHECKS.base) throw Error("Italian vocabulary mismatch");
  await verifyBytes(bytes, ITALIAN_CHECKS);
  const view = ArrayBuffer.isView(bytes)
    ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    : new DataView(bytes);
  let offset = 0;
  function read() {
    const value = view.getUint16(offset, true);
    offset += 2;
    return value;
  }
  function list() {
    const result = new Uint16Array(read());
    for (let i = 0; i < result.length; i++) {
      result[i] = read();
      if (result[i] >= 30_000 || (i && result[i] <= result[i - 1])) throw Error("Invalid Italian check");
    }
    return result;
  }
  const cards = ITALIAN_EXTENDED_WORDS.map(() => ({ blocked: list(), spelling: list() }));
  if (offset !== bytes.byteLength) throw Error("Incomplete Italian checks");
  return cards;
}

// Each extra clue has two consecutive rows, previous then revised. Loading
// the second profile never changes the guesser or the first 10k scores.
export function italianOwnerMetadata(manifest) {
  const { owners, associations } = manifest;
  if (manifest.language !== "it" || owners?.file !== "owners-30k-v1.bin" ||
      !associations || owners.base !== associations.sha256 || owners.bytes !== 1_280_000 ||
      !/^[a-f0-9]{64}$/.test(owners.sha256)) {
    throw new Error("Unsupported Italian Owner profiles");
  }
  return owners;
}

export async function decodeItalianOwners(bytes, manifest) {
  const owners = italianOwnerMetadata(manifest);
  await verifyBytes(bytes, owners);
  const view = ArrayBuffer.isView(bytes)
    ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    : new DataView(bytes);
  return unpackTable(16, 40_000, ITALIAN_EXTENDED_WORDS.length, view.byteLength,
    offset => view.getUint16(offset, true));
}

export function withItalianOwners(index, table, checks) {
  const base = index.italianLinks;
  // The benchmark can request any prefix inside the final shard.
  if (index.clues.length <= 10_000 || index.clues.length > 30_000 ||
      base?.ownerWeights?.width !== table.width || !base.warning) {
    throw new Error("Incomplete Italian 30k index");
  }
  const { warnDirect, warnAssociation } = base.ownerWeights;
  const score = makeScore(base.ownerWeights, table, ITALIAN_EXTENDED_WORDS.length);
  function profile(revised) {
    return {
      ...base,
      clueScore(row, card, direct) {
        return row >= 10_000 && row < base.size
          ? score(2 * (row - 10_000) + Number(revised), card, direct)
          : base.clueScore(row, card, direct);
      },
      warning(row, card, direct, support) {
        if (!(row >= 10_000 && row < base.size)) return base.warning(row, card, direct, support);
        // A weaker revised target link must never conceal an old hazard.
        const previous = revised ? score(2 * (row - 10_000), card, direct) : support;
        return Math.max(support, previous, warnDirect * direct, warnAssociation * base.score(row, card, direct));
      },
    };
  }
  const human = profile(true);
  const bot = profile(false);
  const sparse = associationTables.get(base);
  const accelerated = checks && sparse && index.clues.length === 30_000;
  return {
    ...index, italianLinks: human, italianBotLinks: bot,
    ...(accelerated && { italianBoard: { checks, human, bot, ...sparse, extra: table } }),
    loadedBytes: index.loadedBytes + index.owners.bytes + (accelerated ? ITALIAN_CHECKS.bytes : 0),
  };
}

// Both teams reuse one cached index. Select the view per turn.
export function italianOwnerIndex(index, hasHuman) {
  return !hasHuman && index.italianBotLinks
    ? { ...index, italianLinks: index.italianBotLinks }
    : index;
}

function decodeTable({ width, data }, rows, size) {
  if (!Number.isInteger(width) || width < 1 || width > 128 || typeof data !== "string") {
    throw new Error("Invalid Italian association metadata");
  }
  const raw = atob(data);
  return unpackTable(width, rows, size, raw.length,
    offset => raw.charCodeAt(offset) | (raw.charCodeAt(offset + 1) << 8));
}

function unpackTable(width, rows, size, byteLength, read) {
  const links = new Uint16Array(rows * width);
  if (byteLength !== links.length * 2) {
    throw new Error("Invalid Italian association table");
  }
  for (let i = 0; i < links.length; i++) {
    links[i] = read(2 * i);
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
