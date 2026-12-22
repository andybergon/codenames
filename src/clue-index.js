import { createSingleFlightRetryLoader } from "./load-retry.js";
import { withEnglishChecks } from "./english-board.js";
import {
  decodeItalianAssociations,
  decodeItalianChecks,
  decodeItalianOwners,
  ITALIAN_CHECKS,
  italianOwnerMetadata,
  withItalianOwners,
} from "./italian-associations.js";

const fetchJson = createJsonLoader();

export async function loadShardedClueIndex(
  manifestUrl,
  candidateCount,
  options = {},
) {
  const manifest = await fetchJson(manifestUrl, { ...options, label: "clue manifest" });
  const selectedShards = manifest.shards.filter((shard) => shard.start < candidateCount);
  const extended = manifest.language === "it" && candidateCount > 10_000;
  const english = manifest.vocabulary?.language === "en" && !manifest.language &&
    globalThis.crypto?.subtle ? import("./generated/english-checks.js").catch(() => null) : null;
  const optional = extended && candidateCount === 30_000 && globalThis.crypto?.subtle &&
    manifest.associations?.sha256 === ITALIAN_CHECKS.base
    ? loadItalianChecks(manifest, manifestUrl) : null;
  const [index, owners, ...shardResponses] = await Promise.all([
    withAssociations(manifest, manifestUrl, options),
    extended ? loadItalianOwners(manifest, manifestUrl, options) : null,
    ...selectedShards.map((shard) => fetchJson(
      new URL(shard.file, new URL(manifestUrl, location.origin)).href,
      { ...options, label: "clue shard" },
    )),
  ]);
  const hydrated = hydrateClueShards(index, shardResponses, candidateCount);
  if (english) {
    return Promise.race([prepareEnglishIndex(hydrated, english),
      new Promise(resolve => setTimeout(resolve, 16, hydrated))]);
  }
  // Give the optional file at most one more frame after the required data.
  // A slow origin must never stall offline scoring or trigger a retry notice.
  const checks = optional
    ? await Promise.race([optional, new Promise(resolve => setTimeout(resolve, 16, null))])
    : null;
  return owners ? withItalianOwners(hydrated, owners, checks) : hydrated;
}

export async function prepareEnglishIndex(index, table = import("./generated/english-checks.js")) {
  try {
    const checks = await table;
    if (!checks?.vocabularyHashes[index.clues.length]) return index;
    const bytes = new TextEncoder().encode(JSON.stringify(index.clues));
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    return withEnglishChecks(index, checks, Array.from(digest, b => b.toString(16).padStart(2, "0")).join(""));
  } catch {
    // Keep the original scorer available offline and outside secure contexts.
    return index;
  }
}

// Optional acceleration. An old offline installation, a different vocabulary
// or a failed integrity check must run the full lexical rules instead.
async function loadItalianChecks(manifest, manifestUrl) {
  const url = new URL(ITALIAN_CHECKS.file, new URL(manifestUrl, location.origin));
  url.searchParams.set("v", ITALIAN_CHECKS.sha256);
  return fetchJson(url.href, {
    retry: { maxAttempts: 1 },
    label: "Italian spelling checks",
    decode: async response => decodeItalianChecks(await response.arrayBuffer(), manifest),
  }).catch(() => null);
}

async function loadItalianOwners(manifest, manifestUrl, options) {
  const owners = italianOwnerMetadata(manifest);
  const url = new URL(owners.file, new URL(manifestUrl, location.origin));
  url.searchParams.set("v", owners.sha256);
  return fetchJson(url.href, {
    ...options,
    label: "Italian Owner scores",
    decode: async response => decodeItalianOwners(await response.arrayBuffer(), manifest),
  });
}

export async function loadClueIndexManifest(manifestUrl, options = {}) {
  const manifest = await fetchJson(manifestUrl, { ...options, label: "clue manifest" });
  return withAssociations(manifest, manifestUrl, options);
}

async function withAssociations(manifest, manifestUrl, options) {
  if (!manifest.associations) return manifest;
  const { file, sha256 } = manifest.associations;
  if (manifest.language !== "it" || manifest.wordSet !== "it:extended-v1" ||
      file !== "associations-v1.json" || !/^[a-f0-9]{64}$/.test(sha256)) {
    throw new Error("Unsupported Italian associations");
  }
  const url = new URL(file, new URL(manifestUrl, location.origin));
  url.searchParams.set("v", sha256);
  const italianLinks = await fetchJson(url.href, {
    ...options,
    label: "Italian associations",
    decode: async (response) =>
      decodeItalianAssociations(await response.arrayBuffer(), manifest.associations),
  });
  return { ...manifest, italianLinks };
}

export function createJsonLoader(fetchImplementation = fetch, retryOptions = {}) {
  const loadJson = createSingleFlightRetryLoader(
    async (url, options) => {
      const response = await fetchImplementation(url);
      if (!response.ok) {
        const error = new Error(
          `Could not load ${options.label} (${response.status})`,
        );
        error.status = response.status;
        throw error;
      }
      return options.decode ? options.decode(response) : response.json();
    },
    retryOptions,
  );

  return (url, options = {}) =>
    loadJson(url, {
      ...options,
      onRetry: options.onRetry
        ? (event) => options.onRetry({ ...event, resource: "index" })
        : undefined,
    });
}

export function hydrateClueShards(manifest, shardResponses, candidateCount) {
  for (const shard of shardResponses) {
    if (shard.clues.length !== shard.frequencies.length) {
      throw new Error("Clue index is corrupt: clue and frequency counts differ");
    }
  }
  const clues = shardResponses.flatMap((shard) => shard.clues).slice(0, candidateCount);
  if (manifest.italianLinks && clues.length !== candidateCount) {
    throw new Error("Italian clue shards do not cover the requested vocabulary");
  }
  if (manifest.italianLinks && clues.some((clue, i) => manifest.italianLinks.id(clue) !== i)) {
    throw new Error("Italian associations do not match the clue vocabulary");
  }
  const frequencies = shardResponses.flatMap((shard) => shard.frequencies).slice(0, candidateCount);
  const values = shardResponses.map((shard) => decodeBase64(shard.vectors));
  const vectorLength = clues.length * manifest.dimensions;
  const vectors = new Int8Array(vectorLength);
  let offset = 0;
  for (const value of values) {
    const remaining = vectorLength - offset;
    if (remaining <= 0) break;
    vectors.set(value.subarray(0, remaining), offset);
    offset += Math.min(value.length, remaining);
  }
  if (offset !== vectorLength) {
    throw new Error(`Clue index is corrupt: expected ${vectorLength} values, got ${offset}`);
  }
  return {
    ...manifest,
    clues,
    frequencies,
    vectors,
    loadedBytes: manifest.shards.filter((shard) => shard.start < candidateCount)
      .reduce((total, shard) => total + shard.bytes, manifest.associations?.bytes ?? 0),
  };
}

function decodeBase64(encoded) {
  // Avoid a temporary binary string and a JS loop over every component.
  if (typeof Uint8Array.fromBase64 === "function") {
    const bytes = Uint8Array.fromBase64(encoded);
    return new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  const binary = globalThis.atob(encoded);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new Int8Array(bytes.buffer);
}
