import { boardForSide } from "../src/gameplay.js";
import { analyzeEmbeddedBoard, analyzeEmbeddedBoardPair } from "../src/model.js";

export function analyzePlayClues({ cards, side, blue, red }, vectors, index) {
  const options = {
    blue: { excludedClues: blue, limit: 6, language: "en" },
    red: { excludedClues: red, limit: 6, language: "en" },
  };
  // Older clients expect both sides. A bot move should never generate the
  // other team's optional hints on a board that will change before its turn.
  if (side === undefined) return analyzeEmbeddedBoardPair(cards, vectors, index, options);
  return {
    [side]: analyzeEmbeddedBoard(boardForSide(cards, side), vectors, index, options[side]),
  };
}
