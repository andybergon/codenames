import { createHash } from "node:crypto";

export const BENCHMARK_CONFIGURATION_SCHEMA_VERSION = 2;
// Cross-encoder transfer and historical runs use the common 30k bank.
// The vocabulary sweep isolates fresh BGE partners on a separate board range.
export function isResearchBank(size, mode, boardOffset, selector) {
  return size === 30000 ||
    (mode === "fresh" && boardOffset >= 12150 && [3000, 10000, 20000, 100000].includes(size) &&
      (!selector || selector.startsWith("plan-")));
}
const REQUIRED_CONFIGURATION_PATHS = Object.freeze([
  "evidence.split",
  "evidence.splitRole",
  "evidence.boardOffset",
  "evidence.boardCount",
  "implementation.contentSha256",
  "implementation.files",
  "board.language",
  "board.wordSet",
  "board.wordCount",
  "board.wordContentSha256",
  "board.cardCount",
  "board.order",
  "board.wordReusePolicy",
  "board.wordReuseHistoryBoards",
  "board.generationSeed.deterministic",
  "board.generationSeed.scheme",
  "game.startingSide",
  "game.simulationContractVersion",
  "game.simulatedHumanSeat.side",
  "game.simulatedHumanSeat.role",
  "game.maxActionsPerGame",
  "game.forcedProgressAfterConsecutivePasses",
  "game.forcedProgressChoice",
  "game.fallbackClue.enabled",
  "game.fallbackClue.number",
  "game.fallbackClue.selection",
  "spymaster.modelIndex.id",
  "spymaster.modelIndex.manifestSha256",
  "spymaster.modelIndex.selectedShards",
  "spymaster.vocabularySize",
  "spymaster.cluePolicyVariants",
  "spymaster.comparisonPolicy",
  "spymaster.clueScoring.current",
  "spymaster.clueScoring.hybrid",
  "spymaster.clueSelection",
  "spymaster.clueReranker",
  "spymaster.multiClueTolerance",
  "spymaster.clueRepeatPolicy",
  "spymaster.missedTargetTiming",
  "spymaster.resultsPerTargetSize",
  "operative.modelIndex.id",
  "operative.aggression",
  "operative.additionalAggressionVariants",
  "operative.conceptBridges.playSetting",
  "operative.conceptBridges.requested",
  "operative.conceptBridges.resolved",
  "operative.guessVariation",
  "operative.guessVariationRange.minimum",
  "operative.guessVariationRange.maximum",
  "operative.extraGuessPolicy",
  "scoring.similarityCalibration.scale",
  "scoring.similarityCalibration.offset",
  "randomness.deterministic",
  "randomness.boardSeed",
  "randomness.decisionSeed",
  "randomness.operativeVariationSeed",
  "randomness.clueSelectionRandomized",
]);

// Match the existing derive-similarity-calibration transform. The sample is
// fixed before games and uses neither roles nor evaluation outcomes.
export function partnerPolicyEvidence(mode, reference, partner, adapter, vocabularySize = 30000) {
  if (!["native", "matched", "compulsory", "fresh", "noisy"].includes(mode) ||
      typeof adapter !== "string" || !/^[0-9a-f]{64}$/u.test(adapter)) {
    throw new Error("Invalid research partner policy");
  }
  const evidence = { mode, adapter, fixedEnglishBge: vocabularySize <= 30000 };
  if (mode !== "matched") return evidence;
  for (const sample of [reference, partner]) {
    if (sample?.pairSamples !== 128 * 128 || !Number.isFinite(sample.mean) ||
        !Number.isFinite(sample.standardDeviation) || sample.standardDeviation <= 0) {
      throw new Error("Invalid research partner geometry");
    }
  }
  const scale = reference.standardDeviation / partner.standardDeviation;
  const offset = reference.mean - partner.mean * scale;
  const transform = { scale: Number(scale.toFixed(6)), offset: Number(offset.toFixed(6)) };
  if (!(transform.scale > 0) || !Number.isFinite(transform.scale + transform.offset)) {
    throw new Error("Invalid research partner transform");
  }
  return { ...evidence, reference, partner, transform };
}

export function createBenchmarkConfiguration({
  activeAggressions,
  activePolicies,
  benchmarkReranker,
  boardWords,
  conceptAsset,
  conceptRankingEnabled,
  heldOutProtocol,
  implementationAsset,
  modelAsset,
  operativeAsset,
  options,
  partnerPolicy,
  resultsPerTargetSize,
  subscriptionClueReranker,
}) {
  const resolvedOperativeRanking = benchmarkReranker
    ? "guarded-wordnet-reranker"
    : conceptRankingEnabled
      ? "guarded-wordnet"
      : "direct";
  const comparisonPolicy = "hybrid";
  const wordReusePolicy = "fully-random";
  const configuration = {
    schemaVersion: BENCHMARK_CONFIGURATION_SCHEMA_VERSION,
    evidence: {
      split: options.split,
      splitRole:
        options.split === "test"
          ? "held-out"
          : options.split === "custom"
            ? "unspecified"
            : "tuning",
      boardOffset: options.boardOffset,
      boardCount: options.boards,
      heldOutProtocol,
    },
    implementation: implementationAsset,
    board: {
      language: options.language,
      wordSet: options.wordSet,
      wordCount: boardWords.length,
      wordContentSha256: stableFingerprint(boardWords),
      cardCount: 25,
      order: "random",
      wordReusePolicy,
      wordReuseHistoryBoards: 0,
      generationSeed: {
        deterministic: true,
        scheme:
          "Eight bytes: ASCII CODE followed by a big-endian 1-based board index.",
        firstBoardIndex: options.boardOffset,
        lastBoardIndex: options.boardOffset + options.boards - 1,
      },
    },
    game: {
      simulationContractVersion: 1,
      startingSide: "blue",
      simulatedHumanSeat: {
        side: "blue",
        role: "spymaster",
      },
      maxActionsPerGame: options.maxActions,
      forcedProgressAfterConsecutivePasses: 2,
      forcedProgressChoice: "highest-ranked-available-guess",
      fallbackClue: {
        enabled: true,
        number: 1,
        selection: "nearest-legal-indexed-clue-to-one-friendly-card",
      },
    },
    spymaster: {
      modelIndex: modelAsset,
      vocabularySize: options.candidates,
      cluePolicyVariants: activePolicies,
      comparisonPolicy,
      clueScoring: {
        current: "current-v1",
        hybrid: subscriptionClueReranker?.search ?? "hybrid-v1",
      },
      clueSelection: options.clueSelection,
      clueReranker: subscriptionClueReranker,
      clueRandomShortlistSize:
        options.clueSelection === "random" ? 4 : null,
      multiClueTolerance: options.multiTolerance,
      clueRepeatPolicy: options.clueRepeatPolicy,
      missedTargetTiming: options.missedTargetTiming,
      resultsPerTargetSize,
    },
    operative: {
      modelIndex: operativeAsset,
      ...(partnerPolicy && { partnerPolicy }),
      aggression: options.operativeAggression,
      additionalAggressionVariants: activeAggressions,
      conceptBridges: {
        playSetting:
          options.operativeRanking === "direct" ? "direct" : "guarded",
        requested: options.operativeRanking,
        resolved: resolvedOperativeRanking,
        asset: conceptRankingEnabled ? conceptAsset : null,
      },
      reranker: benchmarkReranker
        ? {
            id: benchmarkReranker.id,
            model: benchmarkReranker.definition.model,
            revision: benchmarkReranker.definition.revision,
            shortlistSize: benchmarkReranker.shortlistSize,
            adjustmentCap: benchmarkReranker.adjustmentCap,
          }
        : null,
      guessVariation: options.operativeNoise,
      guessVariationRange:
        options.operativeNoise === "standard"
          ? { minimum: -0.0275, maximum: 0.0275 }
          : { minimum: 0, maximum: 0 },
      extraGuessPolicy: options.bonusGuesses,
    },
    scoring: {
      similarityCalibration: {
        scale: options.similarityScale,
        offset: options.similarityOffset,
      },
    },
    randomness: {
      deterministic: true,
      boardSeed: "board-index",
      decisionSeed:
        "game-seed, turn-number, and event-history-length",
      operativeVariationSeed: "decision-seed",
      clueSelectionRandomized: options.clueSelection === "random",
    },
  };
  validateCanonicalConfiguration(configuration);
  return {
    configuration,
    configurationFingerprint: stableFingerprint(configuration),
    configurationLabels: configurationLabels(configuration),
  };
}

export function validateCanonicalConfiguration(
  configuration,
  label = "benchmark configuration",
) {
  if (![1, BENCHMARK_CONFIGURATION_SCHEMA_VERSION].includes(
    configuration?.schemaVersion,
  )) {
    throw new Error(
      `${label} must use configuration schema 1 or ${BENCHMARK_CONFIGURATION_SCHEMA_VERSION}.`,
    );
  }
  const requiredPaths =
    configuration.schemaVersion >= 2
      ? REQUIRED_CONFIGURATION_PATHS
      : REQUIRED_CONFIGURATION_PATHS.filter(
          (path) => path !== "spymaster.clueReranker",
        );
  const missing = requiredPaths.filter(
    (path) => readPath(configuration, path) === undefined,
  );
  if (missing.length > 0) {
    throw new Error(
      `${label} is missing required behavior fields: ${missing.join(", ")}.`,
    );
  }
  const { clueScoring, clueReranker, resultsPerTargetSize } = configuration.spymaster;
  const { partnerPolicy } = configuration.operative;
  if (partnerPolicy !== undefined) {
    const expected = partnerPolicyEvidence(partnerPolicy?.mode, partnerPolicy?.reference,
      partnerPolicy?.partner, partnerPolicy?.adapter, configuration.spymaster.vocabularySize);
    if (configuration.evidence.split !== "custom" || configuration.evidence.boardOffset < 7600 ||
        configuration.board.language !== "en" || configuration.board.wordSet !== "official" ||
        configuration.spymaster.modelIndex.id !== "bge-small" ||
        !isResearchBank(configuration.spymaster.vocabularySize, partnerPolicy.mode,
          configuration.evidence.boardOffset, clueReranker?.selector) ||
        configuration.operative.guessVariation !== (partnerPolicy.mode==="noisy" ? "standard" : "none") ||
        (["fresh","noisy"].includes(partnerPolicy.mode) &&
          (configuration.operative.modelIndex.id!=="same" || configuration.evidence.boardOffset<10000)) ||
        configuration.operative.extraGuessPolicy !== "pass" ||
        (clueReranker && partnerPolicy.adapter !== clueReranker.adapter) ||
        stableFingerprint(expected) !== stableFingerprint(partnerPolicy)) {
      throw new Error(`${label} has inconsistent research partner evidence.`);
    }
  }
  const searchIds = ["expected-friendly-prefix-v1","known-partner-prefix-v1"];
  if (searchIds.includes(clueScoring.hybrid) || clueReranker?.search) {
    if (!searchIds.includes(clueScoring.hybrid) ||
        (clueScoring.hybrid==="known-partner-prefix-v1" &&
          (!partnerPolicy || configuration.evidence.boardOffset<10000 ||
           !clueReranker?.selector?.startsWith("plan-") || clueReranker.config?.models?.[0]!=="bge")) ||
        clueReranker?.search !== clueScoring.hybrid || clueReranker.transport !== "local" ||
        !clueReranker.selector || !clueReranker.config?.models?.length ||
        !Number.isInteger(resultsPerTargetSize) || resultsPerTargetSize < 1 ||
        clueReranker.config.shortlist !== resultsPerTargetSize ||
        (clueReranker.config.packed && ![clueReranker.pack, clueReranker.decoder]
          .every(v => /^[a-f0-9]{64}$/u.test(v))) ||
        !["both","blue","red"].includes(clueReranker.side) ||
        (clueReranker.side !== "both" && (clueReranker.opposition?.scoring !== "hybrid-v1" ||
          !Number.isInteger(clueReranker.opposition?.resultsPerTargetSize))) ||
        ![clueReranker.implementation,clueReranker.manifest,clueReranker.adapter]
          .every(v => /^[a-f0-9]{64}$/u.test(v))) {
      throw new Error(`${label} has incomplete listener search evidence.`);
    }
  }
  return configuration;
}

export function stableFingerprint(value) {
  return createHash("sha256")
    .update(stableJson(value))
    .digest("hex");
}

export function configurationLabels(configuration) {
  const spymaster = configuration.spymaster;
  const operative = configuration.operative;
  const board = configuration.board;
  const evidence = configuration.evidence;
  const candidateCount = compactCount(spymaster.vocabularySize);
  const bridge = {
    direct: "direct",
    "guarded-wordnet": "concept bridges",
    "guarded-wordnet-reranker": "concept bridges + reranker",
  }[operative.conceptBridges.resolved];
  const reranker = spymaster.clueReranker
    ? `, ${spymaster.clueReranker.transport === "local" ? "local" : "CLI"} reranker ${spymaster.clueReranker.selector}`
    : "";
  const policyLabel = operative.partnerPolicy ? `, partner policy ${operative.partnerPolicy.mode}` : "";
  return {
    modelIndex: `${spymaster.modelIndex.id} ${candidateCount}`,
    board: `${board.language} ${board.wordSet}`,
    clue: `${spymaster.comparisonPolicy}, ${spymaster.clueSelection}, tolerance ${spymaster.multiClueTolerance}, repeats ${spymaster.clueRepeatPolicy}${reranker}`,
    operative: `${operative.modelIndex.id}, ${operative.aggression}, ${bridge}, variation ${operative.guessVariation}, extra ${operative.extraGuessPolicy}${policyLabel}`,
    split: `${evidence.split} ${evidence.boardCount} boards at ${evidence.boardOffset}`,
  };
}

function stableJson(value) {
  return JSON.stringify(sortValue(value));
}

function sortValue(value) {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortValue(value[key])]),
    );
  }
  return value;
}

function compactCount(value) {
  return value >= 1_000 && value % 1_000 === 0
    ? `${value / 1_000}k`
    : String(value);
}

function readPath(value, path) {
  return path
    .split(".")
    .reduce(
      (current, part) =>
        current && Object.hasOwn(current, part)
          ? current[part]
          : undefined,
      value,
    );
}
