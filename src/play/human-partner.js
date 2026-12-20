import { LANGUAGE, OFFICIAL_WORDS, WORD_SET } from "../word-data.js";
import { PLAYER_ROLE } from "./game-state.js";
import { isPartnerModel } from "./inference-models.js";

// Remember opting out on this device. Never persist an authorization to
// send boards or infer a preference from a received game.
const LOCAL_ONLY = "treats-play-local-only-v1";

export function prefersLocalBots() {
  try {
    return window.localStorage.getItem(LOCAL_ONLY) === "1";
  } catch {
    return false;
  }
}

export function rememberLocalBots(local) {
  try {
    if (local) window.localStorage.setItem(LOCAL_ONLY, "1");
    else window.localStorage.removeItem(LOCAL_ONLY);
  } catch {
    // The in-memory choice still applies when storage is disabled.
  }
}

export function supportsPartner(language, wordSet, cards = []) {
  return (
    language === LANGUAGE.ENGLISH &&
    wordSet === WORD_SET.OFFICIAL &&
    cards.every((card) => OFFICIAL_WORDS.includes(card.word))
  );
}

export function needsFour(game) {
  return (
    isPartnerModel(game.botSettings.modelId) &&
    game.activeSide === game.humanSeat.side &&
    game.humanSeat.role === PLAYER_ROLE.OPERATIVE
  );
}

// Reconstruct the public mask at declaration even after resuming mid-turn.
// Replay provides cards from just before the clue and needs no reconstruction.
export function remainingAtClue(cards, pickedIds = []) {
  const picked = new Set(pickedIds);
  return cards.flatMap(({ layoutId, done }, i) => (!done || picked.has(layoutId) ? [i] : []));
}

// A table score is a relative weight, not a cosine. Respect the fitted
// attempt budget, including an immediate pass and the exact tie break.
export function partnerGuess(candidates, made) {
  const plan = candidates[0]?.partner;
  if (!plan) return null;
  const rank = (c) => (c.partner.rank < 0 ? plan.confidence.length : c.partner.rank);
  const ranked = candidates
    .map((candidate) => ({ ...candidate, botScore: candidate.similarity }))
    .sort((a, b) => b.botScore - a.botScore || rank(a) - rank(b));
  const next = ranked.find((c) => c.partner.rank === made);
  const take = made < plan.attempts;
  if (made > plan.attempts || ranked.some((c) => rank(c) < made) || (take && !next))
    throw Error("Inconsistent remaining cards");
  return {
    layoutId: take ? next.layoutId : null,
    reason: take ? "guess" : made >= plan.confidence.length ? "guess-limit" : "partner-confidence",
    ranked,
    gap: null,
    thresholds: {
      confidence: plan.confidence[made] ?? null,
      minimumConfidence: made === 0 ? plan.thresholds.first : plan.thresholds.later,
    },
  };
}
