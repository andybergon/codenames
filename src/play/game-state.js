import {
  SIDE,
  otherSide,
  remainingCardsForSide,
  teamForSide,
} from "../gameplay.js";
import { isForbiddenClue, normalizeTerm } from "../model.js";
import { LANGUAGE } from "../word-data.js";
import {
  PLAY_CONCEPT_RANKING,
  PLAY_OPERATIVE_NOISE,
  normalizePlayBotSettings,
} from "./settings.js";
import { normalizeWordReusePolicy } from "./word-reuse.js";

export const PLAYER_ROLE = Object.freeze({
  SPYMASTER: "spymaster",
  OPERATIVE: "operative",
});

export const GAME_PHASE = Object.freeze({
  AWAITING_CLUE: "awaiting-clue",
  AWAITING_GUESS: "awaiting-guess",
  COMPLETE: "complete",
});

export const GAME_END_REASON = Object.freeze({
  AGENTS: "agents",
  ASSASSIN: "assassin",
});

export const GAME_ORIGIN = Object.freeze({
  LOCAL: "local",
  SHARED: "shared",
  UNKNOWN: "unknown",
});

const PLAY_RULES = Object.freeze({
  LEGACY: 1,
  AGENT_DERIVATIONS: 2,
  WORD_RELATIONS: 3,
});
export const LEGACY_PLAY_RULES_VERSION = PLAY_RULES.LEGACY;
export const PREVIOUS_PLAY_RULES_VERSION = PLAY_RULES.AGENT_DERIVATIONS;
export const PLAY_RULES_VERSION = PLAY_RULES.WORD_RELATIONS;
const REPLAYABLE_RULES_VERSIONS = new Set(Object.values(PLAY_RULES));

const SIDES = new Set(Object.values(SIDE));
const PLAYER_ROLES = new Set(Object.values(PLAYER_ROLE));
const ACTORS = new Set(["human", "bot"]);
const PLAY_ACTION_TYPES = new Set(["clue-given", "card-guessed", "turn-passed"]);
const GAME_ORIGINS = new Set(Object.values(GAME_ORIGIN));

export function randomHumanSeat(random = Math.random) {
  return {
    side: random() < 0.5 ? SIDE.BLUE : SIDE.RED,
    role: random() < 0.5 ? PLAYER_ROLE.SPYMASTER : PLAYER_ROLE.OPERATIVE,
  };
}

export function differentRandomHumanSeat(currentSeat, random = Math.random) {
  validateSeat(currentSeat);
  const alternatives = [
    { side: SIDE.BLUE, role: PLAYER_ROLE.SPYMASTER },
    { side: SIDE.BLUE, role: PLAYER_ROLE.OPERATIVE },
    { side: SIDE.RED, role: PLAYER_ROLE.SPYMASTER },
    { side: SIDE.RED, role: PLAYER_ROLE.OPERATIVE },
  ].filter(
    ({ side, role }) =>
      side !== currentSeat.side || role !== currentSeat.role,
  );
  const index = Math.min(
    alternatives.length - 1,
    Math.floor(random() * alternatives.length),
  );
  return alternatives[index];
}

export function createPlayGame({
  botSettings,
  cards,
  developerMode = false,
  humanSeat,
  language = LANGUAGE.ENGLISH,
  origin = GAME_ORIGIN.LOCAL,
  rulesVersion = PLAY_RULES_VERSION,
  seed,
  wordSet,
  wordReusePolicy,
  historyOnly = false,
}) {
  validateSeat(humanSeat);
  validateLanguage(language);
  if (!isReplayablePlayRulesVersion(rulesVersion)) {
    throw new Error("Unsupported Play rules version.");
  }
  if (!Array.isArray(cards) || cards.length !== 25) {
    throw new Error("A Play game requires exactly 25 cards.");
  }
  if (!historyOnly) validatePlayableRoleCounts(cards);

  const normalizedBotSettings = normalizePlayBotSettings(botSettings, language);
  const normalizedDeveloperMode = developerMode === true;
  const normalizedOrigin = GAME_ORIGINS.has(origin)
    ? origin
    : GAME_ORIGIN.UNKNOWN;
  return {
    schemaVersion: 1,
    developerMode: normalizedDeveloperMode,
    origin: normalizedOrigin,
    rulesVersion,
    analyticsSequence: 0,
    seed: String(seed ?? ""),
    language,
    wordSet,
    wordReusePolicy: normalizeWordReusePolicy(wordReusePolicy),
    botSettings: normalizedBotSettings,
    humanSeat: { ...humanSeat },
    cards: cards.map((card) => ({
      ...card,
      done: false,
      revealedBy: null,
      revealedTurn: null,
    })),
    activeSide: SIDE.BLUE,
    phase: GAME_PHASE.AWAITING_CLUE,
    turnNumber: 1,
    currentTurn: null,
    winner: null,
    endReason: null,
    history: [
      {
        type: "game-started",
        humanSeat: { ...humanSeat },
        language,
        developerMode: normalizedDeveloperMode,
        botSettings: normalizedBotSettings,
        activeSide: SIDE.BLUE,
      },
    ],
  };
}

export function actorForSeat(game, side, role) {
  validateSide(side);
  validateRole(role);
  return game.humanSeat.side === side && game.humanSeat.role === role ? "human" : "bot";
}

export function giveClue(
  game,
  {
    clue,
    number,
    actor,
    intendedLayoutIds = [],
    developerDiagnostics = null,
  },
) {
  assertActive(game, GAME_PHASE.AWAITING_CLUE);
  assertActor(game, PLAYER_ROLE.SPYMASTER, actor);

  const normalizedClue = validateClue(
    clue,
    game.cards,
    game.language ?? LANGUAGE.ENGLISH,
    game.rulesVersion ?? PLAY_RULES_VERSION,
  );
  const normalizedNumber = Number(number);
  const maximum = remainingCardsForSide(game.cards, game.activeSide);
  if (!Number.isInteger(normalizedNumber) || normalizedNumber < 1 || normalizedNumber > maximum) {
    throw new Error(`Clue number must be between 1 and ${maximum}.`);
  }

  const intended = [...new Set(intendedLayoutIds)]
    .filter(Number.isInteger)
    .filter((layoutId) => game.cards.some((card) => card.layoutId === layoutId));
  const event = {
    type: "clue-given",
    turn: game.turnNumber,
    side: game.activeSide,
    actor,
    clue: normalizedClue,
    number: normalizedNumber,
    intendedLayoutIds: intended,
    ...(game.developerMode && developerDiagnostics
      ? { developerDiagnostics: structuredClone(developerDiagnostics) }
      : {}),
  };

  return {
    ...game,
    phase: GAME_PHASE.AWAITING_GUESS,
    currentTurn: {
      side: game.activeSide,
      clue: normalizedClue,
      number: normalizedNumber,
      actor,
      intendedLayoutIds: intended,
      guesses: [],
      ...(game.developerMode && developerDiagnostics
        ? { developerDiagnostics: structuredClone(developerDiagnostics) }
        : {}),
    },
    history: [...game.history, event],
  };
}

export function guessCard(
  game,
  { layoutId, actor, developerDiagnostics = null },
) {
  assertActive(game, GAME_PHASE.AWAITING_GUESS);
  assertActor(game, PLAYER_ROLE.OPERATIVE, actor);

  const cardIndex = game.cards.findIndex((card) => card.layoutId === layoutId);
  if (cardIndex < 0 || game.cards[cardIndex].done) {
    throw new Error("That card is not available to guess.");
  }

  const guessedCard = game.cards[cardIndex];
  const cards = game.cards.map((card, index) =>
    index === cardIndex
      ? {
          ...card,
          done: true,
          revealedBy: game.activeSide,
          revealedTurn: game.turnNumber,
        }
      : card,
  );
  const guess = {
    layoutId,
    word: guessedCard.word,
    team: guessedCard.team,
    actor,
    ...(game.developerMode && developerDiagnostics
      ? { developerDiagnostics: structuredClone(developerDiagnostics) }
      : {}),
  };
  const currentTurn = {
    ...game.currentTurn,
    guesses: [...game.currentTurn.guesses, guess],
  };
  const history = [
    ...game.history,
    {
      type: "card-guessed",
      turn: game.turnNumber,
      side: game.activeSide,
      ...guess,
    },
  ];
  const afterGuess = { ...game, cards, currentTurn, history };

  if (guessedCard.team === "assassin") {
    return completeGame(afterGuess, otherSide(game.activeSide), GAME_END_REASON.ASSASSIN);
  }

  for (const side of [SIDE.BLUE, SIDE.RED]) {
    if (remainingCardsForSide(cards, side) === 0) {
      return completeGame(afterGuess, side, GAME_END_REASON.AGENTS);
    }
  }

  const guessedSide = sideForTeam(guessedCard.team);
  const reachedGuessLimit = currentTurn.guesses.length >= currentTurn.number + 1;
  if (guessedSide !== game.activeSide || reachedGuessLimit) {
    return endTurn(afterGuess, reachedGuessLimit ? "limit" : guessedCard.team);
  }

  return afterGuess;
}

export function passTurn(game, { actor, developerDiagnostics = null }) {
  assertActive(game, GAME_PHASE.AWAITING_GUESS);
  assertActor(game, PLAYER_ROLE.OPERATIVE, actor);
  return endTurn(
    {
      ...game,
      history: [
        ...game.history,
        {
          type: "turn-passed",
          turn: game.turnNumber,
          side: game.activeSide,
          actor,
          ...(game.developerMode && developerDiagnostics
            ? { developerDiagnostics: structuredClone(developerDiagnostics) }
            : {}),
        },
      ],
    },
    "pass",
  );
}

export function recordCurrentClueDeveloperDiagnostics(game, diagnostics) {
  if (
    !game.developerMode ||
    game.phase !== GAME_PHASE.AWAITING_GUESS ||
    !game.currentTurn ||
    !diagnostics
  ) {
    return game;
  }
  const merged = {
    ...(game.currentTurn.developerDiagnostics ?? {}),
    ...structuredClone(diagnostics),
  };
  let updated = false;
  const history = game.history.map((event) => {
    if (
      updated ||
      event.type !== "clue-given" ||
      event.turn !== game.turnNumber ||
      event.side !== game.activeSide
    ) {
      return event;
    }
    updated = true;
    return {
      ...event,
      developerDiagnostics: merged,
    };
  });
  return {
    ...game,
    currentTurn: {
      ...game.currentTurn,
      developerDiagnostics: merged,
    },
    history,
  };
}

export function markPlayGameAsDeveloper(game) {
  if (game.developerMode) {
    return game;
  }
  return {
    ...game,
    developerMode: true,
    history: game.history.map((event) =>
      event.type === "game-started"
        ? {
            ...event,
            developerMode: true,
          }
        : event,
    ),
  };
}

export function canUndoPlayGame(game) {
  return game.history.some((event) => PLAY_ACTION_TYPES.has(event.type));
}

export function undoPlayGame(game) {
  const actions = game.history.filter((event) => PLAY_ACTION_TYPES.has(event.type));
  if (actions.length === 0) {
    return game;
  }

  const lastTurn = actions.at(-1).turn;
  const firstLastTurnAction = actions.findIndex((event) => event.turn === lastTurn);
  const lastTurnActions = actions.slice(firstLastTurnAction);
  const undoCount = lastTurnActions.every((event) => event.actor === "bot")
    ? lastTurnActions.length
    : 1;

  return replayPlayActions(game, actions.slice(0, -undoCount));
}

export function restorePlayGame(game) {
  return replayPlayActions(
    game,
    game.history.filter((event) => PLAY_ACTION_TYPES.has(event.type)),
  );
}

export function replayPlayActionStates(game) {
  const actions = game.history.filter((event) =>
    PLAY_ACTION_TYPES.has(event.type),
  );
  let restored = createReplayGame(game);
  return actions.map((event, actionIndex) => {
    restored = applyPlayAction(restored, event);
    return {
      actionIndex,
      event,
      game: {
        ...restored,
        analyticsSequence: game.analyticsSequence,
      },
    };
  });
}

function replayPlayActions(game, actions) {
  let restored = createReplayGame(game);
  for (const event of actions) {
    restored = applyPlayAction(restored, event);
  }
  return {
    ...restored,
    analyticsSequence: game.analyticsSequence,
  };
}

function createReplayGame(game) {
  return createPlayGame({
    botSettings: game.botSettings,
    cards: game.cards,
    developerMode: game.developerMode,
    humanSeat: game.humanSeat,
    language: game.language,
    origin: game.origin,
    rulesVersion: game.rulesVersion,
    seed: game.seed,
    wordSet: game.wordSet,
    wordReusePolicy: game.wordReusePolicy,
  });
}

function applyPlayAction(game, event) {
  if (event.type === "clue-given") {
    return giveClue(game, {
      clue: event.clue,
      number: event.number,
      actor: event.actor,
      intendedLayoutIds: event.intendedLayoutIds,
      developerDiagnostics: event.developerDiagnostics,
    });
  }
  if (event.type === "card-guessed") {
    return guessCard(game, {
      layoutId: event.layoutId,
      actor: event.actor,
      developerDiagnostics: event.developerDiagnostics,
    });
  }
  return passTurn(game, {
    actor: event.actor,
    developerDiagnostics: event.developerDiagnostics,
  });
}

export function publicGameView(game) {
  const showKey =
    game.humanSeat.role === PLAYER_ROLE.SPYMASTER || game.phase === GAME_PHASE.COMPLETE;
  return {
    ...game,
    cards: game.cards.map((card) => ({
      ...card,
      team: showKey || card.done ? card.team : null,
    })),
    currentTurn: game.currentTurn
      ? publicCurrentTurn(game.currentTurn)
      : null,
    history: game.history.map((event) => {
      if (showKey || !Object.hasOwn(event, "intendedLayoutIds")) {
        const { developerDiagnostics: _developerDiagnostics, ...publicEvent } =
          event;
        return publicEvent;
      }
      const {
        intendedLayoutIds: _privateTargets,
        developerDiagnostics: _developerDiagnostics,
        ...publicEvent
      } = event;
      return publicEvent;
    }),
  };
}

export function unresolvedIntendedTargetIds(game, side) {
  validateSide(side);
  const ownTeam = teamForSide(side);
  const availableOwnTargets = new Set(
    game.cards
      .filter((card) => !card.done && card.team === ownTeam)
      .map(({ layoutId }) => layoutId),
  );
  return [
    ...new Set(
      game.history
        .filter(
          (event) => event.type === "clue-given" && event.side === side,
        )
        .flatMap((event) => event.intendedLayoutIds ?? []),
    ),
  ].filter((layoutId) => availableOwnTargets.has(layoutId));
}

export function cluesForSide(game, side) {
  validateSide(side);
  return game.history
    .filter(
      (event) => event.type === "clue-given" && event.side === side,
    )
    .map((event) => event.clue);
}

function publicCurrentTurn(currentTurn) {
  const {
    developerDiagnostics: _developerDiagnostics,
    intendedLayoutIds: _intendedLayoutIds,
    ...publicTurn
  } = currentTurn;
  return {
    ...publicTurn,
    intendedLayoutIds: [],
  };
}

export function replayCompletedClueTurns(game) {
  if (game.phase !== GAME_PHASE.COMPLETE) {
    return [];
  }
  return replayClueTurns(game);
}

export function replayDeveloperClueTurns(game) {
  if (!game.developerMode) {
    return [];
  }
  return replayClueTurns(game);
}

function replayClueTurns(game) {
  const replayCards = game.cards.map((card) => ({
    ...card,
    done: false,
    revealedBy: null,
    revealedTurn: null,
  }));
  const turns = [];

  for (const event of game.history) {
    if (event.type === "clue-given") {
      turns.push({
        turn: event.turn,
        side: event.side,
        actor: event.actor,
        clue: event.clue,
        number: event.number,
        intendedLayoutIds: [...(event.intendedLayoutIds ?? [])],
        guesses: [],
        cards: replayCards.map((card) => ({ ...card })),
        ...(event.developerDiagnostics
          ? {
              developerDiagnostics: structuredClone(
                event.developerDiagnostics,
              ),
            }
          : {}),
      });
      continue;
    }

    if (event.type !== "card-guessed") {
      continue;
    }

    const activeTurn = turns[turns.length - 1];
    if (
      activeTurn?.turn === event.turn &&
      activeTurn.side === event.side
    ) {
      activeTurn.guesses.push({
        layoutId: event.layoutId,
        word: event.word,
        team: event.team,
        actor: event.actor,
      });
    }

    const card = replayCards.find((candidate) => candidate.layoutId === event.layoutId);
    if (card) {
      card.done = true;
      card.revealedBy = event.side;
      card.revealedTurn = event.turn;
    }
  }

  return turns;
}

export function validateStoredGame(value) {
  if (
    !value ||
    value.schemaVersion !== 1 ||
    !Array.isArray(value.cards) ||
    value.cards.length !== 25 ||
    !Array.isArray(value.history) ||
    !SIDES.has(value.activeSide) ||
    !Object.values(GAME_PHASE).includes(value.phase)
  ) {
    throw new Error("Unsupported saved Play session.");
  }
  validateSeat(value.humanSeat);
  if (value.phase !== GAME_PHASE.COMPLETE) validatePlayableRoleCounts(value.cards);
  const language = Object.values(LANGUAGE).includes(value.language)
    ? value.language
    : LANGUAGE.ENGLISH;
  const storedBotSettings = {
    ...(value.botSettings ?? {}),
    ...(value.botSettings &&
    Object.hasOwn(value.botSettings, "operativeNoise")
      ? {}
      : { operativeNoise: PLAY_OPERATIVE_NOISE.STANDARD }),
    ...(value.botSettings &&
    Object.hasOwn(value.botSettings, "operativeConcepts")
      ? {}
      : { operativeConcepts: PLAY_CONCEPT_RANKING.DIRECT }),
  };
  const normalizedBotSettings = normalizePlayBotSettings(
    storedBotSettings,
    language,
  );
  const storedRulesVersion =
    value.rulesVersion ?? value.shareMetadata?.rulesVersion;
  const rulesVersion = isReplayablePlayRulesVersion(storedRulesVersion)
    ? storedRulesVersion
    : PLAY_RULES_VERSION;
  return {
    ...value,
    developerMode: value.developerMode === true,
    origin: GAME_ORIGINS.has(value.origin)
      ? value.origin
      : GAME_ORIGIN.UNKNOWN,
    rulesVersion,
    analyticsSequence:
      Number.isSafeInteger(value.analyticsSequence) &&
      value.analyticsSequence >= 0
        ? value.analyticsSequence
        : 0,
    history: value.history.map((event) =>
      event.type === "game-started"
        ? {
            ...event,
            developerMode: value.developerMode === true,
            botSettings: normalizedBotSettings,
          }
        : event,
    ),
    language,
    botSettings: normalizedBotSettings,
    wordReusePolicy: normalizeWordReusePolicy(
      value.wordReusePolicy,
    ),
  };
}

function validatePlayableRoleCounts(cards) {
  if (!hasPlayableRoleCounts(cards)) {
    throw new Error("A playable game supports at most nine cards per team.");
  }
}

export function hasPlayableRoleCounts(cards) {
  return ["friendly", "enemy"].every((team) => cards.filter((card) => card.team === team).length <= 9);
}

function endTurn(game, reason) {
  const completedTurn = {
    type: "turn-ended",
    turn: game.turnNumber,
    side: game.activeSide,
    reason,
    clue: game.currentTurn.clue,
    number: game.currentTurn.number,
    guesses: [...game.currentTurn.guesses],
  };

  return {
    ...game,
    activeSide: otherSide(game.activeSide),
    phase: GAME_PHASE.AWAITING_CLUE,
    turnNumber: game.turnNumber + 1,
    currentTurn: null,
    history: [...game.history, completedTurn],
  };
}

function completeGame(game, winner, endReason) {
  return {
    ...game,
    phase: GAME_PHASE.COMPLETE,
    winner,
    endReason,
    history: [
      ...game.history,
      {
        type: "game-ended",
        turn: game.turnNumber,
        winner,
        reason: endReason,
      },
    ],
  };
}

function validateClue(
  clue,
  cards,
  language,
  rulesVersion,
) {
  const normalized = String(clue ?? "").trim();
  if (!normalized || /\s/u.test(normalized)) {
    throw new Error("A clue must be one word.");
  }
  const boardWords = cards
    .filter((card) => !card.done)
    .map((card) => normalizeTerm(card.word));
  if (
    isForbiddenClue(normalizeTerm(normalized), boardWords, {
      language,
      includeDerivations:
        rulesVersion >= PLAY_RULES.AGENT_DERIVATIONS,
      includeLexicalFamilies:
        rulesVersion >= PLAY_RULES.WORD_RELATIONS,
    })
  ) {
    throw new Error(
      "A clue cannot match the stem or inflection of an unrevealed board word.",
    );
  }
  return normalized.toLocaleUpperCase(language);
}

export function isReplayablePlayRulesVersion(value) {
  return REPLAYABLE_RULES_VERSIONS.has(value);
}

function assertActive(game, phase) {
  if (game.phase === GAME_PHASE.COMPLETE) {
    throw new Error("The game is already complete.");
  }
  if (game.phase !== phase) {
    throw new Error(`Expected ${phase}, received ${game.phase}.`);
  }
}

function assertActor(game, role, actor) {
  if (!ACTORS.has(actor)) {
    throw new Error(`Unknown actor: ${actor}.`);
  }
  if (actorForSeat(game, game.activeSide, role) !== actor) {
    throw new Error(`${actor} does not control the active ${role} seat.`);
  }
}

function sideForTeam(team) {
  if (team === "friendly") {
    return SIDE.BLUE;
  }
  if (team === "enemy") {
    return SIDE.RED;
  }
  return null;
}

function validateSeat(seat) {
  if (!seat || !SIDES.has(seat.side) || !PLAYER_ROLES.has(seat.role)) {
    throw new Error("Unknown human seat.");
  }
}

function validateSide(side) {
  if (!SIDES.has(side)) {
    throw new Error(`Unknown side: ${side}.`);
  }
}

function validateLanguage(language) {
  if (!Object.values(LANGUAGE).includes(language)) {
    throw new Error(`Unknown language: ${language}.`);
  }
}

function validateRole(role) {
  if (!PLAYER_ROLES.has(role)) {
    throw new Error(`Unknown player role: ${role}.`);
  }
}
