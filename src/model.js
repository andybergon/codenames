import {
  EXTENDED_WORDS,
  ITALIAN_EXTENDED_WORDS,
  LANGUAGE,
} from "./word-data.js";
import { ENGLISH_WORD_RELATIONS } from "./generated/english-word-relations.js";
import { boardForSide, SIDE } from "./gameplay.js";
import { getItalianBoard } from "./italian-board.js";
import { getEnglishBoard } from "./english-board.js";

export const HAZARD_POLICY = Object.freeze({
  friendly: { multiplier: 0, offset: 0 },
  neutral: { multiplier: 1, offset: 0 },
  enemy: { multiplier: 1.08, offset: 0.015 },
  assassin: { multiplier: 1.22, offset: 0.065 },
});

const SAFE_MAX_SIZE = 3;
const STRETCH_MIN_SIZE = 4;
const MAX_TARGET_SIZE = 9;
const SHORTLIST_SIZE = 40;
const SHORTLIST_MIN = 0.04;
const CONNECTED_MIN = 0.13;
const SAFE_MARGIN = 0.045;
const STRETCH_MARGIN = -0.28;
const ITALIAN_FALSE_FRIEND_MIN_LENGTH = 7;
const ITALIAN_FALSE_FRIEND_MIN_LENGTH_RATIO = 0.72;
const ITALIAN_FALSE_FRIEND_MIN_EDGE = 2;
const ITALIAN_FALSE_FRIEND_WORD_SIMILARITY = 0.685;
const ITALIAN_FALSE_FRIEND_CONSONANT_SIMILARITY = 0.7;
const ITALIAN_FALSE_FRIEND_SIMILARITY_PENALTY = 0.23;
const SIDE_EASE_SAFE_WEIGHT = 0.65;
const SIDE_EASE_STRETCH_WEIGHT = 0.2;
const SIDE_EASE_BREADTH_WEIGHT = 0.15;
const FULL_SAFE_BREADTH = 4;

// The largest supported board has nine targets and a 100,000-clue index.
export function assertAnalysisBudget(board, candidateCount = 0) {
  const targets = board.filter((card) => !card.done && String(card.word ?? "").trim() && card.team === "friendly").length;
  let combinations = 0;
  let groupCount = 1;
  for (let size = 1; size <= Math.min(targets, MAX_TARGET_SIZE); size += 1) {
    groupCount = groupCount * (targets - size + 1) / size;
    combinations += groupCount;
    if (combinations > 511 || combinations * candidateCount > 51_100_000) {
      const error = new Error("Analysis supports at most nine remaining cards per team. Edit the board to continue.");
      error.code = "analysis_budget_exceeded";
      throw error;
    }
  }
}

export function analyzeEmbeddedBoardPair(board, boardVectors, clueIndex, options = {}) {
  const redBoard = boardForSide(board, SIDE.RED);
  assertAnalysisBudget(board, clueIndex.clues.length);
  assertAnalysisBudget(redBoard, clueIndex.clues.length);
  // The workspace lives for one pair only, never across board/model changes.
  const workspace = new Map();
  return {
    [SIDE.BLUE]: analyzeBoard(board, boardVectors, clueIndex, options.blue ?? {}, workspace),
    [SIDE.RED]: analyzeBoard(redBoard, boardVectors, clueIndex, options.red ?? {}, workspace),
  };
}

export function analyzeEmbeddedBoard(board, boardVectors, clueIndex, options = {}) {
  return analyzeBoard(board, boardVectors, clueIndex, options, new Map());
}

// Offline comparison only. Bind the vectors, word order and index together so
// a table cannot be reused with a different vocabulary, model or calibration.
export function createFixedEnglishAnalyzer(words, vectors, clueIndex) {
  const width = words.length;
  const positions = new Map(words.map((word, i) => [word, i]));
  if (!width || width > 400 || positions.size !== width || vectors.length !== width ||
      words.some(word => !word || word !== cleanDisplayWord(word)) ||
      clueIndex.clues.length > 30_000) {
    throw new Error("Invalid fixed English board bank");
  }
  const entries = words.map((word, entryIndex) => ({
    word, entryIndex, vector: vectors[entryIndex].slice(),
  }));
  validateDimensions(entries, clueIndex.dimensions);
  const all = Array.from(clueIndex.clues.keys());
  const table = buildCandidateSimilarities(entries, all, clueIndex, LANGUAGE.ENGLISH);
  // Every English veto is triggered by an individual card. Combining the
  // individual lists keeps exclusions exact even when cards are revealed.
  const normalized = clueIndex.clues.map(normalizeTerm);
  const conflicts = words.map(word => {
    const veto = buildClueLegalityFilter([word], LANGUAGE.ENGLISH);
    return all.filter(index => veto(normalized[index]));
  });
  function legal(active, excluded) {
    const blocked = new Uint8Array(all.length);
    for (const card of active) {
      for (const index of conflicts[positions.get(card.word)]) blocked[index] = 1;
    }
    const repeats = new Set((excluded ?? []).map(normalizeTerm));
    return all.filter(index => !blocked[index] && !repeats.has(normalized[index]));
  }
  function lookup(active, legal) {
    const columns = active.map(({ word }) => positions.get(word));
    const result = new Float32Array(active.length * all.length);
    for (const index of legal) {
      const start = index * width;
      const row = index * columns.length;
      for (let j = 0; j < columns.length; j++) result[row+j] = table[start+columns[j]];
    }
    return result;
  }
  return function analyze(board, options = {}) {
    const { language = LANGUAGE.ENGLISH, similarityCalibration: scale } = options;
    if (language !== LANGUAGE.ENGLISH || (scale && (scale.scale !== 1 || scale.offset !== 0))) {
      throw new Error("Fixed English analysis requires unscaled similarities");
    }
    const bound = board.map(card => {
      const index = positions.get(cleanDisplayWord(card.word));
      if (index === undefined) throw new Error("Unknown fixed English card");
      return entries[index].vector;
    });
    return analyzeBoard(board, bound, clueIndex, options, new Map(), { lookup, legal });
  };
}

function analyzeBoard(board, boardVectors, clueIndex, options, workspace, fixed) {
  assertAnalysisBudget(board, clueIndex.clues.length);
  const limit = options.limit ?? 8;
  const similarityCalibration = options.similarityCalibration;
  const entries = board
    .map((card, sourceIndex) => ({
      sourceIndex,
      layoutId: card.layoutId ?? sourceIndex,
      word: cleanDisplayWord(card.word),
      team: card.team,
      done: Boolean(card.done),
      vector: boardVectors[sourceIndex],
    }))
    .filter((card) => !card.done && card.word.length > 0)
    .map((card, entryIndex) => ({ ...card, entryIndex }));

  validateDimensions(entries, clueIndex.dimensions);

  const friendlies = entries.filter((card) => card.team === "friendly");
  const hazards = entries.filter((card) => card.team !== "friendly");
  const cache = options.scoreCache ?? options.italianCache;
  let cached = null;
  if (cache && !fixed && !similarityCalibration && !options.candidateSimilarityOverrides &&
      friendlies.length && hazards.length) {
    const helpers = { dotRows: createCandidateDots, boardScores: buildBoardSimilarities };
    if (options.language === LANGUAGE.ITALIAN) {
      cached = getItalianBoard(cache, entries, clueIndex, {
        ...helpers, spellingPenalty: ITALIAN_FALSE_FRIEND_SIMILARITY_PENALTY,
      });
    } else if (options.language === LANGUAGE.ENGLISH || options.language === undefined) {
      cached = getEnglishBoard(cache, entries, clueIndex, helpers);
    }
  }
  const stride = cached?.stride ?? entries.length;
  const candidateIndices = cached
    ? cached.legal(entries, (options.excludedClues ?? []).map(normalizeTerm))
    : fixed
    ? fixed.legal(entries, options.excludedClues)
    : buildLegalCandidateIndices(
        entries,
        clueIndex.clues,
        workspace,
        options.language,
        options.excludedClues,
      );

  if (friendlies.length < 1 || hazards.length === 0 || candidateIndices.length === 0) {
    return emptyAnalysis(friendlies.length, candidateIndices.length);
  }

  const geometryKey = JSON.stringify([options.language, similarityCalibration ?? null]);
  let geometry = cached ?? workspace.get(geometryKey);
  if (!geometry) {
    geometry = { computed: new Set(), board: buildBoardSimilarities(entries, similarityCalibration) };
    if (options.language === LANGUAGE.ITALIAN && clueIndex.italianLinks?.warning) {
      // Train shares both matrices across sides. Select which one to use only
      // once the friendly and opposing cards are known for this side.
      geometry.warnings = new Float32Array(clueIndex.clues.length * entries.length);
    }
    workspace.set(geometryKey, geometry);
  }
  if (fixed) {
    geometry.candidates = fixed.lookup(entries, candidateIndices);
  } else if (!cached) {
    const missingCandidates = candidateIndices.filter((index) => !geometry.computed.has(index));
    geometry.candidates = buildCandidateSimilarities(
      entries,
      missingCandidates,
      clueIndex,
      options.language,
      similarityCalibration,
      geometry.candidates,
      geometry.warnings,
    );
    for (const index of missingCandidates) geometry.computed.add(index);
  }
  const candidateSimilarities = geometry.candidates;
  const boardSimilarities = geometry.board;
  const preparedCandidates = prepareCandidates({
    compact: Boolean(cached),
    stride,
    candidateIndices,
    candidateSimilarities,
    hazardSimilarities: geometry.warnings,
    extraVet: options.language === LANGUAGE.ITALIAN ? clueIndex.italianLinks?.extraVet : 0,
    entries,
    friendlies,
    hazards,
    clueIndex,
  });
  const overriddenCandidateSimilarities = applyCandidateSimilarityOverrides(
    candidateSimilarities,
    entries,
    clueIndex.clues.length,
    options.candidateSimilarityOverrides,
  );
  const overriddenPreparedCandidates =
    overriddenCandidateSimilarities === candidateSimilarities
      ? preparedCandidates
      : prepareCandidates({
          candidateIndices,
          candidateSimilarities: overriddenCandidateSimilarities,
          entries,
          friendlies,
          hazards,
          clueIndex,
        });
  const overrideScoring =
    overriddenCandidateSimilarities === candidateSimilarities
      ? null
      : {
          candidateSimilarities: overriddenCandidateSimilarities,
          minimumTargetSize:
            options.candidateSimilarityOverrides.minimumTargetSize ?? 2,
          preparedCandidates: overriddenPreparedCandidates,
        };

  const safeSizes = range(1, Math.min(SAFE_MAX_SIZE, friendlies.length));
  const safe = rankSuggestionsBySize({
    friendlies,
    sizes: safeSizes,
    mode: "safe",
    limit,
    preparedCandidates,
    candidateSimilarities,
    overrideScoring,
    boardSimilarities,
    entryCount: stride,
  });

  const stretchSizes = range(STRETCH_MIN_SIZE, Math.min(MAX_TARGET_SIZE, friendlies.length));
  const stretch = rankSuggestionsBySize({
    friendlies,
    sizes: stretchSizes,
    mode: "stretch",
    limit,
    preparedCandidates,
    candidateSimilarities,
    overrideScoring,
    boardSimilarities,
    entryCount: stride,
  });

  const allSuggestions = [...safe, ...stretch];
  // A sparse table can leave one last card without a high-confidence link.
  // Keep the emergency single out of safe hints and Train recommendations.
  const botFallback = !allSuggestions.length && options.language === LANGUAGE.ITALIAN &&
    clueIndex.italianLinks && limit > 0
    ? bestItalianSingle(friendlies, preparedCandidates.candidates ?? candidateIndices.map(preparedCandidates.describe), candidateSimilarities,
        boardSimilarities, stride)
    : null;

  return {
    safe,
    stretch,
    suggestions: allSuggestions,
    ...(botFallback && { botFallback }),
    summary: {
      friendlyTotal: friendlies.length,
      candidateTotal: candidateIndices.length,
      bestMargin: allSuggestions.length
        ? Math.max(...allSuggestions.map((suggestion) => suggestion.margin))
        : 0,
      bestNet: allSuggestions.length
        ? Math.max(...allSuggestions.map((suggestion) => suggestion.expectedNet))
        : 0,
    },
  };
}

function bestItalianSingle(friendlies, legal, similarities, boardSimilarities, entryCount) {
  let best = null;
  for (const target of friendlies) {
    for (const candidate of legal) {
      const score = similarities[candidate.candidateIndex * entryCount + target.entryIndex];
      // Reward strength and margin against the already weighted worst hazard.
      const priority = 2 * score - candidate.closestDanger.weighted;
      if (!best || priority > best.priority) best = { target, candidate, priority };
    }
  }
  if (!best) return null;
  return scoreCandidate({
    candidate: best.candidate,
    context: buildTargetContext([best.target], boardSimilarities, entryCount),
    candidateSimilarities: similarities,
    entryCount,
  });
}

export function applyDangerPenalty(similarity, team) {
  const policy = HAZARD_POLICY[team] ?? HAZARD_POLICY.neutral;
  return similarity + Math.max(0, similarity) * (policy.multiplier - 1) + policy.offset;
}

export function calibrateSimilarity(similarity, calibration) {
  if (!calibration) return similarity;
  return similarity * calibration.scale + calibration.offset;
}

export function calculateBoardMetrics(blueAnalysis, redAnalysis) {
  const blueEase = Math.round(calculateSideEase(blueAnalysis));
  const redEase = Math.round(calculateSideEase(redAnalysis));

  return {
    blueEase,
    redEase,
    complexity: Math.round(clamp(100 - (blueEase + redEase) / 2, 0, 100)),
    edge: blueEase - redEase,
  };
}

export function normalizeTerm(term) {
  return String(term ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function validateDimensions(entries, dimensions) {
  for (const entry of entries) {
    if (!entry.vector || entry.vector.length !== dimensions) {
      throw new Error(
        `Embedding dimension mismatch for ${entry.word}: expected ${dimensions}, got ${entry.vector?.length ?? 0}`,
      );
    }
  }
}

function emptyAnalysis(friendlyTotal, candidateTotal) {
  return {
    safe: [],
    stretch: [],
    suggestions: [],
    summary: {
      friendlyTotal,
      candidateTotal,
      bestMargin: 0,
      bestNet: 0,
    },
  };
}

function buildLegalCandidateIndices(
  entries,
  clues,
  workspace,
  language = LANGUAGE.ENGLISH,
  excludedClues = [],
) {
  const key = `legal:${language}`;
  if (!workspace.has(key)) {
    const boardWords = entries.map((entry) => normalizeTerm(entry.word));
    const isForbidden = buildClueLegalityFilter(boardWords, language);
    const indices = [];
    clues.forEach((clue, index) => {
      if (!isForbidden(normalizeTerm(clue))) indices.push(index);
    });
    workspace.set(key, indices);
  }
  const legal = workspace.get(key);
  if (!excludedClues.length) return legal;
  const excluded = new Set(excludedClues.map((clue) => normalizeTerm(clue)));
  return legal.filter((index) => !excluded.has(normalizeTerm(clues[index])));
}

const KNOWN_COMPOUND_COMPONENTS = new Map(
  [
    [LANGUAGE.ENGLISH, [...EXTENDED_WORDS, "down"]],
    [LANGUAGE.ITALIAN, ITALIAN_EXTENDED_WORDS],
  ].map(([language, words]) => [
    language,
    new Set(
      words.map((word) =>
        foldAccents(normalizeTerm(word)).replaceAll(" ", ""),
      ),
    ),
  ]),
);

export function isForbiddenClue(
  clue,
  boardWords,
  options = {},
) {
  const language = options.language ?? LANGUAGE.ENGLISH;
  const includeDerivations = options.includeDerivations ?? true;
  const includeLexicalFamilies = options.includeLexicalFamilies ?? true;
  return buildClueLegalityFilter(
    boardWords,
    language,
    includeDerivations,
    includeLexicalFamilies,
  )(
    normalizeTerm(clue),
  );
}

export function isOrthographicFalseFriend(
  clue,
  boardWords,
  options = {},
) {
  const language = options.language ?? LANGUAGE.ENGLISH;
  return buildOrthographicFalseFriendFilter(boardWords, language)(
    normalizeTerm(clue),
  );
}

export function adjustSemanticSimilarity(
  clue,
  word,
  similarity,
  options = {},
) {
  const language = options.language ?? LANGUAGE.ENGLISH;
  if (language !== LANGUAGE.ITALIAN) {
    return similarity;
  }
  return adjustItalianOrthographicSimilarity(
    italianOrthographicForm(clue),
    italianOrthographicForm(word),
    similarity,
  );
}

function buildOrthographicFalseFriendFilter(boardWords, language) {
  if (language !== LANGUAGE.ITALIAN) {
    return () => false;
  }

  const boardForms = boardWords.map(italianOrthographicForm);

  return (clue) => {
    const clueForm = italianOrthographicForm(clue);
    return boardForms.some((wordForm) =>
      sharesItalianOrthographicShape(clueForm, wordForm),
    );
  };
}

function italianOrthographicForm(value) {
  const compact = foldAccents(normalizeTerm(value)).replaceAll(" ", "");
  return {
    compact,
    consonants: compact.replace(/[aeiou]/gu, ""),
  };
}

function sharesItalianOrthographicShape(left, right) {
  if (
    left.compact === right.compact ||
    Math.min(left.compact.length, right.compact.length) <
      ITALIAN_FALSE_FRIEND_MIN_LENGTH ||
    Math.min(left.compact.length, right.compact.length) /
        Math.max(left.compact.length, right.compact.length) <
      ITALIAN_FALSE_FRIEND_MIN_LENGTH_RATIO ||
    Math.min(left.consonants.length, right.consonants.length) < 3
  ) {
    return false;
  }

  const sharedEdge =
    commonPrefixLength(left.compact, right.compact) >=
      ITALIAN_FALSE_FRIEND_MIN_EDGE ||
    commonSuffixLength(left.compact, right.compact) >=
      ITALIAN_FALSE_FRIEND_MIN_EDGE;

  return (
    sharedEdge &&
    jaroWinklerSimilarity(left.compact, right.compact) >=
      ITALIAN_FALSE_FRIEND_WORD_SIMILARITY &&
    jaroWinklerSimilarity(left.consonants, right.consonants) >=
      ITALIAN_FALSE_FRIEND_CONSONANT_SIMILARITY
  );
}

function adjustItalianOrthographicSimilarity(clueForm, wordForm, similarity) {
  return sharesItalianOrthographicShape(clueForm, wordForm)
    ? similarity - ITALIAN_FALSE_FRIEND_SIMILARITY_PENALTY
    : similarity;
}

export function buildClueLegalityFilter(
  boardWords,
  language,
  includeDerivations = true,
  includeLexicalFamilies = true,
) {
  if (language === LANGUAGE.ENGLISH) {
    const compactBoardWords = boardWords.map((word) =>
      normalizeTerm(word).replaceAll(" ", ""),
    );
    const boardWordSet = new Set(compactBoardWords);
    const related = new Set();
    if (includeLexicalFamilies) {
      for (const word of compactBoardWords) {
        for (const form of ENGLISH_WORD_RELATIONS.get(word) ?? []) related.add(form);
      }
    }
    const boardStemSet = new Set(compactBoardWords.map(simpleStem));
    const boardInflections = new Set(
      compactBoardWords.flatMap(simpleInflections),
    );
    const boardDerivations = includeDerivations
      ? new Set(compactBoardWords.flatMap(simpleAgentNouns))
      : new Set();
    return (clue) => {
      const compactClue = normalizeTerm(clue).replaceAll(" ", "");
      if (
        boardWordSet.has(compactClue) ||
        boardStemSet.has(simpleStem(compactClue)) ||
        boardInflections.has(compactClue) ||
        boardDerivations.has(compactClue) ||
        (includeLexicalFamilies &&
          (related.has(compactClue) ||
            ENGLISH_WORD_RELATIONS.get(compactClue)?.some((word) => boardWordSet.has(word)))) ||
        simpleInflections(compactClue).some((form) =>
          boardWordSet.has(form),
        ) ||
        (includeDerivations &&
          simpleAgentNouns(compactClue).some((form) =>
            boardWordSet.has(form),
          ))
      ) {
        return true;
      }

      return compactBoardWords.some(
        (compactWord) =>
          isKnownCompoundContainment(
            compactClue,
            compactWord,
            LANGUAGE.ENGLISH,
          ) ||
          isKnownCompoundContainment(
            compactWord,
            compactClue,
            LANGUAGE.ENGLISH,
          ),
      );
    };
  }

  const forms = boardWords.map((word) => {
    const compactWord = foldAccents(normalizeTerm(word)).replaceAll(" ", "");
    return { compactWord, wordStem: simpleStem(compactWord, language) };
  });
  return (clue) => {
    const compactClue = foldAccents(normalizeTerm(clue)).replaceAll(" ", "");
    const clueStem = simpleStem(compactClue, language);

    return forms.some(({ compactWord, wordStem }) => {
      if (compactClue === compactWord || clueStem === wordStem) {
        return true;
      }
      if (
        clueStem.length >= 4 &&
        wordStem.length >= 4 &&
        (clueStem.includes(wordStem) || wordStem.includes(clueStem))
      ) {
        return true;
      }
      if (
        isKnownCompoundContainment(compactClue, compactWord, language) ||
        isKnownCompoundContainment(compactWord, compactClue, language)
      ) {
        return true;
      }
      if (compactClue.length >= 5 && compactWord.length >= 5) {
        return (
          compactClue.includes(compactWord) ||
          compactWord.includes(compactClue)
        );
      }

      return false;
    });
  };
}

function commonPrefixLength(left, right) {
  const limit = Math.min(left.length, right.length);
  let length = 0;
  while (length < limit && left[length] === right[length]) {
    length += 1;
  }
  return length;
}

function commonSuffixLength(left, right) {
  const limit = Math.min(left.length, right.length);
  let length = 0;
  while (
    length < limit &&
    left[left.length - 1 - length] === right[right.length - 1 - length]
  ) {
    length += 1;
  }
  return length;
}

function jaroWinklerSimilarity(left, right) {
  if (left === right) {
    return 1;
  }
  if (!left || !right) {
    return 0;
  }

  const matchDistance = Math.max(
    0,
    Math.floor(Math.max(left.length, right.length) / 2) - 1,
  );
  const leftMatches = Array(left.length).fill(false);
  const rightMatches = Array(right.length).fill(false);
  let matches = 0;

  for (let leftIndex = 0; leftIndex < left.length; leftIndex += 1) {
    const start = Math.max(0, leftIndex - matchDistance);
    const end = Math.min(leftIndex + matchDistance + 1, right.length);
    for (let rightIndex = start; rightIndex < end; rightIndex += 1) {
      if (
        rightMatches[rightIndex] ||
        left[leftIndex] !== right[rightIndex]
      ) {
        continue;
      }
      leftMatches[leftIndex] = true;
      rightMatches[rightIndex] = true;
      matches += 1;
      break;
    }
  }

  if (matches === 0) {
    return 0;
  }

  const leftMatched = [];
  const rightMatched = [];
  for (let index = 0; index < left.length; index += 1) {
    if (leftMatches[index]) {
      leftMatched.push(left[index]);
    }
  }
  for (let index = 0; index < right.length; index += 1) {
    if (rightMatches[index]) {
      rightMatched.push(right[index]);
    }
  }

  let transpositions = 0;
  for (let index = 0; index < leftMatched.length; index += 1) {
    transpositions += Number(leftMatched[index] !== rightMatched[index]);
  }

  const jaro =
    (matches / left.length +
      matches / right.length +
      (matches - transpositions / 2) / matches) /
    3;
  const prefix = Math.min(
    4,
    commonPrefixLength(left, right),
  );
  return jaro + prefix * 0.1 * (1 - jaro);
}

function simpleInflections(value) {
  const forms = [];
  if (!/^[a-z]{3,}$/u.test(value)) {
    return forms;
  }

  const consonantY = /[^aeiou]y$/u.test(value);
  if (consonantY) {
    forms.push(`${value.slice(0, -1)}ies`, `${value.slice(0, -1)}ied`);
  } else {
    forms.push(`${value}s`);
  }

  if (/(?:s|x|z|ch|sh)$/u.test(value)) {
    forms.push(`${value}es`);
  }
  if (/fe$/u.test(value)) {
    forms.push(`${value.slice(0, -2)}ves`);
  } else if (/f$/u.test(value)) {
    forms.push(`${value.slice(0, -1)}ves`);
  }

  if (/e$/u.test(value)) {
    forms.push(`${value}d`);
  } else if (!consonantY) {
    forms.push(`${value}ed`);
  }

  if (/ie$/u.test(value)) {
    forms.push(`${value.slice(0, -2)}ying`);
  } else if (/e$/u.test(value) && !/(?:ee|oe|ye)$/u.test(value)) {
    forms.push(`${value.slice(0, -1)}ing`);
  } else {
    forms.push(`${value}ing`);
  }

  if (shouldDoubleFinalConsonant(value)) {
    const final = value.at(-1);
    forms.push(`${value}${final}ed`, `${value}${final}ing`);
  }

  return forms;
}

function simpleAgentNouns(value) {
  if (!/^[a-z]{3,}$/u.test(value)) {
    return [];
  }

  const forms = /e$/u.test(value)
    ? [`${value}r`, `${value}rs`]
    : [`${value}er`, `${value}ers`];

  if (shouldDoubleFinalConsonant(value)) {
    const final = value.at(-1);
    forms.push(`${value}${final}er`, `${value}${final}ers`);
  }

  return forms;
}

function shouldDoubleFinalConsonant(value) {
  return (
    value.length >= 3 &&
    /[aeiou]/u.test(value.at(-2)) &&
    /[bcdfghjklmnpqrstvz]/u.test(value.at(-1)) &&
    /[^aeiou]/u.test(value.at(-3))
  );
}

function isKnownCompoundContainment(container, component, language) {
  if (component.length < 3 || container.length <= component.length) {
    return false;
  }

  const remainder = container.startsWith(component)
    ? container.slice(component.length)
    : container.endsWith(component)
      ? container.slice(0, -component.length)
      : "";

  return (
    remainder.length >= 3 &&
    KNOWN_COMPOUND_COMPONENTS.get(language)?.has(remainder)
  );
}

function createCandidateDots(entries, clueIndex) {
  const { dimensions, vectors } = clueIndex;
  // Interleave four cards so each quantized component feeds independent
  // accumulators. Each dot product still adds in original dimension order.
  const blocks = new Float64Array(Math.ceil(entries.length / 4) * 4 * dimensions);
  for (const { entryIndex, vector } of entries) {
    const start = (entryIndex & ~3) * dimensions + (entryIndex & 3);
    for (let d = 0; d < dimensions; d++) blocks[start + 4 * d] = vector[d];
  }
  const totals = new Float64Array(entries.length + 3);
  return function row(candidateIndex) {
    const vectorOffset = candidateIndex * dimensions;
    for (let i = 0; i < entries.length; i += 4) {
      let a = 0, b = 0, c = 0, d = 0;
      for (let j = 0, k = i * dimensions; j < dimensions; j++, k += 4) {
        const weight = vectors[vectorOffset + j];
        a += weight * blocks[k];
        b += weight * blocks[k + 1];
        c += weight * blocks[k + 2];
        d += weight * blocks[k + 3];
      }
      totals[i] = a;
      totals[i + 1] = b;
      totals[i + 2] = c;
      totals[i + 3] = d;
    }
    return totals;
  };
}

function buildCandidateSimilarities(
  entries,
  candidateIndices,
  clueIndex,
  language,
  similarityCalibration,
  existingSimilarities,
  warnings,
) {
  const similarities = existingSimilarities ?? new Float32Array(clueIndex.clues.length * entries.length);
  if (!candidateIndices.length) return similarities;
  const dotRow = createCandidateDots(entries, clueIndex);
  const scale = clueIndex.quantization.scale;
  const useItalianGuard = language === LANGUAGE.ITALIAN;
  const links = useItalianGuard && clueIndex.italianLinks;
  const columns = links && entries.map(({ word }) => links.id(word));
  const clueScore = links && (links.clueScore ?? links.score);
  const entryForms = useItalianGuard
    ? entries.map(({ word }) => italianOrthographicForm(word))
    : [];

  for (const candidateIndex of candidateIndices) {
    const totals = dotRow(candidateIndex);
    const row = links && links.id(clueIndex.clues[candidateIndex]);
    const rowOffset = candidateIndex * entries.length;
    const clueForm = useItalianGuard
      ? italianOrthographicForm(clueIndex.clues[candidateIndex])
      : null;
    for (const entry of entries) {
      const calibratedSimilarity = calibrateSimilarity(
        totals[entry.entryIndex] / scale,
        similarityCalibration,
      );
      const offset = rowOffset + entry.entryIndex;
      const support = links
        ? clueScore(row, columns[entry.entryIndex], calibratedSimilarity)
        : calibratedSimilarity;
      similarities[offset] = useItalianGuard
        ? adjustItalianOrthographicSimilarity(clueForm, entryForms[entry.entryIndex], support)
        : support;
      if (warnings) {
        warnings[offset] = links.warning(row, columns[entry.entryIndex], calibratedSimilarity, support);
      }
    }
  }

  return similarities;
}

function applyCandidateSimilarityOverrides(
  similarities,
  entries,
  candidateCount,
  overrides,
) {
  if (!(overrides?.rows instanceof Map) || overrides.rows.size === 0) {
    return similarities;
  }

  const completeRows = [];
  for (const [candidateIndex, scoresByLayoutId] of overrides.rows) {
    if (
      !Number.isInteger(candidateIndex) ||
      candidateIndex < 0 ||
      candidateIndex >= candidateCount ||
      !(scoresByLayoutId instanceof Map)
    ) {
      continue;
    }
    const row = entries.map(({ layoutId }) => scoresByLayoutId.get(layoutId));
    if (row.every(Number.isFinite)) {
      completeRows.push({ candidateIndex, row });
    }
  }
  if (completeRows.length === 0) {
    return similarities;
  }

  const overridden = similarities.slice();
  for (const { candidateIndex, row } of completeRows) {
    const rowOffset = candidateIndex * entries.length;
    row.forEach((score, entryIndex) => {
      overridden[rowOffset + entryIndex] = score;
    });
  }
  return overridden;
}

function buildBoardSimilarities(entries, similarityCalibration, stride = entries.length) {
  const similarities = new Float32Array(stride * stride);

  for (const left of entries) {
    for (const right of entries) {
      similarities[left.entryIndex * stride + right.entryIndex] =
        calibrateSimilarity(
          dot(left.vector, right.vector),
          similarityCalibration,
        );
    }
  }

  return similarities;
}

function prepareCandidates({
  candidateIndices,
  candidateSimilarities,
  hazardSimilarities = candidateSimilarities,
  extraVet = 0,
  entries,
  friendlies,
  hazards,
  clueIndex,
  stride = entries.length,
  compact = false,
}) {
  // One bit per legal clue. Intersection applies the exact minimum-target
  // test to 32 clues at a time, keeping the original tie order.
  const eligible = [];
  for (const target of friendlies) {
    eligible[target.entryIndex] = new Uint32Array(Math.ceil(candidateIndices.length / 32));
  }
  if (compact) {
    return prepareCachedCandidates(candidateIndices, eligible, describe, candidateSimilarities,
      hazardSimilarities, extraVet, friendlies, hazards, clueIndex, stride);
  }
  const candidates = candidateIndices.map((candidateIndex, position) => {
    const rowOffset = candidateIndex * stride;
    for (const target of friendlies) {
      if (candidateSimilarities[rowOffset + target.entryIndex] >= SHORTLIST_MIN) {
        eligible[target.entryIndex][position >>> 5] |= 1 << (position & 31);
      }
    }
    return describe(candidateIndex);
  });
  return { candidates, eligible, candidateIndices };

  function describe(candidateIndex) {
    const rowOffset = candidateIndex * stride;
    let closestDanger = null;
    let assassin = null;

    for (const hazard of hazards) {
      const sim = hazardSimilarities[rowOffset + hazard.entryIndex];
      const penalty = hazard.team === "assassin" && extraVet ? Math.max(0, sim) * extraVet : 0;
      const weighted = applyDangerPenalty(sim, hazard.team) + penalty;
      const scoredHazard = {
        word: hazard.word,
        team: hazard.team,
        sim,
        weighted,
      };

      if (!closestDanger || weighted > closestDanger.weighted) {
        closestDanger = scoredHazard;
      }
      if (hazard.team === "assassin") {
        assassin = scoredHazard;
      }
    }

    return {
      candidateIndex,
      clue: clueIndex.clues[candidateIndex],
      familiarity: familiarityScore(clueIndex.frequencies[candidateIndex]),
      closestDanger,
      assassin,
    };
  }
}

// For cached boards we only need the numeric maximum until a clue makes
// the shortlist. Materialize the precise danger and Vet records then.
function prepareCachedCandidates(candidateIndices, eligible, describe, similarities, warnings,
  extraVet, friendlies, hazards, index, stride) {
  const danger = new Float64Array(candidateIndices.length);
  const familiarity = new Float64Array(candidateIndices.length);
  const columns = friendlies.map(t => t.entryIndex);
  const bits = [];
  columns.forEach((column, i) => { bits[column] = 1 << i; });
  const viable = new Uint8Array(1 << columns.length);
  const safe = new Uint8Array(viable.length);
  const risks = hazards.map(({ team, entryIndex }) => {
    const policy = HAZARD_POLICY[team] ?? HAZARD_POLICY.neutral;
    return { entryIndex, factor: policy.multiplier - 1, offset: policy.offset,
      extra: team === "assassin" ? extraVet : 0 };
  });
  for (let p = 0; p < candidateIndices.length; p++) {
    const row = candidateIndices[p] * stride;
    let mask = 0, any = false;
    for (let j = 0; j < columns.length; j++) {
      const col = columns[j];
      const sim = similarities[row + col];
      if (sim < SHORTLIST_MIN) continue;
      eligible[col][p >>> 5] |= 1 << (p & 31);
      any = true;
      if (sim >= CONNECTED_MIN) mask |= 1 << j;
    }
    if (!any) continue;
    familiarity[p] = familiarityScore(index.frequencies[candidateIndices[p]]);
    let worst = -Infinity;
    for (const risk of risks) {
      const sim = warnings[row + risk.entryIndex];
      const positive = Math.max(0, sim);
      worst = Math.max(worst, sim + positive * risk.factor + risk.offset + positive * risk.extra);
    }
    danger[p] = worst;
    if (mask) {
      let safeMask = 0, stretchMask = 0;
      for (let m = mask; m; m &= m - 1) {
        const bit = m & -m;
        const margin = similarities[row + columns[31 - Math.clz32(bit)]] - worst;
        if (margin >= SAFE_MARGIN) safeMask |= bit;
        if (margin >= STRETCH_MARGIN) stretchMask |= bit;
      }
      safe[safeMask] = viable[stretchMask] = 1;
    }
  }
  // Every target needs both a connection and the lane's minimum margin.
  // Propagate these necessary conditions down to every subset. For a viable
  // group keep all weaker contenders too, including the 40th-place cutoff.
  for (let mask = viable.length - 1; mask; mask--) {
    if (!viable[mask]) continue;
    for (let m = mask; m; m &= m - 1) {
      const subset = mask ^ (m & -m);
      viable[subset] = 1;
      safe[subset] |= safe[mask];
    }
  }
  return { eligible, candidateIndices, danger, familiarity, describe, viable, safe, bits };
}

function rankSuggestions({
  friendlies,
  sizes,
  mode,
  limit,
  preparedCandidates,
  candidateSimilarities,
  boardSimilarities,
  entryCount,
}) {
  const suggestions = [];
  const combos = sizes.flatMap((size) => buildCombinations(friendlies, size));

  for (const targets of combos) {
    const { bits } = preparedCandidates;
    const viable = mode === "safe" ? preparedCandidates.safe : preparedCandidates.viable;
    if (viable && !viable[targets.reduce((m, t) => m | bits[t.entryIndex], 0)]) continue;
    const context = buildTargetContext(targets, boardSimilarities, entryCount);
    const shortlist = shortlistCandidates(
      preparedCandidates,
      context,
      candidateSimilarities,
      entryCount,
    );
    const perTargetSuggestions = [];

    for (const candidate of shortlist) {
      const scored = scoreCandidate({
        candidate,
        context,
        candidateSimilarities,
        entryCount,
      });

      if (passesMode(scored, mode)) {
        insertRanked(perTargetSuggestions, scored, mode === "safe" ? 3 : 4);
      }
    }

    suggestions.push(...perTargetSuggestions);
  }

  suggestions.sort(compareSuggestions);
  return diversifySuggestions(suggestions, limit, mode);
}

function rankSuggestionsBySize({ sizes, ...options }) {
  return sizes.flatMap((size) => {
    const useOverrides =
      options.overrideScoring &&
      size >= options.overrideScoring.minimumTargetSize;
    return rankSuggestions({
      ...options,
      ...(useOverrides
        ? {
            candidateSimilarities:
              options.overrideScoring.candidateSimilarities,
            preparedCandidates:
              options.overrideScoring.preparedCandidates,
          }
        : {}),
      sizes: [size],
    });
  });
}

function buildTargetContext(targets, boardSimilarities, entryCount) {
  let pairwiseTotal = 0;
  let pairwiseCount = 0;

  for (let left = 0; left < targets.length; left += 1) {
    for (let right = left + 1; right < targets.length; right += 1) {
      pairwiseTotal +=
        boardSimilarities[targets[left].entryIndex * entryCount + targets[right].entryIndex];
      pairwiseCount += 1;
    }
  }

  const cohesion = pairwiseCount > 0 ? pairwiseTotal / pairwiseCount : 0;
  const centroidNorm = Math.sqrt(
    Math.max(0.0001, (targets.length + 2 * pairwiseTotal) / targets.length ** 2),
  );

  return {
    targets,
    cohesion,
    centroidNorm,
  };
}

function shortlistCandidates(
  preparedCandidates,
  context,
  candidateSimilarities,
  entryCount,
) {
  const { candidates, eligible, candidateIndices, danger, familiarity, describe } = preparedCandidates;
  const columns = context.targets.map(target => target.entryIndex);
  const masks = columns.map(col => eligible[col]);
  // One scratch area per analysis. Even an unconnected clue may displace
  // another at the cutoff. Keep its score and position until the final pass.
  const { scores, positions } = preparedCandidates.scratch ??= {
    scores: new Float64Array(SHORTLIST_SIZE),
    positions: new Int32Array(SHORTLIST_SIZE),
  };
  let used = 0;
  for (let block = 0; block < masks[0].length; block++) {
    let bits = masks[0][block];
    for (let t = 1; t < masks.length && bits; t++) bits &= masks[t][block];
    while (bits) {
      const p = block * 32 + 31 - Math.clz32(bits & -bits);
      bits &= bits - 1;
      const row = candidateIndices[p] * entryCount;
      let minTarget = Infinity, total = 0;
      for (let t = 0; t < columns.length; t++) {
        const sim = candidateSimilarities[row + columns[t]];
        minTarget = Math.min(minTarget, sim);
        total += sim;
      }
      const margin = minTarget - (candidates ? candidates[p].closestDanger.weighted : danger[p]);
      const familiar = candidates ? candidates[p].familiarity : familiarity[p];
      const quick = total / columns.length + minTarget * 0.7 + margin * 1.4 + familiar * 0.015;
      if (used === SHORTLIST_SIZE && quick <= scores[used - 1]) continue;
      if (used < SHORTLIST_SIZE) used++;
      let i = used - 1;
      while (i > 0 && scores[i - 1] < quick) {
        scores[i] = scores[i - 1];
        positions[i] = positions[i - 1];
        i--;
      }
      scores[i] = quick;
      const required = columns.length <= SAFE_MAX_SIZE ? SAFE_MARGIN : STRETCH_MARGIN;
      positions[i] = minTarget >= CONNECTED_MIN && margin >= required ? p : -1;
    }
  }
  const shortlist = [];
  for (let i = 0; i < used; i++) {
    const p = positions[i];
    if (p >= 0) shortlist.push(candidates ? candidates[p] : describe(candidateIndices[p]));
  }
  return shortlist;
}

function scoreCandidate({ candidate, context, candidateSimilarities, entryCount }) {
  const rowOffset = candidate.candidateIndex * entryCount;
  const targetSims = context.targets.map((target) => ({
    layoutId: target.layoutId,
    word: target.word,
    sim: candidateSimilarities[rowOffset + target.entryIndex],
  }));
  const targetValues = targetSims.map((target) => target.sim);
  const avgTarget = average(targetValues);
  const minTarget = Math.min(...targetValues);
  const centroidFit = avgTarget / context.centroidNorm;
  const margin = minTarget - candidate.closestDanger.weighted;
  const assassinPressure = candidate.assassin
    ? Math.max(0, candidate.assassin.weighted - minTarget + 0.03)
    : 0;
  const consistency = clamp(1 - standardDeviation(targetValues) * 2, 0, 1);
  const success = clamp(
    sigmoid(
      6.6 * margin +
        5 * (minTarget - 0.22) +
        2 * (context.cohesion - 0.16) -
        0.18 * (context.targets.length - 2),
    ) -
      assassinPressure * 0.45,
    0.03,
    0.97,
  );
  const missCost =
    candidate.closestDanger.team === "assassin"
      ? 5.5
      : candidate.closestDanger.team === "enemy"
        ? 1.8
        : 0.9;
  const expectedNet = context.targets.length * success - missCost * (1 - success);
  const worth = clamp(
    Math.round(
      24 +
        expectedNet * 15 +
        margin * 30 +
        centroidFit * 24 +
        minTarget * 18 +
        context.cohesion * 18 +
        consistency * 5 +
        candidate.familiarity * 3,
    ),
    0,
    99,
  );
  const risk = classifyRisk({
    margin,
    success,
    closestDanger: candidate.closestDanger,
    targetCount: context.targets.length,
  });

  return {
    clue: candidate.clue,
    number: context.targets.length,
    targets: targetSims.sort((left, right) => right.sim - left.sim),
    closestDanger: candidate.closestDanger,
    margin,
    success,
    expectedNet,
    worth,
    risk,
    centroidFit,
    cohesion: context.cohesion,
    minTarget,
    sortScore:
      worth +
      expectedNet * 6 +
      margin * 14 +
      centroidFit * 18 +
      minTarget * 22 +
      context.cohesion * 20 +
      context.targets.length * 2 +
      (risk === "safe" ? 6 : 0) +
      (context.targets.length >= 4 ? 2 : 0),
  };
}

function passesMode(scored, mode) {
  const everyTargetConnected = scored.targets.every((target) => target.sim >= CONNECTED_MIN);

  if (mode === "safe") {
    return (
      scored.number <= 3 &&
      everyTargetConnected &&
      scored.margin >= SAFE_MARGIN &&
      scored.success >= 0.58
    );
  }

  return (
    scored.number >= STRETCH_MIN_SIZE &&
    everyTargetConnected &&
    scored.expectedNet >= 0.35 &&
    scored.success >= 0.28 &&
    scored.margin >= STRETCH_MARGIN
  );
}

function classifyRisk({ margin, success, closestDanger, targetCount }) {
  if (targetCount <= 3 && margin >= 0.11 && success >= 0.73) {
    return "safe";
  }

  if (closestDanger.team === "assassin" || margin < 0.025 || success < 0.56) {
    return "risky";
  }

  return "medium";
}

function diversifySuggestions(suggestions, limit, mode) {
  const selected = [];
  const usedClues = new Set();
  const usedTargetSets = new Map();
  const targetSetLimit = mode === "stretch" ? 2 : 1;

  for (const suggestion of suggestions) {
    const targetKey = suggestion.targets
      .map((target) => target.word)
      .sort()
      .join("|");

    if (usedClues.has(suggestion.clue) || (usedTargetSets.get(targetKey) ?? 0) >= targetSetLimit) {
      continue;
    }

    selected.push(suggestion);
    usedClues.add(suggestion.clue);
    usedTargetSets.set(targetKey, (usedTargetSets.get(targetKey) ?? 0) + 1);

    if (selected.length >= limit) {
      break;
    }
  }

  return selected;
}

function buildCombinations(items, size) {
  const result = [];

  function walk(start, combo) {
    if (combo.length === size) {
      result.push([...combo]);
      return;
    }

    for (let index = start; index <= items.length - (size - combo.length); index += 1) {
      combo.push(items[index]);
      walk(index + 1, combo);
      combo.pop();
    }
  }

  walk(0, []);
  return result;
}

function range(start, end) {
  if (end < start) {
    return [];
  }

  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

function insertRanked(items, item, limit, compare = compareSuggestions) {
  if (items.length >= limit && compare(item, items.at(-1)) >= 0) {
    return;
  }

  items.push(item);
  items.sort(compare);
  if (items.length > limit) {
    items.pop();
  }
}

function compareSuggestions(left, right) {
  if (right.sortScore !== left.sortScore) {
    return right.sortScore - left.sortScore;
  }
  return right.margin - left.margin;
}

function calculateSideEase(analysis) {
  const safe = analysis?.safe ?? [];
  const stretch = analysis?.stretch ?? [];
  const safeWorth = averageTopWorth(safe, 3);
  const stretchWorth = averageTopWorth(stretch, 3);
  const safeBreadth = clamp(safe.length / FULL_SAFE_BREADTH, 0, 1) * 100;

  return clamp(
    safeWorth * SIDE_EASE_SAFE_WEIGHT +
      stretchWorth * SIDE_EASE_STRETCH_WEIGHT +
      safeBreadth * SIDE_EASE_BREADTH_WEIGHT,
    0,
    100,
  );
}

function averageTopWorth(suggestions, limit) {
  const worths = suggestions
    .map((suggestion) => suggestion.worth)
    .sort((left, right) => right - left)
    .slice(0, limit);

  return average(worths);
}

function simpleStem(value, language = LANGUAGE.ENGLISH) {
  if (language === LANGUAGE.ITALIAN) {
    return italianStem(value);
  }
  return value
    .replace(/(ization|ational|fulness|ousness|iveness|tional)$/u, "")
    .replace(/(ments|ment|ness|able|ible)$/u, "")
    .replace(/(ing|ers|ies|ied|ed|ly|es|s)$/u, "");
}

const ITALIAN_IRREGULAR_FAMILIES = new Map(
  [
    ["attore", "attrice"],
    ["scrivere", "scritto"],
    ["fare", "fatto"],
    ["uomo", "uomini"],
    ["bue", "buoi"],
  ].flatMap((family, index) =>
    family.map((word) => [word, `irregular-${index}`]),
  ),
);

function italianStem(value) {
  const irregular = ITALIAN_IRREGULAR_FAMILIES.get(value);
  if (irregular) {
    return irregular;
  }

  const verbStem = value
    .replace(/(erebbe|irebbe|eranno|iranno|avano|evano|ivano)$/u, "")
    .replace(/(ando|endo|ato|uto|ito|are|ere|ire)$/u, "");
  if (verbStem !== value && verbStem.length >= 3) {
    return verbStem;
  }

  return value.length >= 4 ? value.replace(/[aeio]$/u, "") : value;
}

function foldAccents(value) {
  return value.normalize("NFD").replace(/\p{M}+/gu, "");
}

function cleanDisplayWord(word) {
  return String(word ?? "").trim().toUpperCase();
}

function familiarityScore(zipf) {
  return clamp((Number(zipf ?? 3.4) - 3.2) / 2.8, 0, 1);
}

function dot(left, right) {
  let total = 0;

  for (let index = 0; index < left.length; index += 1) {
    total += left[index] * right[index];
  }

  return total;
}

function average(values) {
  if (values.length === 0) {
    return 0;
  }

  return values.reduce((total, value) => total + value, 0) / values.length;
}

function standardDeviation(values) {
  const mean = average(values);
  const variance = average(values.map((value) => (value - mean) ** 2));
  return Math.sqrt(variance);
}

function sigmoid(value) {
  return 1 / (1 + Math.exp(-value));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
