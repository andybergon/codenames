// One copy of the Play loop for exact replay and the optional frozen-card study.
// The guess callback only sees the public state. Forces are reported separately.
import assert from "node:assert/strict";
import { settings } from "../italian-runtime.mjs";
import { human, bots } from "./fixture.mjs";
import { boardForSide, remainingCardsForSide, otherSide } from "../../../src/gameplay.js";
import { botClueExclusions, evaluateBotClue, chooseBotGuess, createSeededRandom } from "../../../src/play/bots.js";

import { GAME_PHASE, PLAYER_ROLE, actorForSeat, createPlayGame, giveClue, guessCard,
  cluesForSide, passTurn, unresolvedIntendedTargetIds } from "../../../src/play/game-state.js";

export async function playBoth({ seed, cards, seat, owner, guess }) {
  let game = createPlayGame({ botSettings: settings, cards, seed, language: "it", wordSet: "extended",
    humanSeat: { side: seat, role: PLAYER_ROLE.OPERATIVE } });
  let forced = 0;
  let actions = 0, passes = 0, turns = 0;
  while (game.phase !== GAME_PHASE.COMPLETE && actions++ < 200) {
    const side = game.activeSide;
    const index = side === seat ? human : bots;
    const actor = role => actorForSeat(game, side, role);
    const ownRemaining = remainingCardsForSide(game.cards, side);
    const opponentRemaining = remainingCardsForSide(game.cards, otherSide(side));
    const random = () => createSeededRandom([game.seed, game.turnNumber, game.history.length].join(":"));
    if (game.phase === GAME_PHASE.AWAITING_CLUE) {
      const teamClues = cluesForSide(game, side);
      const { clueRepeatPolicy, missedTargetTiming, multiTolerance, cluePolicy: policy } = settings;
      const excludedClues = botClueExclusions(teamClues, clueRepeatPolicy);
      const options = { language: "it", limit: 6, excludedClues };
      const oriented = boardForSide(game.cards, side);
      const missedTargetLayoutIds = unresolvedIntendedTargetIds(game, side);
      const pick = analysis => evaluateBotClue({ analysis, ownRemaining, opponentRemaining, policy,
        missedTargetLayoutIds, missedTargetTiming, multiTolerance, teamClues, clueRepeatPolicy,
        random: random(), freshTargetCount: ownRemaining - missedTargetLayoutIds.length }).selected;
      const choice = owner({ turns, oriented, index, options, pick });
      assert.ok(choice);
      turns++;
      game = giveClue(game, { clue: choice.clue, number: choice.number,
        actor: actor(PLAYER_ROLE.SPYMASTER), intendedLayoutIds: choice.targets.map(t => t.layoutId) });
      continue;
    }
    const { clue, number, guesses } = game.currentTurn;
    const { candidates, compulsory } = await guess({
      cards: game.cards.map(({ word, layoutId, done }) => ({ word, layoutId, done })),
      clue, number, humanSide: side === seat,
    });
    const best = () => candidates.reduce((a, b) => a.rankingScore >= b.rankingScore ? a : b).layoutId;
    let layoutId = guesses.length >= number ? null : compulsory ? best() : chooseBotGuess({
      aggression: settings.operativeAggression, candidates, guessesMade: guesses.length,
      clueNumber: number, noise: settings.operativeNoise, ownRemaining, opponentRemaining, random: random(),
    });
    if (layoutId === null && passes >= 2) {
      layoutId = best();
      forced++;
    }
    passes = layoutId === null ? passes + 1 : 0;
    const who = actor(PLAYER_ROLE.OPERATIVE);
    game = layoutId === null ? passTurn(game, { actor: who }) : guessCard(game, { layoutId, actor: who });
  }
  assert.equal(game.phase, GAME_PHASE.COMPLETE);
  return { game, forced, turns };
}
