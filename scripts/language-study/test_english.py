"""Boundary checks that use no model calls or private fixtures."""
import json
from pathlib import Path
import unittest
from unittest.mock import patch

with patch("subprocess.check_output", return_value="offline"):
    from play_cli import request, verify_output

DOC=Path("docs/evaluations/language-study")


class Decisions(unittest.TestCase):
    def setUp(self):
        self.case=dict(clue="seaside",number=2,remaining=["sand","onion","surf","apple"])

    def test_public_projection(self):
        public=request([self.case],"guess","English")
        secret={**self.case,"friendly":["onion"],"assassin":["apple"],"targets":["surf"],
                "guesses":["onion"],"history":[{"team":"blue"}],"avoid":["apple"]}
        self.assertEqual(public,request([secret],"guess","English"))
        self.assertEqual(json.loads(public)["cases"],[{"id":"0",**self.case}])

    def test_same_board_and_bad_alignment_blocked(self):
        other={**self.case,"clue":"food","remaining":self.case["remaining"][::-1]}
        with self.assertRaises(AssertionError):
            request([self.case,other],"guess","English")
        with self.assertRaises(ValueError):
            verify_output({"answers":[{"id":"1","words":["apple"]}]},1)

    def test_equal_voters(self):
        data=json.loads((DOC/"english-owners-scores.json").read_bytes())
        self.assertEqual(data["boards"],64)
        self.assertEqual(data["nValid"]+sum(sum(d.values()) for d in data["invalid"].values()),64*5)
        for author, row in data["matched"].items():
            if author not in {"astra","sol","terra"}:
                continue
            voters=row["peers"]["four"]["panel"]
            self.assertEqual(set(voters),{"astra","sol","terra"}-{author})
            self.assertNotIn(author,data["summary"][author])
            for option, field in [(author,"scores"),("four","control")]:
                values=[data["summary"][option][v]["correct"] for v in voters]
                self.assertAlmostEqual(sum(values)/2,row["peers"]["four"][field]["correct"],places=5)

    def test_totals_and_additional_triples(self):
        execution=json.loads((DOC/"execution.json").read_bytes())
        extra=json.loads((DOC/"english-triples.json").read_bytes())
        self.assertEqual(extra["n"],56)
        for name,group in execution["stages"].items():
            total=sum(x["calls"] for key,x in group.items() if key!="all")
            self.assertEqual(total,group["all"]["calls"])
            self.assertLessEqual(total,180)
            self.assertEqual(group["triples"]["cases"],extra["n"])
            self.assertEqual(group["owner"]["cases"],64)
            self.assertEqual(group["human"]["cases"],272)
            value=extra["models"][name]
            self.assertAlmostEqual(value["difference"][0],value["recall"]-extra["packed"],places=5)


if __name__=="__main__":
    unittest.main()
