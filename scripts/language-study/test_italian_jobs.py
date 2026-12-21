"""Regression for response-file order and paired game resampling. No inference."""
import json
from pathlib import Path
import runpy
import tempfile
import unittest
from unittest.mock import patch

import numpy as np


class Jobs(unittest.TestCase):
    def test_completed_chunk_is_never_relaunched(self):
        check = runpy.run_path(str(Path(__file__).with_name("italian-check.py")))
        jobs=list(check["jobs"]("e5"))
        self.assertEqual(len(jobs),30)
        self.assertEqual(len(list(check["jobs"]("sample"))),38)
        with tempfile.TemporaryDirectory() as temp, patch("subprocess.run") as launch:
            check["run"].__globals__["ROOT"] = Path(temp)
            job=jobs[0]
            filename=Path(temp)/"games-e5-e5-bge3-10000-23001-32.json"
            self.assertEqual(check["file"](job),filename)
            rows=[dict(board=i,turns=12,winner="blue",reason="agents") for i in range(23001,23033)]
            filename.write_text(json.dumps(rows))
            check["run"](job)
            launch.assert_not_called()
            filename.write_text(json.dumps(rows[:-1]))
            with self.assertRaises(AssertionError):
                check["run"](job)
            launch.assert_not_called()
            filename.unlink()
            launch.side_effect=lambda *a,**k:filename.write_text(json.dumps(rows))
            check["run"](job)
            launch.assert_called_once()

    def test_bootstrap_uses_turn_totals(self):
        methods = runpy.run_path(str(Path(__file__).with_name("italian-results.py")))
        a, b = np.array([3,5]),np.array([6,8])
        x, y = np.array([1,7]),np.array([4,3])
        result=methods["contrast"](a,b,methods["draws"](2),(x,y))
        self.assertEqual(result["baseline"],1)
        self.assertEqual(result["candidate"],2)
        self.assertEqual(result["delta"],1)

    def test_color_swap_resampling(self):
        game = lambda i,w: dict(board=i,winner=w,vet=int(i==1))
        rows = [game(1,"blue"),game(2,"red")]
        duel = runpy.run_path(str(Path(__file__).with_name("italian-results.py")))["duel"]
        result = duel(rows,rows)
        self.assertEqual(result["interval95"],[.5,.5])
        self.assertEqual(result["wins"],2)
        self.assertEqual(result["wonOnVet"],result["lostOnVet"])


if __name__=="__main__":
    unittest.main()
