import assert from "node:assert/strict";
import { reviewClue } from "./reviewer.mjs";
const cards = ["piano", "drum", "lion", "ball"].map((word, layoutId) => ({word,layoutId,done:layoutId===3}));
const options = ["concert", "music", "pianist"].map((clue,i) => ({
  candidate: {clue,number:i===2 ? 1 : 2,targets:cards.slice(0,i===2 ? 1 : 2)},score:100-i
}));
const original = options[0].candidate;
const score = (clue,word) => {
  assert.notEqual(word,"ball");
  assert.notEqual(clue,"pianist");
  return ({concert:{piano:.7,drum:.1,lion:.3},music:{piano:.6,drum:.5,lion:.2}})[clue][word];
};
assert.equal(reviewClue(options,original,cards,score),options[1].candidate);
assert.equal(reviewClue(options,original,cards,()=>.5),original);
assert.equal(reviewClue(options,original,cards.slice(0,2),score),options[1].candidate);
assert.throws(()=>reviewClue(options,original,cards.slice(2),score),/Missing active target/);
console.log("Owner review preserves clue count and excludes revealed cards.");
