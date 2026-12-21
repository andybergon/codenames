// Cache-only feature extraction. A single q8 encoder runs per process.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync,readFileSync,createReadStream,mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { env, pipeline } from "@huggingface/transformers";
import { sha, save, terms, read } from "../italian-plus/frozen.mjs";

const encoders={
  e5:["Xenova/multilingual-e5-small","761b726dd34fb83930e26aab4e9ac3899aa1fa78",
    "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193","mean","query: "],
  mini:["Xenova/paraphrase-multilingual-MiniLM-L12-v2","2c4055b12046f11709e9df2c122e59ffbdc2f900",
    "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc","mean",""],
  bge:["Xenova/bge-small-en-v1.5","main",
    "6c9c6101a956d62dfb5e7190c538226c0c5bb9cb27b651234b6df063ee7dbfe4","cls",""]
};
const [key,part]=process.argv.slice(2);
assert.ok(Object.hasOwn(encoders,key) && ["prefix","extra"].includes(part));
const [model,revision,weights,pooling,prompt]=encoders[key];
const root=".cache/treats-language/italian-quality/";
const output=root+"vectors/";
mkdirSync(output,{mode:0o700,recursive:true});
const head=part==="prefix";
function prefix(tag,checksum) {
  const b=readFileSync(".cache/treats-language/it/"+tag+".json");
  assert.equal(sha(b),checksum);
  const rec=JSON.parse(b);
  assert.equal(rec.terms,sha(terms.slice(0,10000).join("\n")));
  return rec.pivot;
}
const old={
  en:prefix("translation","85ff875001c46650cde49a0c10fa59bac271fd594ad23381213551ff2a30a797"),
  associates:prefix("associates","1bacf1be367365cc32f08dfe9853dab791f94c36f07636efeee07731b65b06f6")
};
const {en,associates}=head?old:read(root+"language/meanings.json");
const it=head?terms.slice(0,10000):terms.slice(10000);
assert.equal(en.length,it.length);
assert.equal(associates.length,it.length);
const inputs={en:en.map((v,i)=>v||it[i])};
if (key!=="bge") {
  inputs.assoc=associates.map((row,i)=>row.join(", ")||it[i]);
  if (head) inputs.it=it;
}
env.cacheDir=resolve(".cache/huggingface");
env.allowRemoteModels=false;
const cache=resolve(env.cacheDir,model,revision==="main"?"":revision);
const modelDigest=createHash("sha256");
for await (const chunk of createReadStream(resolve(cache,"onnx/model_quantized.onnx"))) modelDigest.update(chunk);
assert.equal(modelDigest.digest("hex"),weights);
const tokenizer=sha(readFileSync(resolve(cache,"tokenizer.json")));
const feature=await pipeline("feature-extraction",model,{
  revision,dtype:"q8",session_options:{intraOpNumThreads:2,interOpNumThreads:1},
});
const width=384;
async function embed(batch) {
  const result=await feature(batch.map(t=>prompt+t),{pooling,normalize:true});
  assert.deepEqual(result.dims,[batch.length,width]);
  assert.ok(result.data.every(Number.isFinite));
  return result.data;
}
const check=await embed(key==="bge"?["dog","cat","helicopter","dog"]:["cane","gatto","elicottero","cane"]);
const dot=i=>check.subarray(0,width).reduce((s,x,j)=>s+x*check[i*width+j],0);
assert.ok(dot(3)>.999 && dot(1)>dot(2));
for (const [kind,list] of Object.entries(inputs)) {
  assert.ok(list.every(t=>t.length>=1&&t.length<180&&!t.includes("\n")));
  const name=output+[key,part,kind].join("-");
  const params={model,revision,weights,tokenizer,pooling,prompt,width,corpus:sha(list.join("\n"))};
  if (existsSync(name+".json")) {
    assert.deepEqual(read(name+".json"),{...params,vectors:sha(readFileSync(name+".f32"))});
    continue;
  }
  const v=new Float32Array(list.length*width);
  const start=performance.now();
  for (let i=0;i<list.length;i+=40) v.set(await embed(list.slice(i,i+40)),i*width);
  save(name+".f32",v);
  save(name+".json",JSON.stringify({...params,vectors:sha(v)})+"\n");
  console.log(key,part,kind,list.length,"vectors",Math.round((performance.now()-start)/1000)+"s",
    Math.round(process.resourceUsage().maxRSS/1024)+"MB max RSS");
}
await feature.dispose();
