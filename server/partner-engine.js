// The Owner and the public-only guesser use the same frozen implementations
// as the English Core study. The private tables never enter the Vite graph.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createDecisionReader } from "../scripts/association-study/decision-reader.mjs";
import { loadSearch } from "../scripts/association-study/listener-search.mjs";
import { scoreMissedTargetPreference } from "../src/play/bots.js";
import { PLAY_MISSED_TARGET_TIMING } from "../src/play/settings.js";
import { OFFICIAL_WORDS } from "../src/word-data.js";
import { validInferenceRequest } from "./inference-http.js";

const core = new Map(OFFICIAL_WORDS.map((word, i) => [word, i]));
const timings = Object.values(PLAY_MISSED_TARGET_TIMING);
const distinct = (list) => new Set(list).size === list.length;
const index = (i) => Number.isInteger(i) && i >= 0 && i < 25;

export function validPartnerRequest(body) {
  if (body?.action === "interpret") {
    const { words, turns } = body;
    return (
      Object.keys(body).length === 3 &&
      Array.isArray(words) &&
      words.length === 25 &&
      words.every((w) => core.has(w)) &&
      distinct(words) &&
      Array.isArray(turns) &&
      turns.length > 0 &&
      turns.length <= 32 &&
      turns.every(
        (turn) =>
          turn &&
          Object.keys(turn).length === 3 &&
          typeof turn.clue === "string" &&
          turn.clue.trim() &&
          turn.clue.length <= 80 &&
          Number.isInteger(turn.number) &&
          turn.number >= 1 &&
          turn.number <= 9 &&
          Array.isArray(turn.remaining) &&
          turn.remaining.length >= turn.number &&
          turn.remaining.every(index) &&
          distinct(turn.remaining),
      )
    );
  }
  if (body?.action !== "four" || Object.keys(body).length !== 6) return false;
  const { cards, excluded, missed, timing, tolerance } = body;
  if (
    !validInferenceRequest({ action: "analyze", cards, blue: excluded, red: [] }) ||
    !cards.every((c) => Object.keys(c).length === 4 && core.has(c.word))
  )
    return false;
  const own = cards.filter((c) => !c.done && c.team === "friendly");
  return (
    own.length > 0 &&
    own.length <= 9 &&
    cards.some((c) => !c.done && c.team === "enemy") &&
    cards.filter((c) => c.team === "assassin").length === 1 &&
    cards.some((c) => !c.done && c.team === "assassin") &&
    Array.isArray(missed) &&
    distinct(missed) &&
    missed.every((id) => own.some((c) => c.layoutId === id)) &&
    timings.includes(timing) &&
    Number.isFinite(tolerance) &&
    tolerance >= 0 &&
    tolerance <= 20
  );
}

// Follow the study's selection rule, including missed targets and preference
// for multi-card clues. BGE's standard scoring would undo Four's risk scoring.
export function chooseFour(suggestions, { cards, missed, timing, tolerance }) {
  const preference = {
    missedTargetLayoutIds: missed,
    missedTargetTiming: timing,
    freshTargetCount: cards.filter((c) => !c.done && c.team === "friendly").length - missed.length,
  };
  const ranked = suggestions
    .map((suggestion) => ({
      suggestion,
      playScore: 100 * suggestion.utility + scoreMissedTargetPreference(suggestion, preference),
    }))
    .sort((a, b) => b.playScore - a.playScore);
  if (!ranked.length) throw Error("No legal Four clue");
  const best =
    ranked.find((r) => r.suggestion.number >= 2 && r.playScore >= ranked[0].playScore - tolerance) ??
    ranked[0];
  return {
    selection: best === ranked[0] ? "best-score" : "multi-tolerance",
    selected: best.suggestion,
    ranked: ranked.filter((r, i) => i < 4 || r === best),
  };
}

// Pins from guesser-games-protocol.json. Both manifests in turn pin the
// binary payloads. Validate against the live deck, including column order.
const ownerHash = "6b1eadfd693dea37870c7e57fa65eb064da32c3e17aa580378db66f04dcfd2f9";
const decisionHash = "7188e63b62fe6b4289fd035903a926ae8821eab414c87c216728b75974820f71";

async function verified(path, hash) {
  const bytes = await readFile(path);
  if (createHash("sha256").update(bytes).digest("hex") !== hash) {
    throw Error("Partner table digest mismatch");
  }
  return bytes;
}

export async function loadPartnerEngine(root) {
  const dir = resolve(root, ".cache/strategy-study");
  const path = resolve(dir, "mobile/norms");
  await verified(resolve(dir, "owner/manifest.json"), ownerHash);
  const header = JSON.parse(await verified(resolve(path, "decision.json"), decisionHash));
  const lookup = JSON.parse(await verified(resolve(path, "lookup.json"), header.lookup));
  const data = await verified(resolve(path, "decision.bin"), header.hash);
  if (
    data.length !== 400 * 30000 ||
    core.size !== 400 ||
    !lookup.cards.every((w, i) => OFFICIAL_WORDS[i] === w.toUpperCase())
  ) {
    throw Error("Unexpected partner vocabulary");
  }
  const row = (i) => data.subarray(i * 400, (i + 1) * 400);
  const suggest = createDecisionReader(lookup, row, header.thresholds);
  const cueIds = new Map(lookup.clues.map((name, i) => [name, i]));
  const search = await loadSearch(root, "four-legal", lookup.clues);

  function interpret(words, { clue, number, remaining }) {
    const id = cueIds.get(clue.trim().replace(/\s+/gu, " ").toLowerCase());
    // An explicit miss is the only signal that permits the direct provider.
    if (id === undefined) return null;
    const plan = suggest({ clue, number, words: remaining.map((i) => words[i]) });
    // Board-relative weights for review only. The calibrated stopping rule
    // above always uses exactly the words still visible at the turn's start.
    const scores = row(id);
    const values = words.map((w) => scores[core.get(w)]);
    const peak = Math.max(...values);
    return {
      ranking: plan.ranking.map((i) => remaining[i]),
      attempts: plan.attempts,
      confidence: plan.confidence,
      thresholds: header.thresholds,
      scores: values.map((v) => Math.exp((v - peak) / 16)),
    };
  }
  return {
    run(body) {
      if (!validPartnerRequest(body)) throw Error("Invalid partner request");
      if (body.action === "four") {
        return chooseFour(search.analyze(body.cards, body.excluded).suggestions, body);
      }
      return body.turns.map((turn) => interpret(body.words, turn));
    },
  };
}
