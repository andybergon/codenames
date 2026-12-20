import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { env } from "@huggingface/transformers";
import { hydrateClueShards } from "../src/clue-index.js";
import { centerEmbeddings, embedTerms } from "../src/embeddings.js";
import { analyzeEmbeddedBoardPair } from "../src/model.js";
import { PARTNER_VERSION, SERVER_MODEL_ID } from "../src/play/inference-models.js";
export { inferenceHandler, validInferenceRequest } from "./inference-http.js";

// A cloud build can be reused locally. Advertise only mounted handlers.
export function privatePlayPage(html, partner) {
  const capabilities = '<meta name="treats-inference" content="' + SERVER_MODEL_ID + '">' +
    (partner ? '<meta name="treats-partner" content="' + PARTNER_VERSION + '">' : "");
  return html
    .replace(/<meta\b[^>]*\bname=["']treats-(?:inference|partner|google)["'][^>]*>/gi, "")
    .replace("<head>", "<head>" + capabilities);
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
