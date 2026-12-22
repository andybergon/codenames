// Matched English games. Both arms see identical input vectors and public
// decisions. Only Owner computation and selection are timed. No network I/O.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { env } from "@huggingface/transformers";
import { board, dictionary, modelHash, packHash, prior, release } from "./fixture.mjs";
import { stats, digest, environment, pairedTiming } from "../language-study/precompute/stats.mjs";
import { analyzeEmbeddedBoard, normalizeTerm } from "../../src/model.js";
import { createScoreCache } from "../../src/english-board.js";
import { centerEmbeddings, embedTerms } from "../../src/embeddings.js";
import { modelOption } from "../../src/model-lab.js";
import { buildConceptualGuessCandidates } from "../../src/play/concept-ranking.js";
import { conceptShardForTerm } from "../../src/play/concept-shards.js";
import { boardForSide, remainingCardsForSide, otherSide } from "../../src/gameplay.js";
import { botClueExclusions, evaluateBotClue, chooseBotGuess, createSeededRandom } from "../../src/play/bots.js";
import { DEFAULT_PLAY_BOT_SETTINGS as settings } from "../../src/play/settings.js";
import { GAME_PHASE, PLAYER_ROLE, actorForSeat, createPlayGame, giveClue, guessCard,
  cluesForSide, passTurn, unresolvedIntendedTargetIds } from "../../src/play/game-state.js";
import { CLOUD_MODELS } from "../../src/play/inference-models.js";
import { readPack } from "../../server/play-pack.js";
import { createCloudEngine } from "../../server/cloud-inference.js";
import { loadPartnerEngine, validPartnerRequest } from "../../server/partner-engine.js";

const mode = process.argv[2] ?? "local";
const screen = process.argv.includes("--screen");
const local = mode === "local", mixed = mode === "mixed";
assert.ok(local || mixed || mode === "cloud");
const first = (screen ? 101001 : 111001) + ["local", "cloud", "mixed"].indexOf(mode) * 1000;
const count = screen ? 4 : 64, warmups = 2;
const model = modelOption(settings.modelId);
const times = { released: {}, cached: {} };
const pairs = [], choices = [], completed = [];
let forced = 0, bridges = 0, humanSideTurns = 0;
env.allowRemoteModels = false;
env.cacheDir = resolve(".cache/huggingface");
const index = await dictionary();
if (local) assert.equal(digest(readFileSync(resolve(env.cacheDir, model.model, "onnx/model_quantized.onnx"))), modelHash);
const pack = local ? null : readPack(readFileSync(".cache/play-packs/cloudflare.bin"), CLOUD_MODELS.cloudflare, packHash);
const never = () => { throw Error("Unexpected provider call"); };
const engines = local ? null : {
  released: prior.createCloudEngine(pack, never), cached: createCloudEngine(pack, never),
};
const partners = mixed ? {
  released: await prior.loadPartnerEngine("."), cached: await loadPartnerEngine("."),
} : null;

const concepts = new Map();
function definitions(clue) {
  bridges++;
  const shard = conceptShardForTerm(normalizeTerm(clue));
  const load = name => {
    if (!concepts.has(name)) concepts.set(name,
      Object.entries(JSON.parse(readFileSync("public/data/concepts/" + name + ".json")).entries));
    return concepts.get(name);
  };
  return new Map([...load("board"), ...load(shard)]);
}

// Simulate even the human seat with a public-only guesser. Network, login,
// token accounting, UI pacing and human thinking time are outside the timer.
async function guess(cards, vectors, clue, number) {
  if (local) {
    const candidates = await buildConceptualGuessCandidates({
      cards, boardVectors: vectors, clue, clueNumber: number, centeringMean: index.centering.mean,
      embeddingOptions: model, loadDefinitions: () => definitions(clue),
    });
    return candidates.filter(c => !c.done);
  }
  const [scores] = await engines.released.run({ action: "bot-guess",
    words: cards.map(c => c.word), clues: [clue] });
  return cards.flatMap((c, i) => c.done ? [] :
    [{ layoutId: c.layoutId, similarity: scores[i], rankingScore: scores[i] }]);
}

async function play(i) {
  const id = first + i, warm = i < 0;
  const seat = id % 2 ? "blue" : "red";
  const spec = board(id, mixed || (id & 2) === 0 ? "official" : "extended");
  let game = createPlayGame({ ...spec, botSettings: settings, humanSeat: { side: seat, role: PLAYER_ROLE.OPERATIVE } });
  const vectors = local ? centerEmbeddings(
    await embedTerms(game.cards.map(c => c.word), model), index.centering.mean) : null;
  const cache = createScoreCache();
  const totals = { released: 0, cached: 0 };
  let actions = 0, turns = 0, passes = 0;
  while (game.phase !== GAME_PHASE.COMPLETE && actions++ < 200) {
    const side = game.activeSide;
    const actor = role => actorForSeat(game, side, role);
    const ownRemaining = remainingCardsForSide(game.cards, side);
    const opponentRemaining = remainingCardsForSide(game.cards, otherSide(side));
    const random = () => createSeededRandom([game.seed, game.turnNumber, game.history.length].join(":"));
    if (game.phase === GAME_PHASE.AWAITING_CLUE) {
      const { clueRepeatPolicy, missedTargetTiming, multiTolerance, cluePolicy: policy } = settings;
      const teamClues = cluesForSide(game, side);
      const excludedClues = botClueExclusions(teamClues, clueRepeatPolicy);
      const missedTargetLayoutIds = unresolvedIntendedTargetIds(game, side);
      const oriented = boardForSide(game.cards, side);
      const four = mixed && side === seat;
      const body = four ? { action: "four", excluded: excludedClues, missed: missedTargetLayoutIds,
        cards: oriented.map(({ word, team, layoutId, done }) => ({ word, team, layoutId, done })),
        timing: missedTargetTiming, tolerance: multiTolerance }
        : { action: "analyze", cards: game.cards, side, blue: [], red: [], [side]: excludedClues };
      if (four) assert.ok(validPartnerRequest(body));
      const opts = { language: "en", limit: 6, excludedClues };
      const decisions = {};
      // Counterbalance separately within each deck, seat and turn parity.
      const cachedFirst = (turns + (id >>> 2)) % 2;
      for (const kind of cachedFirst ? ["cached", "released"] : ["released", "cached"]) {
        const start = performance.now();
        if (four) {
          decisions[kind] = partners[kind].run(body);
        } else {
          const analysis = local ? kind === "released"
            ? prior.analyzeEmbeddedBoard(oriented, vectors, index, opts)
            : analyzeEmbeddedBoard(oriented, vectors, index, { ...opts, scoreCache: cache })
            : (await engines[kind].run(body))[side];
          const { selected } = evaluateBotClue({ analysis, ownRemaining, opponentRemaining, policy,
            missedTargetLayoutIds, missedTargetTiming, multiTolerance, teamClues, clueRepeatPolicy,
            random: random(), freshTargetCount: ownRemaining - missedTargetLayoutIds.length });
          decisions[kind] = { analysis, selected };
        }
        const ms = performance.now() - start;
        if (!warm) {
          totals[kind] += ms;
          const phase = turns === 0 ? "opening" : turns === 1 ? "otherSide" : "later";
          for (const key of ["all", phase, four ? "four" : "bge", spec.wordSet]) {
            (times[kind][key] ??= []).push(ms);
          }
        }
      }
      assert.deepStrictEqual(decisions.cached, decisions.released, "Ranking drift " + id + "/" + turns);
      const choice = decisions.released.selected;
      assert.ok(choice, "No suggestion " + id + "/" + turns);
      if (!warm) {
        if (side === seat) humanSideTurns++;
        choices.push([id, turns, choice.clue, choice.number, choice.targets.map(c => c.layoutId)]);
      }
      turns++;
      game = giveClue(game, { clue: choice.clue, number: choice.number,
        actor: actor(PLAYER_ROLE.SPYMASTER), intendedLayoutIds: choice.targets.map(c => c.layoutId) });
      continue;
    }
    const { clue, number, guesses } = game.currentTurn;
    const candidates = await guess(game.cards.map(({ word, layoutId, done }) => ({ word, layoutId, done })),
      vectors, clue, number);
    let layoutId = guesses.length >= number ? null : chooseBotGuess({
      aggression: settings.operativeAggression, candidates, guessesMade: guesses.length,
      clueNumber: number, noise: settings.operativeNoise, ownRemaining, opponentRemaining, random: random(),
    });
    if (layoutId === null && passes >= 2) {
      layoutId = candidates.reduce((a, b) => a.rankingScore >= b.rankingScore ? a : b).layoutId;
      if (!warm) forced++;
    }
    passes = layoutId === null ? passes + 1 : 0;
    const who = actor(PLAYER_ROLE.OPERATIVE);
    game = layoutId === null ? passTurn(game, { actor: who }) : guessCard(game, { layoutId, actor: who });
  }
  assert.equal(game.phase, GAME_PHASE.COMPLETE);
  if (!warm) {
    pairs.push(totals);
    completed.push(turns);
  }
}
for (let i = -warmups; i < count; i++) {
  if (i === 0) bridges = 0;
  await play(i);
  if ((i + 1) % 8 === 0) console.error(mode, i + 1, "of", count, "complete");
}
const results = {};
for (const [kind, buckets] of Object.entries(times)) {
  results[kind] = { perGame: stats(pairs.map(t => t[kind])),
    ...Object.fromEntries(Object.entries(buckets).map(([k, v]) => [k, stats(v)])) };
}
console.log(JSON.stringify({ ...environment, release, mode, first, count, warmups, settings,
  model: local ? modelHash : packHash, turns: stats(completed), decisions: choices.length,
  humanSideTurns, forced, bridges, mismatches: 0, choices: digest(JSON.stringify(choices)),
  paired: pairedTiming(pairs.map(t => t.released), pairs.map(t => t.cached)), results }, null, 2));
