import { LANGUAGE, OFFICIAL_WORDS, WORD_SET } from "../word-data.js";
import { PLAYER_ROLE } from "./game-state.js";
import { isPartnerModel } from "./inference-models.js";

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
  const ranked = candidates
    .map((candidate) => ({ ...candidate, botScore: candidate.similarity }))
    .sort(
      (a, b) =>
        b.botScore - a.botScore ||
        (a.partner.rank < 0 ? Infinity : a.partner.rank) -
          (b.partner.rank < 0 ? Infinity : b.partner.rank),
    );
  const next = ranked.find((c) => c.partner.rank === made);
  const take = made < plan.attempts;
  if (take && !next) throw Error("Inconsistent remaining cards");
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
