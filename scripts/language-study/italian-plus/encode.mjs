// Offline inputs for the reader panel. All inputs are single public Italian
// terms. Only the two pinned, quantized encoders are accepted.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { env, pipeline } from "@huggingface/transformers";

const encoders = {
  mini: ["Xenova/paraphrase-multilingual-MiniLM-L12-v2", "2c4055b12046f11709e9df2c122e59ffbdc2f900",
    "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc", "mean", 384],
  m3: ["Xenova/bge-m3", "4de13258303883538bd53b696b452bf8099f0858",
    "0826f8c1ab9edf1801db86c61919d4d108e8bfc0b809ec823ad366882ff0b77d", "cls", 1024],
};
const key = process.argv[2];
assert.ok(Object.hasOwn(encoders, key));
const [model, revision, weights, pooling, width] = encoders[key];
const sha = data => createHash("sha256").update(data).digest("hex");
const dir = ".cache/treats-language/italian-plus/";
const { terms } = JSON.parse(readFileSync("public/data/model-lab/it/multilingual-e5-small/associations-v1.json"));
assert.equal(terms.length, 30000);
const out = dir + key;
env.cacheDir = resolve(".cache/huggingface");
env.allowRemoteModels = process.argv.includes("--download");
const onnx = resolve(env.cacheDir, model, revision, "onnx/model_quantized.onnx");
async function checkWeights() {
  const hasher = createHash("sha256");
  for await (const chunk of createReadStream(onnx)) hasher.update(chunk);
  assert.equal(hasher.digest("hex"), weights);
}
if (existsSync(onnx)) await checkWeights();
const extract = await pipeline("feature-extraction", model, {
  revision, dtype:"q8", session_options: {intraOpNumThreads: 2, interOpNumThreads: 1},
});
await checkWeights();
async function embed(text) {
  const a = await extract(text,{pooling, normalize:true});
  assert.deepEqual(a.dims,[text.length, width]);
  assert.ok(a.data.every(Number.isFinite));
  return a.data;
}
const a = await embed(["cane","gatto","elicottero","cane"]);
const dot = i=>a.subarray(0,width).reduce((s,x,j)=>s+x*a[i*width+j],0);
assert.ok(dot(3)>.999 && dot(1)>dot(2));
console.log(key, "preflight passed",dot(1),dot(2),dot(3));
if (!process.argv.includes("--check")) {
  const v = new Float32Array(terms.length*width);
  for (let start=0; start<terms.length; start+=64) {
    v.set(await embed(terms.slice(start,start+64)), start*width);
    if (start%4096===0) console.log(model,start);
  }
  writeFileSync(out+".f32",v,{mode:0o600,flag:"wx"});
  writeFileSync(out+".json",JSON.stringify({
    model,revision,weights,pooling,width,corpus:sha(terms.join("\n")),vectors:sha(v),
  })+"\n",{flag:"wx"});
}
await extract.dispose();
