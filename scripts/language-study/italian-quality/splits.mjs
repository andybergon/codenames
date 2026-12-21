// Compare word sets only. Never expose a confirmation board to selection.
import assert from "node:assert/strict";
import { makeBoard, words } from "../italian-runtime.mjs";
import { sha,save,read } from "../italian-plus/frozen.mjs";
import { root,plan,docs } from "./sparse.mjs";

const historicalEnd=50000;
const phases=Object.entries(plan.boards);
const tested=new Map();
const deck=new Set(words);
const counts={};
function fingerprint(seed) {
  const values=makeBoard(seed).cards.map(c=>c.word).sort();
  assert.equal(new Set(values).size,25);
  assert.ok(values.every(w=>deck.has(w)));
  return sha(values.join("\n"));
}
for (const [phase,[start,end]] of phases) {
  assert.ok(start>historicalEnd && start<=end);
  const keys=[];
  for (let i=start;i<=end;i++) {
    const key=fingerprint(i);
    assert.ok(!tested.has(key),"Overlapping board sets");
    tested.set(key,i);
    keys.push(key);
  }
  counts[phase]={n:keys.length,words:sha(keys.join("\n"))};
}
for (let seed=0;seed<=historicalEnd;seed++) {
  assert.ok(!tested.has(fingerprint(seed)),"Board set appeared in a previous range");
}
const prev=docs+"../italian-plus/";
const extension=read(prev+"extension-plan.json");
const ranges=[...Object.values(read(prev+"protocol.json").boards).filter(Array.isArray),
  read(prev+"replication-plan.json").boards,...["developmentOpenings","developmentGames",
  "confirmationOpenings","confirmationGames"].map(k=>extension[k])];
assert.ok(ranges.every(([lo,hi])=>lo>=0&&hi<=historicalEnd));
const verified={fingerprint:sha(JSON.stringify(plan.boards)),phases:counts,
  historicalChecked:historicalEnd+1,unique:tested.size,overlaps:0};
save(root+"splits.json",JSON.stringify(verified,null,2)+"\n");
console.log("Distinct starting word sets",tested.size,"checked against",verified.historicalChecked);
