import { readFile } from "node:fs/promises";
import { analyzeEmbeddedBoardPair } from "../src/model.js";
import { createResourceAdmission } from "./resource-admission.js";
import { inferenceHandler } from "./inference-http.js";
import { cloudModel, embedMisses } from "./cloud-provider.js";
import { center, dot, readPack } from "./play-pack.js";

export function createCloudEngine(pack, embed) {
  const { index, bge, human, clues, mean } = pack;
  return {
    async run(body) {
      if (body.action === "analyze") {
        return analyzeEmbeddedBoardPair(body.cards, body.cards.map(c => bge.card(c.word)), index, {
          blue: { excludedClues: body.blue, limit: 6, language: "en" },
          red: { excludedClues: body.red, limit: 6, language: "en" },
        });
      }
      const bot = body.action === "bot-guess";
      const bank = bot ? bge : human;
      const cards = body.words.map(bank.card);
      const names = body.clues.map(word => word.toLowerCase());
      const uncached = new Map();
      const missing = [...new Set(names.filter(word => !clues.has(word)))];
      if (missing.length) {
        if (bot) throw Error("Unknown bot clue");
        const control = index.clues[0].toLowerCase();
        const rows = await embed([control, ...missing]);
        // Detect a changed embedding space even when dimensions still match.
        if (dot(center(rows[0], mean), human.clue(control)) < .99) {
          throw Error("Provider does not match Play pack");
        }
        missing.forEach((word, i) => uncached.set(word, center(rows[i + 1], mean)));
      }
      return names.map(word => {
        const clue = uncached.get(word) ?? bank.clue(word);
        return cards.map(card => dot(card, clue));
      });
    },
  };
}

export function cloudHandler(env, {
  load = () => readFile(process.cwd() + "/server/assets/play.bin"),
  admission = () => createResourceAdmission(env.DATABASE_URL),
  fetchImpl = fetch,
} = {}) {
  const modelId = cloudModel(env);
  if (!modelId) return (_, res) => res.writeHead(404, { "Cache-Control": "no-store" }).end();
  let active;
  return inferenceHandler({
    async run(body) {
      active ??= load().then(bytes => createCloudEngine(
        readPack(bytes, modelId, env.TREATS_PACK_SHA256),
        words => embedMisses(env, words, fetchImpl),
      )).catch(error => { active = null; throw error; });
      return (await active).run(body);
    },
  }, { modelId, acquire: quota => admission().acquire("play_inference", 1, quota) });
}
