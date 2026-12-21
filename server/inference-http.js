import { assertAnalysisBudget } from "../src/model.js";
import { DEFAULT_BOARD, EXTENDED_WORDS, TEAMS } from "../src/word-data.js";
import { boardForSide, SIDE } from "../src/gameplay.js";
import { PlayLimitError } from "./play-quota.js";

const words = new Set([...EXTENDED_WORDS, ...DEFAULT_BOARD.map(({ word }) => word)]);
const validWords = (list) => Array.isArray(list) && list.length === 25 &&
  list.every((word) => words.has(word)) && new Set(list).size === 25;
const validClues = (list) => Array.isArray(list) && list.length <= 64 &&
  list.every((word) => typeof word === "string" && word.length <= 80 && word.trim());

export function validInferenceRequest(body) {
  if (body?.action === "guess" || body?.action === "bot-guess") {
    return Object.keys(body).length === 3 && validWords(body.words) &&
      validClues(body.clues) && body.clues.length > 0 && body.clues.length <= 32;
  }
  if (body?.action !== "analyze" || !Array.isArray(body.cards) ||
      (body.side !== undefined && body.side !== SIDE.BLUE && body.side !== SIDE.RED) ||
      body.cards.length !== 25 || !validWords(body.cards.map((card) => card?.word)) ||
      !validClues(body.blue) || !validClues(body.red)) return false;
  const { cards } = body;
  if (new Set(cards.map(({ layoutId }) => layoutId)).size !== 25 ||
      !cards.every(({ layoutId, done, team }) => Number.isInteger(layoutId) &&
        layoutId >= 0 && layoutId < 25 && typeof done === "boolean" &&
        TEAMS.some(({ id }) => id === team))) return false;
  try {
    assertAnalysisBudget(cards, 30_000);
    assertAnalysisBudget(boardForSide(cards, SIDE.RED), 30_000);
    return true;
  } catch {
    return false;
  }
}

// Bound outstanding work and keep each response paired with its worker request.
export function inferenceHandler(engine, { modelId, acquire, validate = validInferenceRequest } = {}) {
  let pending = 0;
  let tail = Promise.resolve();
  return async (req, res, quota) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    const fail = (status) => res.writeHead(status).end("{}");
    if (req.method !== "POST" || req.headers["content-type"] !== "application/json" ||
        req.headers["sec-fetch-site"] !== "same-origin") return fail(403);
    if (modelId && req.headers["x-treats-model"] !== modelId) return fail(409);
    if (Number(req.headers["content-length"]) > 32_768) return fail(413);
    if (pending >= 4) return fail(429);
    pending++;
    try {
      const chunks = [];
      let size = 0;
      const input = req.body === undefined ? req : [
        Buffer.isBuffer(req.body) ? req.body : Buffer.from(
          typeof req.body === "string" ? req.body : JSON.stringify(req.body)),
      ];
      for await (const chunk of input) {
        size += chunk.length;
        if (size > 32_768) return fail(413);
        chunks.push(chunk);
      }
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString());
      } catch {
        return fail(400);
      }
      if (!validate(body)) return fail(400);
      const result = tail.then(async () => {
        if (!acquire) return engine.run(body);
        const lease = await acquire(quota);
        if (!lease) return null;
        try {
          return await engine.run(body);
        } finally {
          await lease.release();
        }
      });
      tail = result.then(() => {}, () => {});
      const output = await result;
      if (output === null) return fail(429);
      res.end(JSON.stringify(output));
    } catch (error) {
      if (error instanceof PlayLimitError) {
        res.setHeader("Retry-After", String(error.retryAfter));
        return res.writeHead(429).end(JSON.stringify({ code: "play_rate_limited", period: error.period }));
      }
      fail(503);
    } finally {
      pending--;
    }
  };
}
