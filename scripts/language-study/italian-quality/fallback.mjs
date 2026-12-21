// Constrain clue selection to the same pair on every board and never pass a key to a guesser.
import assert from "node:assert/strict";
import { makeBoard } from "../italian-runtime.mjs";
import { sha, read } from "../italian-plus/frozen.mjs";
import { bindOwner, guesses, visible } from "./binding.mjs";
import { docs, plan } from "./sparse.mjs";

const check = process.argv[2] === "check";
assert.ok(check || process.argv[2] === "fresh");
const {policies} = read(docs+"freeze.json");
const first = (await bindOwner(policies.control)).choose;
const old = (await bindOwner(policies.wide,true)).choose;
const next = (await bindOwner(policies.revised,true)).choose;
const readers = [...plan.readers,"same"];
const [start,last] = check ? plan.boards.openings : read(docs+"fallback-plan.json").boards;
const sets = new Set();
const fingerprint = cards => sha(cards.map(c=>c.word).sort().join("\n"));
const values=[];
for (let seed=start;seed<=last;seed++) {
  const {cards} = makeBoard(seed);
  sets.add(fingerprint(cards));
  const offer=first(cards,[],[],true).pair;
  if (!offer) continue;
  const target=new Set(offer.intended);
  assert.equal(target.size,2);
  const fixed=cards.map(c=>c.team==="friendly" && !target.has(c.layoutId) ? {...c,team:"neutral"} : c);
  assert.equal(fixed.filter(c=>c.team==="friendly").length,2);
  assert.deepEqual(visible(fixed),visible(cards));
  function outcome(owner) {
    const pick=owner(fixed,[],[],true).pair;
    if (!pick) return null;
    assert.ok(pick.number===2 && pick.extra);
    assert.deepEqual(new Set(pick.intended),target);
    return readers.map(reader=>{
      const [a,b]=guesses(cards,pick.clue,reader);
      assert.notEqual(a.layoutId,b.layoutId);
      const firstWrong=[a,b].find(c=>!target.has(c.layoutId));
      if (!firstWrong) return 1;
      return fixed.find(c=>c.layoutId===firstWrong.layoutId).team==="assassin" ? -1 : 0;
    });
  }
  values.push([outcome(old),outcome(next)]);
}
assert.equal(sets.size,last-start+1);
if (!check) {
  assert.ok(Object.values(plan.boards).every(([,hi])=>hi<start));
  for (let i=0;i<start;i++) assert.ok(!sets.has(fingerprint(makeBoard(i).cards)));
}
process.stdout.write(JSON.stringify({readers,start,last,boards:sha([...sets].join("\n")),values}));
