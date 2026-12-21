"""Verify aggregate arithmetic without private models, credentials or board rows."""

import hashlib
import json
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
DOC = ROOT / "docs/evaluations/language-study/italian-quality"


def read(name):
    return json.loads((DOC / (name + ".json")).read_text())


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


class PublicReports(unittest.TestCase):
    def test_freeze(self):
        lock = read("freeze")
        for field in ("method", "rules", "development"):
            self.assertEqual(lock[field], digest(DOC / ("protocol.json" if field == "rules" else field + ".json")))
        self.assertEqual(lock["prior"], digest(DOC.parent / "italian-plus/selection.json"))
        for path, sha in lock["scripts"].items():
            self.assertEqual(sha, digest(HERE / path), path)
        for name in (
            "blind",
            "openings",
            "games",
            "duels",
            "replication",
            "audit",
            "checks",
            "lexical-validation",
            "timing",
            "table-timing",
        ):
            self.assertEqual(read(name)["selection"], digest(DOC / "freeze.json"), name)
        self.assertEqual(read("development")["finalOrder"][0], lock["bank"])
        self.assertEqual(lock["splits"]["overlaps"], 0)
        numbers = []
        for start, stop in read("protocol")["boards"].values():
            numbers.extend(range(start, stop + 1))
        self.assertEqual(len(numbers), len(set(numbers)))
        self.assertEqual(lock["splits"]["unique"], len(numbers))

    def test_extra_word_assignment(self):
        data = read("blind")
        n = data["boards"]
        self.assertEqual(n, 128)
        for kind, res in data["outcomes"].items():
            field = res["metric"]
            self.assertEqual(sum(res[k] for k in ("improved", "same", "declined")), n)
            self.assertEqual(res["totalAnswers"], 2 * n)
            for arm, total in res["totals"].items():
                avg = data["means"]["pooled"][kind][arm][field]
                self.assertAlmostEqual(total / (2 * n), avg, places=6)
                counts = [data["means"][reader][kind][arm][field] for reader in ["astra", "sol"]]
                self.assertAlmostEqual(sum(counts) / 2, avg, places=6)
        for name in ("blind", "openings"):
            data = read(name)
            for panel, values in data["means"].items():
                self.assertNotIn("control", values["extra"])
                for scores in values["extra"].values():
                    self.assertLessEqual(scores["exact"], scores["bothFriendly"])
                    self.assertLessEqual(scores["bothFriendly"], scores["coverage"])
                for kind, contrasts in data["paired"][panel].items():
                    for contrast, metrics in contrasts.items():
                        left, right = contrast.split("-")
                        for metric, interval in metrics.items():
                            primary = (
                                panel == "pooled"
                                and contrast == "revised-wide"
                                and (kind, metric) in {("extra", "exact"), ("natural", "correct")}
                            )
                            self.assertEqual(interval["confidence"], 0.975 if primary else 0.95)
                            self.assertLessEqual(interval["low"], interval["high"])
                            diff = values[kind][left][metric] - values[kind][right][metric]
                            self.assertAlmostEqual(diff, interval["estimate"], places=6)

    def test_secondary_checks(self):
        lock = digest(DOC / "freeze.json")
        fixed = read("fixed-pairs")
        self.assertEqual(fixed["selection"], lock)
        for file, sha in fixed["scripts"].items():
            self.assertEqual(sha, digest(HERE / file))
        control = read("openings")
        n = control["boards"]
        self.assertEqual(n, fixed["boards"])
        self.assertEqual(fixed["assigned"], round(control["means"]["outside"]["pair"]["control"]["coverage"] * n))
        for key in ["wide", "revised"]:
            self.assertLessEqual(fixed["sameClue"], fixed["bothOffered"])
            self.assertLessEqual(fixed["bothOffered"], fixed[key + "Offers"])
            self.assertLessEqual(fixed[key + "Offers"], fixed["assigned"])
        for subsets in fixed["panels"].values():
            for kind, total in [
                ("assigned", fixed["assigned"]),
                ("bothOffered", fixed["bothOffered"]),
                ("differentClues", fixed["bothOffered"] - fixed["sameClue"]),
            ]:
                if not total:
                    continue
                values = subsets[kind]
                self.assertEqual(total, values["pairs"])
                self.assertAlmostEqual(values["revised"] - values["wide"], values["difference"]["estimate"])
        coverage = read("exposure")
        self.assertEqual(coverage["selection"], lock)
        for part, panel in [("blind", "pooled"), ("openings", "outside")]:
            result = read(part)
            for arm, cases in coverage[part].items():
                for kind, tally in cases.items():
                    self.assertEqual(tally["assigned"], result["boards"])
                    self.assertEqual(sum(tally["byWordId"]), tally["fromExtra"])
                    self.assertEqual(sum(tally["distinctByWordId"]), tally["distinctExtra"])
                    self.assertLessEqual(tally["distinctExtra"], tally["fromExtra"])
                    self.assertAlmostEqual(
                        tally["fromExtra"] / tally["assigned"], result["means"][panel][kind][arm]["extra"], places=6
                    )

    def test_game_totals(self):
        games = read("games")
        totals = games["totals"]
        self.assertEqual(set(totals), {"itbert", "use", "m3", "same"})
        arms = set(read("freeze")["policies"])
        self.assertEqual(games["count"], games["boards"] * len(arms) * len(totals))
        for panel, means in games["means"].items():
            self.assertEqual(set(means), arms)
            group = set(totals) - {"same"} if panel == "outside" else {panel}
            for arm, row in means.items():

                def total(k, arm=arm, group=group):
                    return sum(totals[p][arm][k] for p in group)

                n = games["boards"] * len(group)
                self.assertAlmostEqual(row["turns"], total("turns") / n, places=6)
                self.assertAlmostEqual(row["vet"], total("vet") / n, places=6)
                for key, source in [
                    ("correct", "correct"),
                    ("extra", "tail"),
                    ("passedEarly", "early"),
                    ("opponent", "wrong"),
                    ("neutral", "neutral"),
                ]:
                    self.assertAlmostEqual(row[key], total(source) / total("turns"), places=6)
                if panel != "same":
                    self.assertEqual(total("early"), 0)

    def test_both_colors(self):
        n = read("games")["count"]
        for phase in ["duels", "replication"]:
            doc = read(phase)
            self.assertEqual(set(doc["comparisons"]), {"-".join(k) for k in read("freeze")[phase]})
            all_games = 0
            for contrast in doc["comparisons"].values():
                for group, cell in contrast.items():
                    pairs = doc["boards"] * (3 if group == "outside" else 1)
                    self.assertEqual(cell["games"], 2 * pairs)
                    self.assertEqual(cell["wonBoth"] + cell["lostBoth"] + cell["split"], pairs)
                    self.assertEqual(2 * cell["wonBoth"] + cell["split"], cell["wins"])
                    self.assertEqual(cell["completedWins"] + cell["opponentVet"], cell["wins"])
                    self.assertEqual(cell["completedLosses"] + cell["ownVet"] + cell["wins"], cell["games"])
                    self.assertAlmostEqual(cell["wins"] / cell["games"], cell["winRate"]["estimate"], places=6)
                    if group != "outside":
                        all_games += cell["games"]
                for key in ["wins", "losses", "games", "ownVet", "opponentVet"]:
                    self.assertEqual(contrast["outside"][key], sum(contrast[g][key] for g in ("m3", "use", "itbert")))
            self.assertEqual(doc["count"], all_games)
            n += all_games
        self.assertEqual(n, read("checks")["validatedGames"])
        self.assertEqual(n, read("audit")["fullGames"])

    def test_budget_and_tables(self):
        lock = read("freeze")
        plan = read("protocol")
        audit = read("audit")
        self.assertEqual(audit["retries"], 0)
        self.assertEqual(audit["meteredUsd"], 0)
        for name, value in audit["requests"].items():
            cap = plan["sources"]["maxCalls"] if name == "terra" else plan["blind"]["maxCallsPerSelector"]
            self.assertGreater(value, 0)
            self.assertLessEqual(value, cap)
        timing = read("table-timing")
        self.assertEqual(timing["script"], digest(HERE / "table-timing.mjs"))
        self.assertEqual(set(timing["results"]), set(lock["policies"]))
        for key, row in timing["results"].items():
            self.assertEqual(row["trials"], row["boards"] * 2)
            self.assertEqual(row["agreement"], 1)
            self.assertGreaterEqual(row["p95Ms"], row["medianMs"])
            if key in read("timing")["results"]:
                self.assertEqual(row["choices"], read("timing")["results"][key]["choices"])
        store = read("timing")["storage"]
        self.assertEqual(store["revised"]["sha256"], lock["tables"][lock["bank"] + "/owner.u16"])
        self.assertEqual(store["prior"]["bytes"], 20000 * 16 * 2)
        self.assertEqual(store["revised"]["bytes"], 20000 * 16 * 2)
        self.assertEqual(store["revisedExtraGzip"], sum(store[x]["gzip"] for x in ("prior", "revised", "shard")))

    def test_fallback(self):
        plan = read("fallback-plan")
        data = read("fallback")
        self.assertEqual(data["selection"], digest(DOC / "freeze.json"))
        self.assertEqual(data["plan"], digest(DOC / "fallback-plan.json"))
        for name, checksum in data["scripts"].items():
            self.assertEqual(checksum, digest(HERE / name))
        begin, end = plan["boards"]
        self.assertEqual(data["boards"], end - begin + 1)
        self.assertGreater(begin, max(b for a, b in read("protocol")["boards"].values()))
        self.assertEqual(data["againstEarlierSeeds"], begin)
        self.assertEqual(data["fallbackOffers"], data["wideOffers"] + data["revisedOffers"] - data["bothOffered"])
        self.assertLessEqual(data["fallbackOffers"], data["assigned"])
        for panel, row in data["panels"].items():
            for kind, values in row.items():
                for label in ["wide", "revised", "fallback"]:
                    self.assertLessEqual(values[label], data[label + "Offers"] / data["assigned"] + 1e-6)
                    if panel == "outside":
                        others = [data["panels"][k][kind][label] for k in ("m3", "use", "itbert")]
                        self.assertAlmostEqual(values[label], sum(others) / 3, places=6)
                for label in ("wide", "revised"):
                    delta = values["fallback-" + label]
                    self.assertAlmostEqual(delta["estimate"], values["fallback"] - values[label], places=6)
                self.assertGreaterEqual(values["fallback"], values["revised"])

    def test_fresh_blind_sample(self):
        plan = read("repeat-plan")
        data = read("repeat")
        self.assertEqual(data["selection"], digest(DOC / "freeze.json"))
        self.assertEqual(data["plan"], digest(DOC / "repeat-plan.json"))
        self.assertEqual(data["boards"], plan["boards"][1] - plan["boards"][0] + 1)
        self.assertGreater(plan["boards"][0], read("fallback-plan")["boards"][1])
        for file, sha in data["scripts"].items():
            self.assertEqual(sha, digest(HERE / file))
        self.assertEqual((data["meteredUsd"], data["retries"], data["fallbacks"]), (0, 0, 0))
        for model, run in data["execution"].items():
            self.assertEqual(run["calls"], data["callsPerReader"])
            self.assertEqual(data["previousPerReader"], read("audit")["requests"][model])
            self.assertLessEqual(
                run["calls"] + data["previousPerReader"], read("protocol")["blind"]["maxCallsPerSelector"]
            )
        for task, metric in [("natural", "correct"), ("extra", "exact")]:
            for a, row in data["means"]["pooled"][task].items():
                by_reader = [data["means"][reader][task][a][metric] for reader in ("astra", "sol")]
                self.assertAlmostEqual(sum(by_reader) / 2, row[metric], places=6)
            for pair, stats in data["paired"]["pooled"][task].items():
                a, b = pair.split("-")
                row = data["means"]["pooled"][task]
                self.assertAlmostEqual(row[a][metric] - row[b][metric], stats[metric]["estimate"], places=6)
                self.assertEqual(stats[metric]["confidence"], 0.975 if b == "wide" else 0.95)

    def test_same_target_followup(self):
        plan = read("matched-plan")
        data = read("matched")
        self.assertEqual(data["selection"], digest(DOC / "freeze.json"))
        self.assertEqual(data["plan"], digest(DOC / "matched-plan.json"))
        for file, sha in data["scripts"].items():
            self.assertEqual(digest(HERE / file), sha)
        self.assertEqual(data["boards"], plan["boards"][1] - plan["boards"][0] + 1)
        self.assertGreater(plan["boards"][0], read("repeat-plan")["boards"][1])
        self.assertLessEqual(data["assigned"], data["boards"])
        self.assertEqual(data["offers"], data["revisedOffers"] + data["wideOffers"])
        self.assertEqual(data["distinct"], data["offers"] - data["sameClue"])
        self.assertEqual(data["fallbackOffers"], data["offers"] - data["bothOffered"])
        self.assertLessEqual(data["fallbackOffers"], data["assigned"])
        self.assertEqual((data["meteredUsd"], data["retries"], data["fallbacks"]), (0, 0, 0))
        repeat = read("repeat")
        self.assertEqual(data["previousPerReader"], repeat["previousPerReader"] + repeat["callsPerReader"])
        for run in data["execution"].values():
            self.assertEqual(run["calls"], data["callsPerReader"])
            self.assertLessEqual(
                run["calls"] + data["previousPerReader"], read("protocol")["blind"]["maxCallsPerSelector"]
            )
        for group, parts in {"pooled": ["astra", "sol"], "outside": ["itbert", "use", "m3"], "same": ["same"]}.items():
            for kind, n in [
                ("assigned", data["assigned"]),
                ("bothOffered", data["bothOffered"]),
                ("differentClues", data["bothOffered"] - data["sameClue"]),
            ]:
                if n == 0:
                    continue
                values = data["panels"][group][kind]
                self.assertEqual(values["pairs"], n)
                for variant in ["wide", "revised", "fallback"]:
                    all_values = [data["panels"][name][kind][variant] for name in parts]
                    self.assertAlmostEqual(values[variant], sum(all_values) / len(parts), places=6)
                    if kind == "assigned":
                        self.assertLessEqual(
                            round(values[variant] * n * len(parts)), data[variant + "Offers"] * len(parts)
                        )
                for other in ["revised", "fallback"]:
                    e = values[other + "-wide"]
                    self.assertAlmostEqual(values[other] - values["wide"], e["estimate"], places=6)
                    self.assertEqual(e["confidence"], 0.95)
                if kind != "assigned":
                    self.assertEqual(values["revised"], values["fallback"])

    def test_supplement(self):
        extra = read("supplement")
        self.assertEqual(extra["selection"], digest(DOC / "freeze.json"))
        self.assertEqual(extra["script"], digest(HERE / "supplement.py"))
        for k, v in extra["plans"].items():
            self.assertEqual(v, digest(DOC / (k + "-plan.json")))
        arms = set(read("sensitivity-plan")["scoreFiles"])
        self.assertEqual(extra["additionalRequests"], 0)
        self.assertEqual(arms | {read("freeze")["bank"]}, set(read("development")["ranking"]))
        actual = extra["sensitivity"]["count"]
        self.assertEqual(actual, 4 * len(arms) * read("games")["boards"])
        for group, results in extra["sensitivity"]["scores"].items():
            self.assertEqual(set(results), arms | {"wide", "revised"})
            for name in ("wide", "revised"):
                self.assertEqual(results[name]["games"], read("games")["means"][group][name])
                for kind in ("natural", "pair", "extra"):
                    self.assertEqual(results[name][kind], read("openings")["means"][group][kind][name])
        for phase in ["duels", "replication"]:
            panels = extra[phase]["comparisons"]
            self.assertEqual(set(panels), {"gloss-" + name for name in read("gloss-plan")["opponents"]})
            total = 0
            for groups in panels.values():
                for name, row in groups.items():
                    self.assertEqual(row["games"], 2 * read(phase)["boards"] * (3 if name == "outside" else 1))
                    self.assertEqual(row["wins"], row["wonBoth"] * 2 + row["split"])
                    self.assertEqual(row["wins"], row["completedWins"] + row["opponentVet"])
                    self.assertEqual(row["games"], row["wins"] + row["completedLosses"] + row["ownVet"])
                    self.assertAlmostEqual(row["wins"] / row["games"], row["winRate"]["estimate"], places=6)
                    if name != "outside":
                        total += row["games"]
            self.assertEqual(total, extra[phase]["count"])
            actual += total
        self.assertEqual(actual, extra["validatedGames"])

    def test_report_chart(self):
        chart = (DOC / "comparison.html").read_text()
        raw = chart.split('id="results">')[1].split("</script>")[0]
        payload = json.loads(raw)
        extra = read("supplement")
        self.assertEqual(payload["count"], read("checks")["validatedGames"] + extra["validatedGames"])
        self.assertEqual(
            set(payload["labels"]), set(read("freeze")["policies"]) | set(read("sensitivity-plan")["scoreFiles"])
        )
        self.assertEqual(payload["fallbackBoards"], read("fallback")["assigned"])
        match = read("matched")
        for key, value in payload["matched"].items():
            self.assertEqual(match[key], value)
        repeat = read("repeat")
        for key, panel in payload["readingRepeat"].items():
            self.assertEqual(panel["n"], repeat["boards"])
            self.assertEqual(panel["againstCurrent"], repeat["paired"][key]["natural"]["revised-control"]["correct"])
            for candidate, values in panel["values"].items():
                self.assertEqual(values[0], repeat["means"][key]["natural"][candidate]["correct"])
                self.assertEqual(values[2], repeat["means"][key]["extra"].get(candidate, {}).get("exact"))
        for key, panel in payload["panels"].items():
            report = read("blind" if key in ("pooled", "astra", "sol") else "openings")
            original = report["means"][key]
            self.assertEqual(panel["n"], report["boards"])
            part = "blind" if key in ("pooled", "astra", "sol") else "openings"
            if part == "openings":
                self.assertEqual(panel["fixed"], read("fixed-pairs")["panels"][key]["assigned"])
                self.assertEqual(panel["fallback"], read("fallback")["panels"][key]["exact"])
                for arm, v in extra["sensitivity"]["scores"][key].items():
                    for kind in ("natural", "pair", "extra"):
                        original[kind][arm] = v[kind]
            self.assertEqual(set(panel["values"]), set(original["natural"]))
            counts = read("exposure")[part]
            self.assertEqual(
                panel["distinct"], {arm: counts[arm]["natural"]["distinctExtra"] for arm in ["wide", "revised"]}
            )
            for name, metrics in panel["values"].items():
                self.assertEqual(
                    metrics,
                    [
                        original[kind].get(name, {}).get(m)
                        for kind, m in [
                            ("natural", "correct"),
                            ("pair", "exact"),
                            ("extra", "exact"),
                            ("natural", "extra"),
                            ("natural", "vet"),
                            ("extra", "coverage"),
                        ]
                    ],
                )
        for phase, idx in [("duels", 0), ("replication", 1)]:
            for contrast, result in (read(phase)["comparisons"] | extra[phase]["comparisons"]).items():
                for key, row in result.items():
                    entry = payload["duels"][contrast][idx][key]
                    self.assertEqual(
                        entry,
                        row["winRate"]
                        | {
                            "n": row["games"],
                            **{
                                stat: row[stat]
                                for stat in ("wins", "completedWins", "completedLosses", "ownVet", "opponentVet")
                            },
                        },
                    )
        for speaker, rows in read("games")["means"].items():
            rows.update({k: v["games"] for k, v in extra["sensitivity"]["scores"][speaker].items()})
            for strategy, values in rows.items():
                keys = ["correct", "turns", "extra", "passedEarly", "vet", "opponent", "neutral", "multi"]
                self.assertEqual(payload["games"][speaker][strategy], [values[k] for k in keys])


if __name__ == "__main__":
    unittest.main()
