// Export the small public table only. The guide never needs identities, model
// tables, player data, board keys, private files or complete research reports.
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const load = (name) => JSON.parse(readFileSync("docs/evaluations/association-study/" + name + ".json"));
const screen = load("clue-screen");
const plans = load("partner-games").comparison.fresh.cells;
const sweep = load("vocabulary-games").measured;
const human = load("extra-associations").results.openings;
const select = (data, fields, project) => Object.fromEntries(fields.map((k) => [k, project(data[k])]));
const modes = ["four", "hybrid", "standalone", "union"];
const knownRates = (profiles) =>
  select(profiles, ["bge-small", "plan-greedy", "plan-wide"], (r) => r.rate);
const project = ({ profiles }) =>
  select(profiles, modes, ({ rate, vet, multi, meanTurns, early, wrong, neutral }) => ({
    rate,
    vet,
    multi,
    meanTurns,
    early,
    wrong,
    neutral,
  }));
assert.equal(screen.openings.summary.union.changed, 0);
const sweepGames = sweep[30000].profiles["bge-small"].games;
for (const { profiles } of Object.values(sweep)) {
  for (const { games } of Object.values(profiles)) assert.equal(games, sweepGames);
}
const data = {
  games: screen.boards,
  partners: select(screen.games, screen.diagnostic.names, project),
  vsFour: select(
    screen.games,
    screen.diagnostic.names,
    (g) => g.comparisons["hybrid-four"].deltas.correctCardsPerTurn,
  ),
  openings: screen.openings.boards,
  outside: screen.openings.summary.hybrid.newCue,
  knownGames: plans["bge-small"].games,
  known: knownRates(plans),
  sweepGames,
  sweep: select(sweep, Object.keys(sweep), ({ profiles }) => knownRates(profiles)),
  humanClues: human.n,
  recall: select(human.means, ["gemma", "gemini", "local", "mobile", "mobileNorms"], (r) => r.recall),
};
const path = "src/guide/results.json";
const encoded = JSON.stringify(data, null, 2) + "\n";
if (process.argv.includes("--check"))
  assert.equal(readFileSync(path, "utf8"), encoded, "Outdated guide figures");
else writeFileSync(path, encoded);
