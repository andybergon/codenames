import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { choiceWeights, outcomes, loadSearch } from "./listener-search.mjs";

const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-10, `${a} vs ${b}`);
const teams = ["friendly","enemy","friendly","neutral","assassin"];
const even = outcomes([1,1,1,1,1], teams, 2);
near(even.expected, 2/5 + 2/5 * 1/4);
near(even.success, 2/5 * 1/4);
for (const role of ["wrong","neutral","vet"]) near(even[role], .3);
const unequal = outcomes([4,3,2,1,2],teams,2);
near(unequal.success, (4/12)*(2/8) + (2/12)*(4/10));
near(unequal.expected, .5 + unequal.success);
near(unequal.vet, (1-unequal.success)*2/6);
near(unequal.vet + unequal.neutral + unequal.wrong + unequal.success, 1);
const ordinary = choiceWeights([1,2,3,4,5],1.65);
const shifted = choiceWeights([51,52,53,54,55],1.65);
assert.deepEqual(ordinary,shifted);
assert.ok(outcomes(ordinary,teams,1).vet > .5);
assert.throws(() => outcomes(ordinary,teams,3),/Invalid risk/);
assert.throws(() => outcomes(ordinary,["unknown"],1),/Unknown role/);
await assert.rejects(loadSearch(".", "__proto__", []), /Unknown research policy/);

// All negative controls stop at argument parsing, before reading any cache.
for (const [options, message] of [
  [["--listener-search","four"],/custom research comparison/],
  [["--listener-search","four","--comparison-only","--board-offset","248"],/custom research comparison/],
  [["--listener-side","blue"],/requires --listener-search/],
  [["--partner-policy","native"],/custom English Core/],
  [["--listener-search","plan-cover"],/Known-partner comparisons/],
  [["--partner-policy","fresh","--comparison-only","--board-offset","7600"],/Known-partner comparisons/],
  [["--partner-policy","fresh","--comparison-only","--board-offset","11000","--candidates","3000",
    "--output",".cache/forbidden.json"],/custom English Core/],
  [["--partner-policy","fresh","--comparison-only","--board-offset","12150","--candidates","10000",
    "--listener-search","four","--output",".cache/forbidden.json"],/custom English Core/],
  [["--partner-policy","fresh","--comparison-only","--board-offset","12150","--candidates","25000",
    "--output",".cache/forbidden.json"],/custom English Core/],
  [["--partner-policy","matched","--comparison-only","--board-offset","248"],/custom English Core/],
  [["--partner-policy","compulsory","--comparison-only","--board-offset","7600",
    "--split","custom","--output",".cache/forbidden.json"],/custom English Core/],
  [["--listener-search","four","--listener-side","both-players"],/both, blue, or red/],
]) {
  const cmd = spawnSync(process.execPath, ["scripts/benchmark-play-policy.mjs", ...options], {encoding:"utf8"});
  assert.equal(cmd.status,1);
  assert.match(cmd.stderr,message);
}
const adapter = new URL("public-guesses.mjs",import.meta.url);
function publicPicks(row) {
  return spawnSync(process.execPath,[decodeURIComponent(adapter.pathname)], {
    input:JSON.stringify([row]), encoding:"utf8"
  });
}
const row = {number:2, scores:[.45,.04,.3,.2]};
assert.deepEqual(JSON.parse(publicPicks(row).stdout),[[0,2]]);
for (const field of ["team","targets","guesses","avoid"]) {
  assert.notEqual(publicPicks({...row,[field]:[0]}).status,0);
}
console.log("Listener risk, argument guards and public-only guessing checks passed.");
