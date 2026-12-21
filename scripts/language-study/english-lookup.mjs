// Use the original private reader and bytes. Never put its scores or weights in a public asset.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createDecisionReader } from "../association-study/decision-reader.mjs";
import assert from "node:assert/strict";

const input = ".cache/strategy-study/mobile/norms/";
const dest = ".cache/treats-language/en/";
const read = f => JSON.parse(readFileSync(f, "utf8"));
const meta = read(input+"decision.json");
const dictionary = read(input+"lookup.json");
const buf = readFileSync(input+"decision.bin");
const hash = data => createHash("sha256").update(data).digest("hex");
assert.equal(hash(buf), meta.hash);
assert.equal(hash(readFileSync(input+"lookup.json")), meta.lookup);
const allowed = new Set(dictionary.clues);
const lookup = createDecisionReader(dictionary, i=>buf.subarray(i*400, (i+1)*400), meta.thresholds);
for (const stage of process.argv.slice(2)) {
  const cases = read(dest+stage+".json");
  const answers = cases.map(({clue,number,remaining:words})=>{
    if (!allowed.has(clue)) return null;
    const r = lookup({clue,number,words});
    return r.ranking.map(i=>words[i]);
  });
  const result = {hash:meta.hash, inputs:hash(readFileSync(dest+stage+".json")), results:answers};
  writeFileSync(dest+stage+"-lookup.json", JSON.stringify(result), {mode:0o600});
  console.log(stage, answers.filter(Boolean).length, "in bank of", cases.length);
}
