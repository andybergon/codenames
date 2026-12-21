// Compare the language and embedding readers on identical, fixed targets.
import assert from "node:assert/strict";
import { makeBoard } from "../italian-runtime.mjs";
import { read, sha } from "../italian-plus/frozen.mjs";
import { bindOwner, guesses, visible } from "./binding.mjs";
import { docs, plan } from "./sparse.mjs";

const check = process.argv[2] === "check";
assert.ok(check || process.argv[2] === "sample");
const [start,last] = check ? [plan.boards.openings[0],plan.boards.openings[0]+15] : read(docs+"matched-plan.json").boards;
const {policies} = read(docs+"freeze.json");
const first = (await bindOwner(policies.control)).choose;
const old = (await bindOwner(policies.wide,true)).choose;
const revised = (await bindOwner(policies.revised,true)).choose;
const fingerprints = new Set();
const fingerprint = cards=>sha(cards.map(c=>c.word).sort().join("\n"));
const trials = [];
for (let seed=start;seed<=last;seed++) {
  const {cards} = makeBoard(seed);
  fingerprints.add(fingerprint(cards));
  const pair = first(cards,[],[],true).pair;
  if (!pair) continue;
  const ids = new Set(pair.intended);
  const fixed = cards.map(c=>c.team==="friendly" && !ids.has(c.layoutId) ? {...c,team:"neutral"} : c);
  const targets = fixed.filter(c=>c.team==="friendly").map(c=>c.word.toLowerCase());
  assert.equal(new Set(targets).size,2);
  assert.deepEqual(visible(fixed),visible(cards));
  const offers = [old,revised].map(choose=>{
    const pick = choose(fixed,[],[],true).pair;
    if (!pick) return null;
    assert.ok(pick.number===2 && pick.extra);
    assert.deepEqual(new Set(pick.intended),ids);
    const hits = [...plan.readers,"same"].map(p=>{
      const top = guesses(cards,pick.clue,p).slice(0,2);
      assert.equal(new Set(top.map(c=>c.layoutId)).size,2);
      const error = top.find(c=>!ids.has(c.layoutId));
      if (!error) return 1;
      return cards.find(c=>c.layoutId===error.layoutId).team==="assassin" ? -1 : 0;
    });
    return {clue:pick.clue,number:2,hits};
  });
  trials.push({seed,cards:visible(cards),targets,offers});
}
assert.equal(fingerprints.size,last-start+1);
if (!check) {
  assert.ok(start>read(docs+"repeat-plan.json").boards[1]);
  for (let seed=0;seed<start;seed++) assert.ok(!fingerprints.has(fingerprint(makeBoard(seed).cards)));
}
process.stdout.write(JSON.stringify({start,last,words:sha([...fingerprints].join("\n")),trials}));
