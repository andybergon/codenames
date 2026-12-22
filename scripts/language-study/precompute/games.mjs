// Matched replays, with actual local E5 embeddings and no external requests.
// The simulator occupies the human seat too. We measure Owner time, not wins.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { env } from "@huggingface/transformers";
import { prior, release } from "./release.mjs";
import { stats, digest, environment, pairedTiming } from "./stats.mjs";
import { human, bots, vectors as canonical } from "./fixture.mjs";
import { makeBoard, settings } from "../italian-runtime.mjs";
import { embedTerms, centerEmbeddings } from "../../../src/embeddings.js";
import { modelOption } from "../../../src/model-lab.js";
import { analyzeEmbeddedBoard } from "../../../src/model.js";
import { createItalianBoardCache } from "../../../src/italian-board.js";
import { buildConceptualGuessCandidates } from "../../../src/play/concept-ranking.js";
import { playBoth } from "./simulate.mjs";

env.allowRemoteModels = false;
env.cacheDir = resolve(".cache/huggingface");
const model = modelOption(settings.modelId);
const first = 91001, count = 64;
const runs = [], events = [];
const times = { released: {}, cached: {} };
const boardTimes = [];
let fallback = 0, forced = 0, differentCardVectors = 0, differentCanonicalPicks = 0;

async function play(seedId, warmup) {
  const { seed, cards } = makeBoard(seedId);
  const vectors = centerEmbeddings(await embedTerms(cards.map(c => c.word), model), human.centering.mean);
  const explicit = canonical(cards);
  const same = (v, i) => v.every((x, j) => x === explicit[i][j]);
  if (!warmup) differentCardVectors += vectors.filter((v, i) => !same(v, i)).length;
  const seat = seedId % 2 ? "blue" : "red";
  const cache = createItalianBoardCache(), comparison = createItalianBoardCache();
  const totals = { released: 0, cached: 0 };
  const completed = await playBoth({
    cards, seed, seat,
    owner({ turns, oriented, index, options, pick }) {
      const results = {};
      for (const kind of (turns + seedId) % 2 ? ["released", "cached"] : ["cached", "released"]) {
        const t = performance.now();
        const analysis = kind === "released"
          ? prior.analyzeEmbeddedBoard(oriented, vectors, index, options)
          : analyzeEmbeddedBoard(oriented, vectors, index, { ...options, italianCache: cache });
        const choice = pick(analysis);
        const elapsed = performance.now() - t;
        results[kind] = { analysis, choice };
        if (warmup) continue;
        totals[kind] += elapsed;
        const key = turns === 0 ? "opening" : turns === 1 ? "otherSide" : "later";
        const role = index === human ? "human" : "pair";
        for (const bucket of [key, "all", role, turns ? "repeat" + role : "opening" + role]) {
          (times[kind][bucket] ??= []).push(elapsed);
        }
      }
      assert.deepStrictEqual(results.cached, results.released, "Ranking drift on " + seedId + "/" + turns);
      const { choice, analysis } = results.released;
      assert.ok(choice);
      const stamp = c => [c.clue, c.number, ...c.targets.map(t => t.layoutId)].join("|");
      if (!warmup) {
        if (choice === analysis.botFallback) fallback++;
        // Separate drift check. Freezing the card embeddings is a different experiment.
        const alternative = pick(analyzeEmbeddedBoard(oriented, explicit, index,
          { ...options, italianCache: comparison }));
        if (stamp(choice) !== stamp(alternative)) differentCanonicalPicks++;
        events.push([seedId, turns, stamp(choice)]);
      }
      return choice;
    },
    async guess({ cards, clue, number }) {
      const candidates = await buildConceptualGuessCandidates({
        cards, boardVectors: vectors, clue, clueNumber: number, italianLinks: human.italianLinks,
        embeddingOptions: model, centeringMean: human.centering.mean,
      });
      return { candidates: candidates.filter(c => !c.done) };
    },
  });
  if (!warmup) {
    forced += completed.forced;
    runs.push(completed.turns);
    boardTimes.push(totals);
  }
}
for (let i = -2; i < count; i++) {
  await play(first + i, i < 0);
  if ((i + 1) % 8 === 0) console.error("Replay", i + 1, "of", count, "complete");
}
const results = {};
for (const [kind, buckets] of Object.entries(times)) {
  results[kind] = { perGame: stats(boardTimes.map(t => t[kind])),
    ...Object.fromEntries(Object.entries(buckets).map(([k, v]) => [k, stats(v)])) };
}
console.log(JSON.stringify({ ...environment, release, first, count, warmup: 2, turns: stats(runs),
  decisions: events.length, rankingMismatches: 0, forced, fallback, hash: digest(JSON.stringify(events)),
  perGame: pairedTiming(boardTimes.map(t => t.released), boardTimes.map(t => t.cached)),
  differentCardVectors, cardInstances: count * 25, differentCanonicalPicks, results }, null, 2));
