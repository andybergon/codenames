import { boardForSide } from "../src/gameplay.js";
import { analyzeEmbeddedBoard, analyzeEmbeddedBoardPair } from "../src/model.js";
import { createScoreCache, withEnglishChecks } from "../src/english-board.js";
import * as checks from "../src/generated/english-checks.js";
import { sha256 } from "./play-pack.js";

export function createPlayScorer(index) {
  const checked = withEnglishChecks(index, checks, sha256(JSON.stringify(index.clues)));
  const cache = createScoreCache({ shared: true });
  return (body, vectors) => analyzePlayClues(body, vectors, checked, cache);
}

export function analyzePlayClues({ cards, side, blue, red }, vectors, index, scoreCache) {
  const options = {
    blue: { excludedClues: blue, limit: 6, language: "en", scoreCache },
    red: { excludedClues: red, limit: 6, language: "en", scoreCache },
  };
  // Older clients expect both sides. A bot move should never generate the
  // other team's optional hints on a board that will change before its turn.
  if (side === undefined) return analyzeEmbeddedBoardPair(cards, vectors, index, options);
  return {
    [side]: analyzeEmbeddedBoard(boardForSide(cards, side), vectors, index, options[side]),
  };
}
