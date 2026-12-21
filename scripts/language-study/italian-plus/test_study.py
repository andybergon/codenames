"""Fast checks independent of private data, subscription quota and model caches."""
import unittest
import numpy as np
from batch import ARMS, PLAN
from metrics import ci, columns, contrast, measure_open, outcome, ratios, pool
from switch import POLICIES, SWITCH


class Design(unittest.TestCase):
    def test_isolated_changes(self):
        self.assertEqual(list(POLICIES),ARMS)
        for key in ["control","human","four","fourHuman"]:
            wide = {"control":"wide","human":"wideHuman","four":"fourWide","fourHuman":"all"}[key]
            self.assertEqual(dict(POLICIES[key],depth=30000),POLICIES[wide])
        for a,b in [("control","human"),("four","fourHuman"),("wide","wideHuman"),("fourWide","all")]:
            self.assertEqual(dict(POLICIES[a],signal=POLICIES["human"]["signal"],
                                   operative=POLICIES["human"]["operative"]),POLICIES[b])
        self.assertEqual(SWITCH["switch1_10"],dict(POLICIES["four"],switchAfter=1))

    def test_no_reused_board(self):
        seen = set()
        for v in PLAN["boards"].values():
            if isinstance(v,list):
                group = set(range(v[0],v[1]+1))
                self.assertTrue(group.isdisjoint(seen))
                seen |= group

    @staticmethod
    def offer(n, hits, targets, error=None):
        d = dict(hits=hits, targets=targets, error=error, weak=targets>0)
        return dict(number=n,extra=False,observers={"a":d,"b":dict(d,targets=0)})

    def test_denominators(self):
        offers = [self.offer(2,2,2),self.offer(2,1,1,"neutral"),self.offer(2,0,1,"assassin"),
                  self.offer(1,1,1)]
        x = columns([outcome(c,"a") for c in offers])
        values = ratios(x)
        self.assertEqual(values["correct"],1)
        self.assertEqual(values["multi"],.75)
        self.assertEqual(values["second"],.5)
        self.assertEqual(values["firstTwoRate"],2/3)
        self.assertEqual(values["exact"],1/3)
        self.assertEqual(values["both"],.25)
        self.assertEqual(values["vet"],.25)
        self.assertEqual(values["wrong"],0)
        self.assertEqual(values["neutral"],.25)
        self.assertEqual(contrast(x,x,["correct"])["correct"],[0,0,0])
        self.assertEqual(ci(1,np.ones(10)),[1,1,1])

    def test_reader_unit_and_missing_pair(self):
        rows = [dict(pair=self.offer(2,2,2)),dict(pair=None)]
        x = measure_open(rows,["a","b"],"pair")
        self.assertEqual(len(x["correct"]),2)
        self.assertEqual(ratios(x)["exact"],.5)
        self.assertEqual(ratios(x)["coverage"],.5)
        self.assertEqual(ratios(x)["both"],.5)
        self.assertEqual(ratios(x)["correct"],1)
        self.assertIsNone(ratios(columns([outcome(None,"a")]))["second"])

    def test_aggregate_games_by_turn(self):
        common = dict(multi=1,tail=0,firstTwo=1,twos=1,both=0,wrong=0,neutral=0,forced=0,
                      early=0,rescue=0,declared=6)
        a = columns([{**common,"pass":1,"correct":6,"turns":4,"vet":0},
                     {**common,"pass":0,"correct":4,"turns":6,"vet":1}])
        b = pool([a,a])
        self.assertEqual(ratios(b)["correct"],1)
        self.assertEqual(ratios(b)["vet"],.5)
        self.assertEqual(ratios(b)["vetPerTurn"],.1)


if __name__=="__main__":
    unittest.main()
