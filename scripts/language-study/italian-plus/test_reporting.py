"""Run using committed aggregates only. Do not rely on any private cache."""
from pathlib import Path
import unittest

from batch import ARMS, DOC, PLAN, READERS, load
from chart import build, chart_data
from geometry import sha


class Evidence(unittest.TestCase):
    def test_hashes(self):
        manifest=load(DOC/"audit.json")
        for path,digest in manifest["files"].items():
            f=Path(path)
            self.assertFalse(f.is_absolute() or ".." in f.parts or ".cache" in f.parts)
            self.assertEqual(sha(f.read_bytes()),digest,path)
        self.assertEqual(manifest["rescored"],512*8*3*2)
        self.assertEqual(manifest["totalGames"],sum(manifest[k] for k in
            ["regularGames","duels","extensionGames","replicationGames"]))
        self.assertEqual(manifest["totalGames"],40960)

    def test_blind_calls_and_repeated_boards(self):
        blind=load(DOC/"blind.json")
        req=blind["requests"]
        self.assertEqual(req["offers"],2*len(ARMS)*blind["boards"])
        self.assertLess(req["unique"],req["offers"])
        self.assertEqual(req["meteredUsd"],0)
        self.assertEqual(req["retries"]+req["fallbacks"],0)
        for k,r in req["execution"].items():
            self.assertEqual(r["invalid"],0,k)
            self.assertEqual(r["calls"]*PLAN["blind"]["batch"],req["unique"])
        self.assertEqual(blind["commonPairs"],blind["boards"])

    def test_openings(self):
        for name in ["openings","blind"]:
            summary=load(DOC/(name+".json"))
            n=summary["boards"]*len(summary["readers"])
            for kind in ["pair","natural"]:
                s=summary[kind]
                self.assertEqual(set(s["scores"]),set(ARMS))
                for key,r in s["scores"].items():
                    c=r["counts"]
                    self.assertEqual(c["offered"],n)
                    self.assertAlmostEqual(r["correct"],c["correct"]/n,delta=.000001)
                    self.assertAlmostEqual(r["second"],c["both"]/c["firstTwo"],delta=.000001)
                    self.assertAlmostEqual(r["exact"],c["exact"]/c["twos"],delta=.000001)
                    self.assertGreaterEqual(r["completeTwo"],r["exact"])
                    self.assertEqual(c["bad"],0)
                    if kind=="pair":
                        self.assertEqual(c["twos"],n)
                    if key=="control":
                        continue
                    ci=s["paired95"]["control to "+key]
                    self.assertAlmostEqual(ci["correct"][0],r["correct"]-s["scores"]["control"]["correct"],delta=.000002)
                    if "primary9875" in ci:
                        self.assertLessEqual(ci["primary9875"][1],ci["correct"][1])
                        self.assertGreaterEqual(ci["primary9875"][2],ci["correct"][2])

    def test_new_words(self):
        parts=load(DOC/"depth-diagnostics.json")
        for panel,item in [("blind","blind"),("outside","openings")]:
            data=load(DOC/(item+".json"))
            for k in ["pair","natural"]:
                for name,r in parts[panel][k].items():
                    n=r["boards"]
                    self.assertEqual(r["additional"]["boards"]+r["prefix"]["boards"],n)
                    self.assertEqual(n,data["boards"])
                    delta=sum(r[t]["correct"]["change95"][0]*r[t]["boards"]/n for t in ["additional","prefix"])
                    self.assertAlmostEqual(delta,data[k]["paired95"][name]["correct"][0],delta=.000002)

    def test_duels(self):
        first=load(DOC/"duels.json")["challengers"]
        extra=load(DOC/"additional-duels.json")["challengers"]
        self.assertTrue(set(first).isdisjoint(extra))
        self.assertEqual(set(first)|set(extra),set(ARMS[1:])|{"switch1_10"})
        more=load(DOC/"replication.json")["matches"]
        for entry in [*first.values(),*extra.values(),*more.values()]:
            for label,r in entry.items():
                self.assertEqual(r["games"],2*r["boards"]*(3 if label=="transfer" else 1))
                self.assertEqual(r["wins"]+r["losses"],r["games"])
                self.assertEqual(r["winsByCards"]+r["winsByVet"],r["wins"])
                self.assertEqual(r["lossesByCards"]+r["lossesByVet"],r["losses"])
                self.assertAlmostEqual(r["wins"]/r["games"],r["win95"][0],delta=.000001)
                self.assertAlmostEqual((r["winsStarting"]+r["winsSecond"])/2,r["win95"][0],delta=.000002)
            if "transfer" in entry:
                self.assertEqual(entry["transfer"]["wins"],sum(entry[p]["wins"] for p in READERS))

    def test_chart(self):
        self.assertEqual((DOC/"comparison.html").read_text(),build())
        by_key={s["tab"]:s for s in chart_data()["series"]}
        self.assertEqual(len(by_key["Openings"]["values"]),len(ARMS))
        self.assertEqual(by_key["Wins"]["values"][0],[.5,.5])
        self.assertEqual(by_key["Follow-up"]["matches"][0]["wins"],891)
        self.assertEqual(by_key["Exact pair"]["values"][-1][1],load(DOC/"blind.json")["pair"]["scores"]["all"]["exact"])

    def test_ledger(self):
        ledger=(DOC.parent.parent/"association-study"/"ledger.md").read_text()
        for key in ["it-four","it-wide","it-padova","it-combined"]:
            report=load(DOC/(key+"-report.json"))
            self.assertEqual(ledger.count("llm-benchmark:"+report["run"]["id"]+":start"),1)
            self.assertEqual(report["budget"]["actualCostUsd"],0)
            for x in report["artifacts"]:
                self.assertEqual(sha(Path(x["path"]).read_bytes()),x["sha256"])


if __name__=="__main__":
    unittest.main()
