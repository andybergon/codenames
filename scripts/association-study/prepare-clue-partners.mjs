// Reproduce the app benchmark's *guesser* inputs once. No API credentials,
// role labels or freshly trained models. Keep all vector files private.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { env } from "@huggingface/transformers";
import { hydrateClueShards } from "../../src/clue-index.js";
import { centerEmbeddings, embedTerms } from "../../src/embeddings.js";

env.cacheDir = resolve(".cache/huggingface");
env.allowRemoteModels = false;
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const dir = ".cache/strategy-study/combined-clues/";
mkdirSync(dir, {recursive:true, mode:0o700});
const json = path => JSON.parse(readFileSync(path));
const {clues,cards} = json(dir+"../mobile/norms/lookup.json");
const words = cards.map(w=>w.toUpperCase());
const bge = json(dir+"../partner/manifest.json");
assert.deepEqual(words,bge.words);
assert.equal(sha(JSON.stringify(clues)),bge.clues);
assert.equal(sha(readFileSync(dir+"../partner/similarity.f32")),bge.table);

const outputs = {};
for (const name of ["cohere-v4","mpnet-base","voyage-4-large","same"]) {
  const output = dir+name+"-reference.json";
  const policy = name==="same" ? ["--operative-ranking","direct"] : ["--partner-policy","matched"];
  const run = spawnSync(process.execPath, ["scripts/benchmark-play-policy.mjs",
    "--comparison-only","--split","custom","--board-offset","16000","--boards","4",
    "--operative-model",name,...policy,"--listener-search","four-legal","--output",output],
    {env:{...process.env, ALLOW_REMOTE_MODELS:"0"},encoding:"utf8"});
  assert.equal(run.status,0,run.stderr);
  const reference = json(output);
  const {modelIndex:asset,partnerPolicy} = reference.configuration.operative;
  assert.equal(asset.id,name);
  assert.equal(partnerPolicy?.mode,name==="same"?undefined:"matched");
  assert.equal(reference.configuration.operative.conceptBridges.resolved,"direct");
  assert.equal(reference.policies.hybrid.completedGames,4);
  const meta = outputs[name] = {manifest:asset.manifestSha256, transform:partnerPolicy?.transform ?? null};
  if (name==="same") {
    assert.equal(bge.manifest,meta.manifest);
    meta.table=bge.table;
    continue;
  }
  const load = ({file,sha256}) => {
    const bytes=readFileSync(resolve(asset.directory,file));
    assert.equal(sha(bytes),sha256);
    return JSON.parse(bytes);
  };
  const manifest=load({file:"manifest.json",sha256:meta.manifest});
  const index=hydrateClueShards(manifest,asset.selectedShards.map(load),30000);
  assert.deepEqual(index.clues,clues);
  const {dimensions,quantization:{scale}}=index;
  let vectors;
  if (manifest.embeddingRuntime==="precomputed") {
    const data=load(asset.auxiliaryAssets[0]);
    assert.equal(data.dimensions,dimensions);
    assert.equal(data.quantization.scale,scale);
    const signed=Int8Array.from(Buffer.from(data.vectors,"base64"));
    vectors=words.map(w=>{
      const i=data.words.indexOf(w);
      assert.ok(i>=0);
      return Float32Array.from(signed.subarray(i*dimensions,(i+1)*dimensions),v=>v/scale);
    });
  } else {
    assert.equal(name,"mpnet-base");
    vectors=centerEmbeddings(await embedTerms(words,{model:manifest.model}),index.centering.mean);
  }
  const encoded = new Float32Array(dimensions*words.length);
  vectors.forEach((v,i)=>{
    assert.equal(v.length,dimensions);
    assert.ok(v.every(Number.isFinite));
    encoded.set(v,i*dimensions);
  });
  assert.equal(index.vectors.byteLength,clues.length*dimensions);
  for (const [file,bytes] of [[".cards",encoded],[".clues",index.vectors]]) {
    writeFileSync(dir+name+file,bytes,{mode:0o600});
  }
  Object.assign(meta,{scale,dimensions,cards:sha(encoded),clues:sha(index.vectors)});
  console.log("Prepared",name,meta.transform);
}
writeFileSync(dir+"panel.json",JSON.stringify(outputs,null,2)+"\n",{mode:0o600});
