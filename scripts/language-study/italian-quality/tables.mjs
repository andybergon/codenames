// Narrow input adapter for one instance of the locked engine. The clue IDs,
// vocabulary order and four model scales are identical in all conditions.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { read as source, floats as original, folder, sha } from "../italian-plus/frozen.mjs";
import { tablePath,old } from "./sparse.mjs";
export { model,search,folder,terms,column,indexFor,links,getVectors } from "../italian-plus/frozen.mjs";

const params=new URL(import.meta.url).searchParams;
const tag=params.get("bank");
const masked=params.get("mask")==="extra";
const dir=tag!=="original" ? tablePath(tag) : null;
const rev=dir && source(dir+"ready.json");
if (rev) assert.equal(rev.owner,params.get("hash"));

export function read(file) {
  const x=source(file);
  if (!masked || file!==folder+"filters.json") return x;
  // Block before candidate selection rather than discarding prefix suggestions
  // afterward. Preserve original IDs because Four uses absolute frequency rank.
  const excluded=Int32Array.from({length:10000},(_,i)=>i);
  x.blocked=x.blocked.map(column=>{
    const ids=new Int32Array(excluded.length+column.length);
    ids.set(excluded);
    ids.set(column,excluded.length);
    return ids;
  });
  return x;
}

export function floats(key,n) {
  if (key==="protected") {
    assert.ok(dir && params.get("guard")==="on");
    const scores=floats("support",n);
    const previous=original("support",n);
    assert.equal(sha(previous),old.inputs["support.f32mat"]);
    // Guided score is increasing in support. Applying max before the
    // transform preserves the floor after shaping and any Padova boost.
    for (let k=0;k<scores.length;k++) scores[k]=Math.max(scores[k],previous[k]);
    return scores;
  }
  if (!dir || !["support","warning"].includes(key)) return original(key,n);
  const bytes=readFileSync(dir+key+".f32");
  assert.equal(bytes.byteLength,30000*800*4);
  assert.equal(sha(bytes),rev[key]);
  return new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
}
