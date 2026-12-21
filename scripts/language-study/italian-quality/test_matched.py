"""Check denominators without reading any evaluation answers."""

import unittest

from matched import summarize


class MatchedPairs(unittest.TestCase):
    def setUp(self):
        good = {"hits": [1, 1, 1, 1]}
        bad = {"hits": [-1, 0, 0, 1]}
        sides = [(good, bad), (good, None), (None, good), (None, None), (good, good)]
        self.trials = [{"targets": ["x", "y"], "offers": v} for v in sides]
        self.keys = {(0, 0): 0, (0, 1): 1, (1, 0): 2, (2, 1): 3, (4, 0): 4, (4, 1): 4}
        self.locations = [(0, i) for i in range(5)]
        right, wrong = ["y", "x"], ["x", "z"]
        self.answers = {"astra": [[right, wrong, right, right, right]], "sol": [[[], right, right, right, right]]}
        self.results = summarize(self.trials, self.keys, self.locations, self.answers)

    def test_assigned_includes_missing_and_invalid(self):
        stats = self.results
        self.assertEqual(stats["wideOffers"], 3)
        self.assertEqual(stats["revisedOffers"], 3)
        self.assertEqual(stats["bothOffered"], 2)
        self.assertEqual(stats["sameClue"], 1)
        self.assertEqual(stats["fallbackOffers"], 4)
        scores = stats["panels"]["pooled"]["assigned"]
        self.assertEqual(scores["pairs"], 5)
        self.assertEqual(scores["wide"], 0.5)
        self.assertEqual(scores["revised"], 0.5)
        self.assertEqual(scores["fallback"], 0.7)
        self.assertEqual(scores["revised-wide"]["estimate"], 0)
        self.assertAlmostEqual(scores["fallback-wide"]["estimate"], 0.2)

    def test_paired_fallback_uses_new_clue_even_when_wrong(self):
        stats = self.results["panels"]
        self.assertEqual(stats["astra"]["differentClues"]["fallback"], 0)
        self.assertEqual(stats["pooled"]["differentClues"]["pairs"], 1)
        self.assertEqual(stats["sol"]["bothOffered"]["pairs"], 2)
        self.assertEqual(stats["outside"]["assigned"]["wide"], 0.6)
        self.assertEqual(stats["outside"]["assigned"]["revised"], 0.4)
        self.assertEqual(stats["outside"]["assigned"]["fallback"], 0.6)
        self.assertEqual(stats["same"]["assigned"]["fallback"], 0.8)
