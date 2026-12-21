// Separate the quality of the clue from the choice of which pair to target.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeBoard } from "../italian-runtime.mjs";
import { bindOwner, guesses, visible } from "./binding.mjs";

const {policies, cases, readers} = JSON.parse(readFileSync(0, "utf8"));
const owners = await Promise.all(policies.map(async policy => (await bindOwner(policy,true)).choose));
const result = [];
for (const {board, targets} of cases) {
  const {cards} = makeBoard(board);
  assert.equal(new Set(targets).size,2);
  assert.ok(targets.every(id=>cards.find(c=>c.layoutId===id).team==="friendly"));
  // The unselected friendly cards remain in view as distractors for both
  // clue givers. Only the two reference targets can be selected as friendly.
  const limited = cards.map(c=>c.team==="friendly" && !targets.includes(c.layoutId) ? {...c,team:"neutral"} : c);
  assert.equal(limited.filter(c=>c.team==="friendly").length,2);
  assert.deepEqual(visible(limited),visible(cards));
  const proposals = owners.map(choose=>choose(limited,[],[],true).pair);
  const hits = proposals.map(pair => {
    if (!pair) return null;
    assert.ok(pair.extra && pair.number===2);
    assert.deepEqual(new Set(pair.intended),new Set(targets));
    return readers.map(reader=>{
      const picks=guesses(cards,pair.clue,reader).slice(0,2).map(c=>c.layoutId);
      assert.equal(new Set(picks).size,2);
      return Number(picks.every(id=>targets.includes(id)));
    });
  });
  const same = proposals.every(Boolean) && proposals[0].clue===proposals[1].clue;
  if (same) assert.deepEqual(hits[0],hits[1]);
  result.push({board,hits,same});
}
process.stdout.write(JSON.stringify(result));
