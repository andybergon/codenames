// Run the actual pass policy behind a deliberately narrow input boundary.
// The caller evaluates outcomes after this process has returned every decision.
import { chooseBotGuess } from "../../src/play/bots.js";
import assert from "node:assert/strict";

export function decisions({ number, scores }) {
  assert.ok(Number.isInteger(number) && number > 0 && number <= scores.length);
  assert.ok(scores.every(Number.isFinite));
  const candidates = scores.map((similarity, layoutId) => ({ layoutId, similarity }));
  const picks = [];
  for (let i=0; i<number; i++) {
    // The historical data do not provide both Treats scoreboard counts.
    const id = chooseBotGuess({ candidates, clueNumber:number, guessesMade:i });
    if (id === null) break;
    picks.push(id);
    candidates.splice(candidates.findIndex(c => c.layoutId === id),1);
  }
  return picks;
}

let body = "";
for await (const chunk of process.stdin) body += chunk;
const rows = JSON.parse(body);
for (const row of rows) assert.deepEqual(Object.keys(row).sort(), ["number","scores"]);
process.stdout.write(JSON.stringify(rows.map(decisions)));
