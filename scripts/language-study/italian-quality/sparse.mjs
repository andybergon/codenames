// Runtime-shaped test adapter. Only the extra 20k Owner rows can change.
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { readItalianAssociations } from "../../../src/italian-associations.js";
import { byWord, words } from "../italian-runtime.mjs";
import { indexFor, model, floats, terms, folder, read, save, sha } from "../italian-plus/frozen.mjs";

export const root = ".cache/treats-language/italian-quality/";
export const docs = "docs/evaluations/language-study/italian-quality/";
export const old = read(docs+"../italian-plus/selection.json");
export const plan = read(docs+"protocol.json");
const prefix=10000, columns=800;
const source = "public/data/model-lab/it/multilingual-e5-small/associations-v1.json";
const payload = read(source);
assert.equal(sha(readFileSync(source)),"cbac2269cde6ee57ea5dab4955d37d5bee70804f1b5617c724f0d434220b0e3d");
assert.equal(payload.owner.width,16);
assert.deepEqual(payload.terms,terms);
assert.equal(words.length,columns);
export const tablePath = tag => {
  assert.match(tag,/^[a-z][a-z0-9-]*$/);
  return root+"tables/"+tag+"/";
};

export function attach(index,bytes) {
  // Decode in two slices so the application decoder and its byte/shape
  // validation stay unchanged. Preserve both the live guesser and old risks.
  assert.equal(index.clues.length,30000);
  const old=index.italianLinks;
  const stride=prefix*payload.owner.width*2;
  assert.equal(bytes.length,2*stride);
  const chunks=[0,1].map(s=>readItalianAssociations({...payload,
    owner:{...payload.owner,data:bytes.subarray(s*stride,(s+1)*stride).toString("base64")}}));
  index.italianLinks={...old,
    clueScore(i,j,d) {
      if (!(i>=prefix && i<30000)) return old.clueScore(i,j,d);
      return chunks[Math.floor(i/prefix)-1].clueScore(i%prefix,j,d);
    },
    warning(i,j,d,s) {
      if (!(i>=prefix && i<30000)) return old.warning(i,j,d,s);
      return Math.max(s,old.warning(i,j,d,old.clueScore(i,j,d)));
    }
  };
  return index;
}

export function gameIndex(tag,depth) {
  const idx=indexFor(depth);
  if (tag==="original") return idx;
  const base=tablePath(tag), meta=read(base+"ready.json");
  const content=readFileSync(base+"owner.u16");
  assert.equal(sha(content),meta.owner);
  return attach(idx,content);
}

export function prepare(tag) {
  const base=tablePath(tag);
  const raw=readFileSync(base+"owner.u16");
  const ref=read(base+"spec.json");
  const pack=sha(raw);
  assert.equal(pack,ref.owner);
  if (existsSync(base+"ready.json")) {
    const meta=read(base+"ready.json");
    assert.equal(meta.owner,pack);
    assert.equal(meta.generator,sha(readFileSync(new URL(import.meta.url))));
    for (const kind of ["support","warning"]) assert.equal(meta[kind],sha(readFileSync(base+kind+".f32")));
    return meta;
  }
  const scores = floats("support"), danger = floats("warning");
  const revision = {owner:pack,generator:sha(readFileSync(new URL(import.meta.url)))};
  for (const [k,m] of [["support",scores],["warning",danger]]) {
    assert.equal(sha(m),old.inputs[k+".f32mat"]);
    revision[k+"Prefix"]=sha(m.subarray(0,prefix*columns));
  }
  const index=attach(indexFor(30000),raw);
  const entries=words.map((word,entryIndex)=>({word,entryIndex,vector:byWord.get(word)}));
  const rows=Array.from({length:20000},(_,i)=>prefix+i);
  assert.equal(model.buildCandidateSimilarities(entries,rows,index,"it",undefined,scores,danger),scores);
  for (const [k,m] of [["support",scores],["warning",danger]]) {
    assert.equal(sha(m.subarray(0,prefix*columns)),revision[k+"Prefix"]);
    assert.ok(m.every(Number.isFinite));
    const prototype=floats(k);
    let count=0, changed=0, row=false;
    for (let i=prefix*columns;i<m.length;i++) {
      if (k==="warning") assert.ok(m[i]>=prototype[i] && m[i]>=scores[i]);
      if (m[i]!==prototype[i]) { count++; row=true; }
      if ((i+1)%columns===0 && row) { changed++; row=false; }
    }
    revision[k+"Changes"]=count;
    revision[k+"ChangedRows"]=changed;
    revision[k]=sha(m);
    save(base+k+".f32",m);
  }
  if (tag!=="identity") assert.ok(revision.supportChanges>0);
  else assert.equal(revision.supportChanges+revision.warningChanges,0);
  save(base+"ready.json",JSON.stringify(revision,null,2)+"\n");
  return revision;
}
