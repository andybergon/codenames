import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { env } from "@huggingface/transformers";
import { hydrateClueShards } from "../src/clue-index.js";
import { centerEmbeddings, embedTerms } from "../src/embeddings.js";
import { analyzeEmbeddedBoardPair, assertAnalysisBudget } from "../src/model.js";
import { DEFAULT_BOARD, EXTENDED_WORDS, TEAMS } from "../src/word-data.js";
import { boardForSide, SIDE } from "../src/gameplay.js";

const words = new Set([...EXTENDED_WORDS, ...DEFAULT_BOARD.map(({ word }) => word)]);
const validWords = (list) => Array.isArray(list) && list.length === 25 &&
  list.every((word) => words.has(word)) && new Set(list).size === 25;
const validClues = (list) => Array.isArray(list) && list.length <= 64 &&
  list.every((word) => typeof word === "string" && word.length <= 80 && word.trim());

export function validInferenceRequest(body) {
  if (body?.action === "guess" || body?.action === "bot-guess") {
    return Object.keys(body).length === 3 && validWords(body.words) &&
      validClues(body.clues) && body.clues.length > 0;
  }
  if (body?.action !== "analyze" || !Array.isArray(body.cards) ||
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

async function openGuesser() {
  const child = spawn(".cache/treats-study/env/bin/python", ["server/gemma-guess.py"], {
    stdio: ["pipe", "pipe", "inherit"],
    env: { PATH: process.env.PATH, HOME: process.env.HOME, HF_HUB_OFFLINE: "1" },
  });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  child.on("error", () => child.stdout.destroy());
  child.stdin.on("error", () => child.kill());
  async function next() {
    const timer = setTimeout(() => child.kill("SIGKILL"), 45_000);
    try {
      const { value, done } = await lines.next();
      if (done) throw new Error("Gemma worker unavailable");
      return JSON.parse(value);
    } finally {
      clearTimeout(timer);
    }
  }
  if (await next() !== "ready") throw new Error("Gemma failed to initialize");
  return {
    close: () => child.stdin.end(),
    async guess(words, clues) {
      child.stdin.write(JSON.stringify({ words, clues }) + "\n");
      return next();
    },
  };
}

export async function createInference() {
  env.cacheDir = ".cache/huggingface";
  env.allowRemoteModels = false;
  const load = async (file) =>
    JSON.parse(await readFile(`public/data/model-lab/bge-small/${file}`, "utf8"));
  const manifest = await load("manifest.json");
  const shards = await Promise.all(manifest.shards.filter(({ start }) => start < 30_000)
    .map(({ file }) => load(file)));
  const index = hydrateClueShards(manifest, shards, 30_000);
  const embed = (terms) => embedTerms(terms, { model: manifest.model });
  await embed(["moon"]);
  const vocabulary = new Set(index.clues.map((clue) => clue.toLowerCase()));
  let worker = await openGuesser();
  return {
    close: () => worker?.close(),
    async run(body) {
      if (body.action === "guess") {
        try {
          worker ??= await openGuesser();
          return await worker.guess(body.words, body.clues);
        } catch (error) {
          worker?.close();
          worker = null;
          throw error;
        }
      }
      if (body.action === "bot-guess") {
        if (!body.clues.every((clue) => vocabulary.has(clue.toLowerCase()))) {
          throw new Error("Unrecognized bot clue");
        }
        const cards = centerEmbeddings(await embed(body.words), index.centering.mean);
        const clues = centerEmbeddings(await embed(body.clues), index.centering.mean);
        return clues.map((clue) => cards.map((card) =>
          card.reduce((sum, component, i) => sum + component * clue[i], 0)));
      }
      const vectors = centerEmbeddings(
        await embed(body.cards.map(({ word }) => word)), index.centering.mean,
      );
      return analyzeEmbeddedBoardPair(body.cards, vectors, index, {
        blue: { excludedClues: body.blue, limit: 6, language: "en" },
        red: { excludedClues: body.red, limit: 6, language: "en" },
      });
    },
  };
}

// Bound outstanding work and keep each response paired with its worker request.
export function inferenceHandler(engine) {
  let pending = 0;
  let tail = Promise.resolve();
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    const fail = (status) => res.writeHead(status).end("{}");
    if (req.method !== "POST" || req.headers["content-type"] !== "application/json" ||
        req.headers["sec-fetch-site"] !== "same-origin") return fail(403);
    if (pending >= 4) return fail(429);
    pending++;
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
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
      if (!validInferenceRequest(body)) return fail(400);
      const result = tail.then(() => engine.run(body));
      tail = result.then(() => {}, () => {});
      res.end(JSON.stringify(await result));
    } catch {
      fail(503);
    } finally {
      pending--;
    }
  };
}
