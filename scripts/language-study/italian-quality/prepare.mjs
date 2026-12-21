import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { prepare, tablePath } from "./sparse.mjs";
import { folder, save, sha } from "../italian-plus/frozen.mjs";

const tag=process.argv[2];
if (tag==="identity") {
  const raw=readFileSync(folder+"tail.u16");
  const base=tablePath(tag);
  mkdirSync(base,{recursive:true});
  save(base+"owner.u16",raw);
  save(base+"spec.json",JSON.stringify({owner:sha(raw)})+"\n");
}
assert.notEqual(tag,"original");
const rev=prepare(tag);
console.log(tag, rev.supportChangedRows, "rows", rev.supportChanges, "scores", rev.warningChanges, "warnings");
