// Send an explicit projection. In particular, never attach the shared-game URL,
// hidden teams, intended targets or Owner recommendations to a guess.
async function request(body) {
  const model = globalThis.document?.querySelector('meta[name="treats-inference"]')?.content;
  const response = await fetch("/api/play-inference", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Treats-Model": model ?? "" },
    body: JSON.stringify(body),
    referrerPolicy: "no-referrer",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error("Inference unavailable");
  return response.json();
}

export async function serverAnalysis(cards, blue, red) {
  const result = await request({
    action: "analyze",
    cards: cards.map(({ layoutId, word, team, done }) => ({ layoutId, word, team, done })),
    blue, red,
  });
  if (!Array.isArray(result?.blue?.suggestions) || !Array.isArray(result?.red?.suggestions)) {
    throw new Error("Missing server suggestions");
  }
  return result;
}

export async function serverGuesses(cards, turns, includeRevealed = false) {
  if (turns.some(({ actor }) => actor !== "human" && actor !== "bot")) {
    throw new Error("Unknown clue author");
  }
  const rows = Array(turns.length);
  const words = cards.map(({ word }) => word);
  // The clue author is public. Keep bot-generated clues in the same model
  // space used to select them. Restore chronological order for review.
  for (const actor of ["human", "bot"]) {
    const indices = turns.flatMap((turn, i) => turn.actor === actor ? [i] : []);
    for (let start = 0; start < indices.length; start += 32) {
      const batch = indices.slice(start, start + 32);
      const scores = await request({
        action: actor === "human" ? "guess" : "bot-guess",
        words, clues: batch.map((i) => turns[i].clue),
      });
      if (!Array.isArray(scores) || scores.length !== batch.length) throw new Error("Missing scores");
      scores.forEach((row, j) => {
        if (!Array.isArray(row) || row.length !== cards.length || !row.every(Number.isFinite)) {
          throw new Error("Invalid scores");
        }
        rows[batch[j]] = cards.flatMap(({ layoutId, done }, i) =>
          done && !includeRevealed ? [] : [{ layoutId, similarity: row[i], rankingScore: row[i] }],
        );
      });
    }
  }
  return rows;
}

// Direct similarity does not depend on reveals. Retain one public clue at
// a time and share its pending request with live diagnostics.
export function createTurnGuesser() {
  let current;
  return async (cards, turn, includeRevealed) => {
    const key = JSON.stringify([turn.actor, turn.clue, cards.map(({ layoutId, word }) => [layoutId, word])]);
    if (current?.key !== key) {
      const request = serverGuesses(cards, [turn], true);
      current = { key, request };
      request.catch(() => {
        if (current?.request === request) current = null;
      });
    }
    const [scores] = await current.request;
    return scores.filter((_, i) => includeRevealed || !cards[i].done);
  };
}
