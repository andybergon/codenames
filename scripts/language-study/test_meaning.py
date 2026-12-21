"""The blind Italian comparison must be reproducible without a subscription."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

with patch("subprocess.check_output", return_value="offline"):
    import meaning_study as study
    import meaning_panel as panel
from decision_metrics import tally, valid_guess


class Meaning(unittest.TestCase):
    def boards(self, secret):
        def row(i, clue):
            return dict(board=i, clue=clue, number=2, intended=[secret],
                        cards=[dict(word=f"c{i}x{j}",team=secret) for j in range(25)])
        return {k:[row(i,clue) for i in range(panel.FIRST,panel.LAST+1)]
                for k,clue in (("e5","uno"),(study.PRIOR,"due"),("new","uno"))}

    def test_blind_projection_and_deduplication(self):
        cases,keys = panel.project(self.boards("assassin"))
        self.assertEqual((cases,keys),panel.project(self.boards("friendly")))
        self.assertEqual(len(cases),panel.SIZE*2)
        for i in range(panel.SIZE):
            self.assertEqual(keys["e5",i],keys["new",i])
            self.assertNotEqual(keys["e5",i],keys[study.PRIOR,i])
        for batch in panel.batches(cases):
            self.assertTrue(all(set(t)=={"remaining","number","clue"} for t in batch))
            self.assertEqual(len(batch),len({tuple(t["remaining"]) for t in batch}))

    def test_never_repeat_an_interrupted_or_unknown_request(self):
        cases,_ = panel.project(self.boards("friendly"))
        with tempfile.TemporaryDirectory() as tmp, patch.object(panel,"BANK",Path(tmp)), \
                patch.object(panel.cli,"BANK",Path(tmp)), patch.object(panel.cli,"invoke") as invoke, \
                patch.object(panel,"capacity",return_value=1), \
                patch.object(panel.cli,"VERSION","codex-cli 0.179.0"):
            ident = panel.cli.identity(panel.MODELS[0],cases[:8],"guess","Italian")
            flag = panel.cli.path_for(ident).with_suffix(".inflight")
            flag.touch()
            with self.assertRaises(FileExistsError):
                panel.collect(cases,True)
            flag.with_suffix(".stop").touch()
            with self.assertRaises(AssertionError):
                panel.collect(cases,True)
            invoke.assert_not_called()

    def test_reject_invalid_and_stop_on_first_miss(self):
        t = dict(remaining=["a","b","c","d"],number=3)
        for words in (["a","b"],["a","b","b"],["a","b","x"]):
            self.assertEqual(valid_guess(t,dict(words=words)),[])
        cards = [dict(word=c,team="assassin" if c=="b" else "friendly") for c in t["remaining"]]
        offer = dict(words=["a","c","d"],number=3,error=None)
        result = tally(cards,offer,["a","b","c"])
        self.assertEqual(result["correct"],1)
        self.assertTrue(result["vet"])
        self.assertEqual(result["targetRecall"],2/3)
        self.assertTrue(tally(cards,offer,[])["badRank"])

    def test_new_seeds_and_full_matrix(self):
        with patch.dict(study.STUDY["games"].__globals__, {"validate":lambda _:None}):
            batches = [list(study.jobs(a)) for a in ("e5",study.PRIOR,"new")]
        self.assertEqual(list(map(len,batches)),[60,60,84])
        self.assertEqual(len({study.CHECK["file"](job) for group in batches for job in group}),204)
        for group in batches:
            for a,b,_,start,count,depth in group:
                end = 27256 if depth==10000 else 27096
                low,high = (27001,end) if a==b else (27401,27528)
                self.assertTrue(low<=start<=start+count-1<=high<panel.FIRST)


if __name__=="__main__":
    unittest.main()
