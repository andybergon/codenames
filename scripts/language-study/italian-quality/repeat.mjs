// Independent public-board sample. Confirm the full private projection on prior boards first.
import assert from "node:assert/strict";
import { makeBoard } from "../italian-runtime.mjs";
import { read, sha } from "../italian-plus/frozen.mjs";
import { bindOwner } from "./binding.mjs";
import { opening } from "./simulate.mjs";
import { docs,plan } from "./sparse.mjs";

const check=process.argv[2]==="check";
assert.ok(check || process.argv[2]==="sample");
const repeat=read(docs+"repeat-plan.json");
const [start,last]=check?[plan.boards.blind[0],plan.boards.blind[0]+11]:repeat.boards;
const {policies}=read(docs+"freeze.json");
const cards=Array.from({length:last-start+1},(_,i)=>makeBoard(i+start).cards);
const fingerprint=board=>sha(board.map(c=>c.word).sort().join("\n"));
const unique=new Set(cards.map(fingerprint));
assert.equal(unique.size,cards.length);
if (!check) {
  assert.ok(start>read(docs+"fallback-plan.json").boards[1]);
  for (let seed=0;seed<start;seed++) assert.ok(!unique.has(fingerprint(makeBoard(seed).cards)));
}
const offers={};
for (const arm of repeat.arms) {
  const full=(await bindOwner(policies[arm])).choose;
  const extra=arm==="control"?null:(await bindOwner(policies[arm],true)).choose;
  offers[arm]=cards.map((_,i)=>opening(i+start,full,extra,[]));
}
process.stdout.write(JSON.stringify({cards,offers,words:sha([...unique].join("\n"))}));
