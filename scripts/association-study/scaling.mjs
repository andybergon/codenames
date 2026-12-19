import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { env } from "@huggingface/transformers";
import { embedTerms, centerEmbeddings } from "../../src/embeddings.js";
import { hydrateClueShards } from "../../src/clue-index.js";
import {
  createGeneratedBoardState,
  BOARD_ORDER,
} from "../../src/board-share.js";
import { WORD_SET } from "../../src/word-data.js";
import * as curr from "../../src/model.js";
env.cacheDir = ".cache/huggingface";
env.allowRemoteModels = false;
const dir = "public/data/model-lab/bge-small/";
const read = (f) => JSON.parse(readFileSync(dir + f));
const manifest = read("manifest.json");
const boards = [];
for (let i = 0; i < 22; i++) {
  const seed = Buffer.alloc(8);
  seed.write("CODE");
  seed.writeUInt32BE(i + 1, 4);
  const state = createGeneratedBoardState(
    seed.toString("base64url"),
    BOARD_ORDER.RANDOM,
    WORD_SET.OFFICIAL,
    "en",
  );
  const board = state.cards.sort(
    (a, b) =>
      state.randomLayoutOrder.indexOf(a.layoutId) -
      state.randomLayoutOrder.indexOf(b.layoutId),
  );
  const vectors = centerEmbeddings(
    await embedTerms(
      board.map((x) => x.word),
      { model: manifest.model },
    ),
    manifest.centering.mean,
  );
  boards.push({ board, vectors });
}
const options = {
  blue: { language: "en", limit: 6 },
  red: { language: "en", limit: 6 },
};
const tiers = [3000, 10000, 30000, 100000].map((candidateCount) => ({
  candidateCount,
  samples: [],
  index: hydrateClueShards(
    manifest,
    manifest.shards
      .filter((s) => s.start < candidateCount)
      .map((s) => read(s.file)),
    candidateCount,
  ),
}));
for (const [i, { board, vectors }] of boards.entries()) {
  for (let j = 0; j < tiers.length; j++) {
    const tier = tiers[(i + j) % tiers.length];
    const start = performance.now();
    const result = curr.analyzeEmbeddedBoardPair(
      board,
      vectors,
      tier.index,
      options,
    );
    curr.calculateBoardMetrics(result.blue, result.red);
    const elapsed = performance.now() - start;
    assert.equal(tier.index.clues.length, tier.candidateCount);
    if (i >= 2) tier.samples.push(+elapsed.toFixed(2));
  }
}
const results = tiers.map(({ candidateCount, samples }) => {
  const t = [...samples].sort((a, b) => a - b);
  return {
    candidateCount,
    medianMs: +((t[9] + t[10]) / 2).toFixed(2),
    p95Ms: t[18],
    samples,
  };
});
writeFileSync(
  "docs/evaluations/association-study/scaling.json",
  JSON.stringify(results, null, 2) + "\n",
);
console.table(results.map(({ samples, ...row }) => row));
