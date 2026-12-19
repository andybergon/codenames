// Freeze both sides of each development opening before evaluating listeners.
import { readFile, writeFile } from "node:fs/promises";
import { env } from "@huggingface/transformers";
import { BOARD_ORDER, createGeneratedBoardState } from "../../src/board-share.js";
import { hydrateClueShards } from "../../src/clue-index.js";
import { centerEmbeddings, embedTerms } from "../../src/embeddings.js";
import { SIDE, boardForSide } from "../../src/gameplay.js";
import { analyzeEmbeddedBoard } from "../../src/model.js";
import { evaluateBotClue, PLAY_CLUE_POLICY } from "../../src/play/bots.js";
import { LANGUAGE, WORD_SET, getWordsForSet } from "../../src/word-data.js";

const cache = ".cache/treats-study";
const json = async file => JSON.parse(await readFile(file, "utf8"));
env.cacheDir = ".cache/huggingface";
const owner = process.argv[2];
if (!["bge-small", "gemma2"].includes(owner)) throw Error("Unknown owner");
const gemma = owner === "gemma2";
const dir = gemma ? ".cache/embedding-experiments/gemma2/index/" : "public/data/model-lab/bge-small/";
const manifest = await json(dir + "manifest.json");
const shards = await Promise.all(manifest.shards.filter(x => x.start < 30000).map(x => json(dir + x.file)));
const index = hydrateClueShards(manifest, shards, 30000);
const similarityCalibration = gemma ? (await json(cache + "/gemma2-scale.json")).transform : {scale:1, offset:0};
const byWord = new Map();
if (gemma) {
  const { words, dimensions, quantization, vectors } = await json(dir + manifest.boardVectors.file);
  const bytes = Int8Array.from(Buffer.from(vectors, "base64"));
  words.forEach((word, i) => byWord.set(word, Float32Array.from(
    bytes.subarray(i*dimensions, (i+1)*dimensions), x => x / quantization.scale)));
} else {
  const words = getWordsForSet(WORD_SET.OFFICIAL, LANGUAGE.ENGLISH);
  const vectors = centerEmbeddings(await embedTerms(words, {model:manifest.model}), index.centering.mean);
  words.forEach((word,i) => byWord.set(word, vectors[i]));
}
const results = [];
for (let board = 120; board < 248; board++) {
  const seed = Buffer.alloc(8);
  seed.write("CODE");
  seed.writeUInt32BE(board+1, 4);
  const state = createGeneratedBoardState(seed.toString("base64url"), BOARD_ORDER.RANDOM, WORD_SET.OFFICIAL, LANGUAGE.ENGLISH);
  const order = state.randomLayoutOrder;
  const cards = [...state.cards].sort((a,b) => order.indexOf(a.layoutId)-order.indexOf(b.layoutId));
  for (const side of [SIDE.BLUE, SIDE.RED]) {
    const words = boardForSide(cards, side);
    const analysis = analyzeEmbeddedBoard(words, cards.map(c => byWord.get(c.word)), index, {limit:6, language:LANGUAGE.ENGLISH, similarityCalibration});
    const { selected, ranked } = evaluateBotClue({ analysis, policy:PLAY_CLUE_POLICY.HYBRID, multiTolerance:10 });
    if (!selected) throw Error("Opening without a ranked clue");
    results.push({ board, side, words:words.map(({word,team}) => [word,team]),
      shortlist:ranked.filter(x => x.suggestion.number === selected.number).map(({suggestion:s,playScore}) =>
        ({clue:s.clue, targets:s.targets.map(t => t.word), playScore})) });
  }
  if (board % 16 === 7) console.log(owner, board);
}
await writeFile(cache + "/open-" + owner + ".json", JSON.stringify(results));
