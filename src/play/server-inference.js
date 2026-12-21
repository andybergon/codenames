import { partnerModel } from "./inference-models.js";

export class PlayQuotaError extends Error {
  constructor(period) {
    super("Play request limit reached");
    this.period = ["minute", "hour", "day"].includes(period) ? period : "busy";
  }
}

// Send an explicit projection. In particular, never attach the shared-game URL,
// hidden teams, intended targets or Owner recommendations to a guess.
async function request(body, partner = false) {
  const provider = globalThis.document?.querySelector('meta[name="treats-inference"]')?.content;
  const model = partner ? partnerModel(provider) : provider;
  const response = await fetch(partner ? "/api/play-partner" : "/api/play-inference", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Treats-Model": model ?? "" },
    body: JSON.stringify(body),
    referrerPolicy: "no-referrer",
    credentials: globalThis.document?.querySelector('meta[name="treats-google"]')
      ? "same-origin" : "omit",
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status === 401) globalThis.window?.dispatchEvent(new Event("treats-session-ended"));
  if (response.status === 429) {
    const details = await response.json().catch(() => null);
    if (details?.code === "play_rate_limited") throw new PlayQuotaError(details.period);
  }
  if (!response.ok) throw new Error("Inference unavailable");
  return response.json();
}

export async function serverAnalysis(cards, side, excluded) {
  const result = await request({
    action: "analyze",
    cards: cards.map(({ layoutId, word, team, done }) => ({ layoutId, word, team, done })),
    side,
    blue: side === "blue" ? excluded : [],
    red: side === "red" ? excluded : [],
  });
  if (!Array.isArray(result?.[side]?.suggestions)) {
    throw new Error("Missing server suggestions");
  }
  return result[side];
}

export async function serverFour(cards, excluded, missed, settings) {
  const decision = await request(
    {
      action: "four",
      cards: cards.map(({ layoutId, word, team, done }) => ({ layoutId, word, team, done })),
      excluded,
      missed,
      timing: settings.missedTargetTiming,
      tolerance: settings.multiTolerance,
    },
    true,
  );
  const selected = decision?.selected;
  if (
    !Array.isArray(decision?.ranked) ||
    !selected?.clue ||
    !Number.isInteger(selected.number) ||
    selected.number < 1 ||
    selected.number > 4 ||
    selected.targets?.length !== selected.number ||
    new Set(selected.targets.map((t) => t.layoutId)).size !== selected.number ||
    !selected.targets.every((t) =>
      cards.some(
        (c) => c.layoutId === t.layoutId && c.word === t.word && !c.done && c.team === "friendly",
      ),
    )
  ) {
    throw new Error("Invalid Four decision");
  }
  return { suggestions: [selected], fourDecision: decision };
}

function validatePlan(plan, { number, remaining }) {
  const unit = (n) => Number.isFinite(n) && n >= 0 && n <= 1;
  if (
    !Array.isArray(plan?.ranking) ||
    new Set(plan.ranking).size !== number ||
    plan.ranking.length !== number ||
    !plan.ranking.every((i) => remaining.includes(i)) ||
    !Array.isArray(plan.confidence) ||
    plan.confidence.length !== number ||
    !plan.confidence.every(unit) ||
    !Number.isInteger(plan.attempts) ||
    plan.attempts < 0 ||
    plan.attempts > number ||
    !unit(plan.thresholds?.first) ||
    !unit(plan.thresholds?.later) ||
    !Array.isArray(plan.scores) ||
    plan.scores.length !== 25 ||
    !plan.scores.every(unit)
  ) {
    throw new Error("Invalid partner decision");
  }
}

async function partnerGuesses(words, turns) {
  const queries = turns.map(({ clue, number, remaining }) => ({ clue, number, remaining }));
  const plans = await request({ action: "interpret", words, turns: queries }, true);
  if (!Array.isArray(plans) || plans.length !== queries.length) throw new Error("Missing decisions");
  const misses = [];
  plans.forEach((plan, i) => {
    if (plan === null) misses.push(i);
    else validatePlan(plan, queries[i]);
  });
  if (!misses.length) return plans;
  const scores = await request({ action: "guess", words, clues: misses.map((i) => queries[i].clue) });
  if (!Array.isArray(scores) || scores.length !== misses.length)
    throw new Error("Missing fallback scores");
  misses.forEach((i, j) => {
    plans[i] = { scores: scores[j], fallback: true };
  });
  return plans;
}

export async function serverGuesses(cards, turns, includeRevealed = false, partner = false) {
  if (turns.some(({ actor }) => actor !== "human" && actor !== "bot")) {
    throw new Error("Unknown clue author");
  }
  const rows = Array(turns.length);
  const words = cards.map(({ word }) => word);
  // The clue author is public. Keep bot-generated clues in the same model
  // space used to select them. Restore chronological order for review.
  for (const actor of ["human", "bot"]) {
    const indices = turns.flatMap((turn, i) => (turn.actor === actor ? [i] : []));
    for (let start = 0; start < indices.length; start += 32) {
      const batch = indices.slice(start, start + 32);
      const plans =
        actor === "human" && partner
          ? await partnerGuesses(
              words,
              batch.map((i) => turns[i]),
            )
          : null;
      const scores = plans
        ? plans.map((plan) => plan.scores)
        : await request({
            action: actor === "human" ? "guess" : "bot-guess",
            words,
            clues: batch.map((i) => turns[i].clue),
          });
      if (!Array.isArray(scores) || scores.length !== batch.length) throw new Error("Missing scores");
      scores.forEach((row, j) => {
        if (!Array.isArray(row) || row.length !== cards.length || !row.every(Number.isFinite)) {
          throw new Error("Invalid scores");
        }
        const plan = plans?.[j];
        rows[batch[j]] = cards.flatMap(({ layoutId, done }, i) => {
          if (done && !includeRevealed) return [];
          const entry = { layoutId, similarity: row[i], rankingScore: row[i] };
          if (plan?.fallback) entry.fallback = true;
          else if (plan)
            entry.partner = {
              rank: plan.ranking.indexOf(i),
              attempts: plan.attempts,
              confidence: plan.confidence,
              thresholds: plan.thresholds,
            };
          return [entry];
        });
      });
    }
  }
  return rows;
}

// The calibrated plan is fixed at the start of the clue. A reveal cannot
// turn a pass into an extra guess. Share the request with live diagnostics.
export function createTurnGuesser() {
  let current;
  return async (cards, turn, includeRevealed, partner = false) => {
    const key = JSON.stringify([
      turn.actor,
      turn.clue,
      partner,
      partner && turn.number,
      partner && turn.remaining,
      cards.map(({ layoutId, word }) => [layoutId, word]),
    ]);
    if (current?.key !== key) {
      const request = serverGuesses(cards, [turn], true, partner);
      current = { key, request };
      request.catch(() => {
        if (current?.request === request) current = null;
      });
    }
    const [scores] = await current.request;
    return scores.filter((_, i) => includeRevealed || !cards[i].done);
  };
}
