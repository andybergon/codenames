"""Use the complete public board for both target and guess retrieval."""


def has_targets(turn):
    # A missing target makes this label impossible. Never put the missing
    # word back in the candidate pool. Its human guesses are still usable.
    return bool(turn["targets"]) and set(turn["targets"]) <= set(turn["remaining"])


def pool_contract(datasets):
    return dict(words="remaining", size="number of intended targets",
                excludedMissingTarget={key: sum(bool(t["targets"]) and not has_targets(t) for t in turns)
                                       for key, turns in datasets.items()},
                guessRecall="Overlap at the recorded valid guess count, retrospective only.")
