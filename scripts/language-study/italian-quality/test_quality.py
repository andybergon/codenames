"""Offline invariants. No live requests or use of confirmation outcomes."""

import tempfile
import unittest
from contextlib import ExitStack
from pathlib import Path
from unittest.mock import patch

import numpy as np
import scoring
from evidence import decoys
from jobs import ARMS, CHECKS, VERSUS, schedule, specs
from jury import groups_for, project, public, score
from lexicon import (
    identity,
    load_columns,
    parse,
    prompts,
    request_path,
    shuffle_pairs,
    verify,
)
from pack import quantize
from quality_common import (
    LOCK,
    OLD,
    PLAN,
    START,
    TAIL,
    features,
    legal,
    load,
    sha,
    write,
)
from selection import order
from statistics_it import (
    GAME,
    OPEN,
    compare,
    duel,
    opening,
    point,
    summarize_matches,
    weights,
)
from validation import top


def cards():
    return [
        {
            "word": f"t{i}",
            "team": "friendly" if i < 9 else "enemy" if i < 17 else "assassin" if i == 24 else "neutral",
            "layoutId": 200 - i,
        }
        for i in range(25)
    ]


def offer():
    return {"clue": "prova", "number": 2, "intended": [200, 199], "weak": 199, "extra": True, "observers": {}}


class Evidence(unittest.TestCase):
    def test_strict_grades(self):
        self.assertEqual(parse("rating", "0023 4510 0123"), list(map(int, "002345100123")))
        for invalid in ("005322", "5555 4444 3126", "0123 0123 0123 0", "1234 1234 123x"):
            self.assertIsNone(parse("rating", invalid))

    def test_glosses(self):
        self.assertEqual(parse("meaning", "3|Sea| acqua,Acqua,sale, caffè"), [3, "sea", ["acqua", "sale", "caffè"]])
        self.assertIsNone(parse("meaning", "5|seal|a,b,c,d"))
        self.assertEqual(parse("meaning", "1|???|x,???"), [1, "", []])

    def test_decoy_shuffle(self):
        a = np.arange(12)[None, :].repeat(500, axis=0)
        x, d = shuffle_pairs(a)
        np.testing.assert_array_equal(x[np.arange(len(x)), d], 11)
        np.testing.assert_array_equal(np.sort(x, 1), a)
        self.assertEqual(len(np.unique(d)), 12)

    def test_all_slots_legal(self):
        col = load_columns()
        self.assertEqual(col.shape, (TAIL, 12))
        self.assertTrue((np.diff(np.sort(col, axis=1).astype(int), axis=1) > 0).all())
        self.assertTrue(np.all(legal()[START:][np.arange(TAIL)[:, None], col]))
        self.assertEqual(len(decoys()), TAIL)

    def test_all_words_seen_once(self):
        from quality_common import TERMS

        for kind in ("rating", "meaning"):
            ordered = [v.split(": ")[0] for part in prompts(kind) for v in part]
            self.assertCountEqual(ordered, TERMS[START:])

    def test_role_guards(self):
        for key in ["m3", "itbert", "use", "answer", "target", "unlisted"]:
            with self.assertRaises(ValueError):
                features(key)

    def test_request_pinning(self):
        spec = identity("rating", prompts("rating", True)[0])
        rec = load(request_path(spec))
        self.assertEqual(verify(rec, spec), rec)
        rec["result"]["r00"] = "invalid"
        with self.assertRaises(AssertionError):
            verify(rec, spec)
        self.assertIn("--ignore-user-config", spec["flags"])
        self.assertFalse(spec["fallback"] or spec["retries"])

    def test_immutable_files(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "score"
            write(f, b"1")
            write(f, b"1")
            with self.assertRaises(ValueError):
                write(f, b"2")

    def test_packing(self):
        col = np.arange(16)[None, :]
        s = np.linspace(-0.20, 1, 16)[None, :]
        raw = quantize(s, col)
        np.testing.assert_array_equal(raw & 1023, col)
        self.assertEqual(int(raw[0, 0] >> 10), 0)
        self.assertEqual(int(raw[0, -1] >> 10), 63)
        self.assertEqual(raw.nbytes, 32)
        with self.assertRaises(AssertionError):
            quantize(s, col[:, ::-1])
        with self.assertRaises(AssertionError):
            quantize(s, np.full_like(col, 2))
        with self.assertRaises(AssertionError):
            quantize(s * float("nan"), col)

    def test_rules(self):
        r = np.tile(np.arange(-1, 6, dtype="i1"), (4, 1))
        z = np.full(r.shape, 0.55, dtype="f")
        demos = {
            "START": 0,
            "grade_grid": lambda: r,
            "surface": lambda: z,
            "load": lambda _: {"uniform": "x"},
            "from_matrix": lambda *args: z,
            "features": lambda n: z,
            "aligned": lambda n: z,
            "prepare": lambda: (scoring.temperature(np.arange(4)), z, z, z, []),
            "translated_norms": lambda en: z,
        }
        with ExitStack() as context:
            for name, stub in demos.items():
                context.enter_context(patch.object(scoring, name, stub))
            results = dict(scoring.rules(scoring.RULES))
        self.assertEqual(set(results), set(scoring.RULES))
        for name, x in results.items():
            self.assertTrue(np.isfinite(x).all())
            self.assertEqual(x.dtype, np.float32)
            if name != "gloss":
                self.assertGreater(x[3, 6], x[3, 1])
            if name != "ratings":
                self.assertGreaterEqual(x[3, 6], x[0, 6])
        self.assertTrue((results["bilingual"] >= results["grounded"]).all())

    def test_reference_hashes(self):
        for name in ["filters.json", "native.json", "tail.u16"]:
            self.assertEqual(sha((OLD / name).read_bytes()), LOCK["inputs"][name])


class PublicPanel(unittest.TestCase):
    def test_role_projection(self):
        q = offer()
        before = public(cards(), 1204, q)
        fake = [dict(c, team="assassin", layoutId=1, marked=True) for c in reversed(cards())]
        after = public(fake, 1204, dict(q, intended=[], weak=None, extra=False, observers={"hint": 5}))
        self.assertEqual(before, after)
        self.assertEqual(set(before), {"remaining", "clue", "number"})
        self.assertEqual(len(before["remaining"]), 25)

    def test_deduplicate_by_public_information(self):
        a = offer()
        b = dict(offer(), intended=[199, 198])
        row = lambda o: {"board": 5, "natural": o, "pair": None, "extra": None}
        data = {"a": [row(a)], "b": [row(b)]}
        keys, locations, batches = project(data, [cards()], 5)
        self.assertEqual((len(keys), len(locations), len(batches)), (2, 1, 1))
        outcome = score(data, [cards()], keys, locations, {"model": [[["t0", "t1"]]]})
        for name, expected in [("a", 2), ("b", 1)]:
            v = outcome[name][0]["natural"]["observers"]["model"]
            self.assertEqual(v["hits"], 2)
            self.assertEqual(v["targets"], expected)

    def test_incomplete_picks_and_hazards(self):
        data = {"a": [{"board": 5, "natural": offer(), "pair": None, "extra": None}]}
        keys, locations, _ = project(data, [cards()], 5)
        score(data, [cards()], keys, locations, {"invalid": [[[]]], "bad": [[["t24", "t0"]]]})
        x = opening(data["a"], ["invalid", "bad"], "natural")
        self.assertEqual(x["bad"][0], 0.5)
        self.assertEqual(x["vet"][0], 0.5)
        self.assertEqual(x["correct"][0], 0)

    def test_do_not_share_board(self):
        a = public(cards(), 5, offer())
        _, groups = groups_for([a, dict(a, clue="test"), dict(a, number=3)])
        self.assertEqual(len(groups), 3)

    def test_assigned_pair_denominator(self):
        a = offer()
        a["observers"] = {"b": {"hits": 2, "targets": 2, "error": None, "weak": True}}
        x = opening([{"extra": a}, {"extra": None}], ["b"], "extra")
        m = point(x, OPEN)
        self.assertEqual(m["exact"], 0.5)
        self.assertEqual(m["exactIfOffered"], 1)
        self.assertEqual(m["coverage"], 0.5)


class Design(unittest.TestCase):
    def test_no_board_reuse(self):
        seen = set()
        for start, end in PLAN["boards"].values():
            sample = set(range(start, end + 1))
            self.assertTrue(sample and seen.isdisjoint(sample))
            seen.update(sample)
        self.assertGreater(min(seen), 50000)

    def test_held_out_reader(self):
        v = specs("grounded")
        self.assertEqual(set(v), set(ARMS))
        self.assertNotIn("m3", {p for *_, p in schedule("dev", v, "games", ARMS)})
        for mode, comparisons in [("duels", VERSUS), ("replication", CHECKS)]:
            jobs = schedule("test", v, mode, ARMS)
            self.assertEqual(len(jobs), len(comparisons) * 8)
            for interval, a, b, p in jobs:
                self.assertIn((interval, b, a, p), jobs)

    def test_treatment_matching(self):
        v = specs("precise")
        for a, b in [
            ("revised", "wide"),
            ("guidedNew", "guidedOld"),
            ("revisedHuman", "wideHuman"),
            ("guidedNewHuman", "guidedOldHuman"),
        ]:
            self.assertNotEqual(v[a]["bank"], v[b]["bank"])
            self.assertEqual(v[a]["policy"], v[b]["policy"])
        self.assertFalse(v["fourWide"]["policy"].get("meaning"))
        self.assertEqual(v["guidedOld"]["policy"]["meaning"], 0.4)

    def test_order(self):
        scores = {k: {"score": s, "eligible": c} for k, s, c in [("x", 4, 1), ("b", 3, 2), ("a", 3, 2)]}
        self.assertEqual(order(list(scores), scores), ["a", "b", "x"])

    def test_bootstrap(self):
        m = weights(4)
        self.assertEqual(m.shape, (10000, 4))
        np.testing.assert_allclose(m.sum(1), 1)
        x = {"exact": np.arange(4)}
        ci = compare(x, x, {"exact": OPEN["exact"]}, ["exact"])["exact"]
        self.assertEqual(ci, {"estimate": 0.0, "low": 0.0, "high": 0.0, "confidence": 0.975})

    def test_ratio_of_totals(self):
        m = {"correct": GAME["correct"]}
        v = {"turns": np.array([5, 15]), "correct": np.array([10, 15])}
        self.assertEqual(point(v, m)["correct"], 1.25)

    def test_color_pairs(self):
        def row(index, winner, v=False):
            return {"board": index, "winner": winner, "reason": "assassin" if v else "clear", "vet": int(v)}

        a = [row(1, "blue"), row(2, "red", True)]
        b = [row(1, "blue"), row(2, "blue")]
        result = summarize_matches([duel(a, b)])
        self.assertEqual((result["wins"], result["split"], result["ownVet"]), (1, 1, 1))
        self.assertEqual(result["winRate"]["estimate"], 0.25)
        with self.assertRaises(AssertionError):
            duel(a, b[::-1])

    def test_tied_lexical_rank(self):
        self.assertEqual(top(np.ones(4), [0, 1], 2), 0.5)
        self.assertEqual(top(np.array([1.0, 2.0, 3.0, 1.0]), [1, 2], 2), 1)
        self.assertEqual(top(np.array([1.0, 2.0, 3.0, 1.0]), [0], 3), 0.5)


if __name__ == "__main__":
    unittest.main()
