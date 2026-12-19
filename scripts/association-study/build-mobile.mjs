// Build an entirely local comparison page. Never copy these private tables to public/.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync,writeFileSync } from "node:fs";
import { createMobileReader } from "./mobile-reader.mjs";

const dir = ".cache/strategy-study/mobile/";
const out = "docs/evaluations/association-study/";
const read = file=>JSON.parse(readFileSync(file,"utf8"));
const sha = data=>createHash("sha256").update(data).digest("hex");
const report = read(out+"mobile-pack.json");
const cases = read(dir+"public-replay.json");
const source = name=>readFileSync(new URL(name,import.meta.url),"utf8");
function validated(key) {
  const blob = readFileSync(dir+(key==="lookup"?"lookup.json":key+".bin"));
  assert.equal(sha(blob),report.files[key].hash);
  return blob;
}
const index = JSON.parse(validated("lookup"));
const pageRows = 64;
const blocks = [];
const timings = {};
const adapters = {};
for (const key of ["direct","mobile","local"]) {
  const blob = validated(key);
  const readRow = i=>blob.subarray(i*450,(i+1)*450);
  const rank = createMobileReader(index,readRow);
  adapters[key] = rank;
  const samples = [];
  for (const {clue,words,expected} of cases) {
    const t=performance.now();
    const got=rank({clue,words});
    const elapsed=performance.now()-t;
    samples.push(elapsed*1000);
    assert.deepEqual(got.slice(0,expected[key].length),expected[key]);
    const reverse = words.slice().reverse();
    assert.deepEqual(rank({clue,words:reverse}).map(i=>reverse[i]),got.map(i=>words[i]));
  }
  const timed = samples.slice(64).sort((a,b)=>a-b);
  const pct = p=>Number(timed[Math.ceil(timed.length*p)-1].toFixed(3));
  timings[key] = {medianUs:pct(.5),p95Us:pct(.95),calls:timed.length};
  // Base64 is row-aligned since 450 is divisible by three. Decode one row per lookup.
  if (key==="local") continue;
  for (let i=0;i<index.clues.length;i+=pageRows) {
    const group = blob.subarray(i*450,(i+pageRows)*450).toString("base64");
    blocks.push('<script type="application/octet-stream" id="'+key+'-'+(i/pageRows)+'">'+group+'</script>');
  }
}
const probe = {clue:"apple",words:["Pie","Kiwi","Orange"]};
assert.throws(()=>adapters.mobile({...probe,targets:["Pie"]}),/public/);
assert.throws(()=>adapters.mobile({...probe,words:["PIE","Pie"]}),/duplicate/);
assert.throws(()=>adapters.mobile({...probe,words:["UNKNOWN-NON-CARD"]}),/Core/);
assert.throws(()=>adapters.mobile({...probe,clue:"UNKNOWN-NON-CUE"}),/bank/);
assert.throws(()=>createMobileReader(index,()=>new Uint8Array(450))(probe),/order/);
assert.throws(()=>createMobileReader(index,()=>new Uint8Array(0))(probe),/row/);
const html = source("mobile-demo.html")
  .replace("/* private dictionary */",()=>JSON.stringify(index).replaceAll("<","\\u003c"))
  .replace("/* public ranking */",()=>source("mobile-reader.mjs").replace("export function","function"))
  .replace("/* page length */",()=>String(pageRows))
  .replace("<!-- private tables -->",()=>blocks.join("\n"));
const page = dir+"compare.html";
writeFileSync(page,html,{mode:0o600});
const record = {node:process.version,queries:cases.length,methods:Object.keys(adapters),
  checks:"All ordered top-N choices agree with Python. Each full public order is invariant to reversing the displayed cards. No hidden fields accepted.",
  bytesInTwoTableDemo:Buffer.byteLength(html),timings,
  scope:"Node lookup with tables in memory. Excludes parsing, network, decompression and rendering. First 64 calls omitted per method.",
  scripts:Object.fromEntries(["build-mobile.mjs","mobile-demo.html","mobile-reader.mjs"].map(k=>[k,sha(source(k))]))};
writeFileSync(out+"mobile-node.json",JSON.stringify(record,null,2)+"\n");
console.log(page,record.queries,record.timings);
