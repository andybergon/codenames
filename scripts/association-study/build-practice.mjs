// Compile an offline Owner exercise with the actual Play scoring functions.
// This private file has no live engine dependencies and needs no server.
import { readFileSync,writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { build } from "vite";
import { index, byWord } from "./opening-owners.mjs";
import { createPracticeEngine } from "./practice-engine.mjs";

const dir=".cache/strategy-study/partner/";
const read=path=>JSON.parse(readFileSync(path,"utf8"));
const source=name=>readFileSync(new URL(name,import.meta.url),"utf8");
const manifest=read(dir+"manifest.json");
const hash=x=>createHash("sha256").update(x).digest("hex");
assert.equal(manifest.clues,hash(JSON.stringify(index.clues)));
const {words,conflicts}=manifest;
const {clues,frequencies,dimensions,quantization,vectors}=index;
const info={words,conflicts,clues,frequencies,dimensions,quantization};
const bank=new Float32Array(words.length*dimensions);
words.forEach((word,i)=>bank.set(byWord.get(word),i*dimensions));
const compare=createPracticeEngine(info,vectors,bank);
const policies=["bge-small","plan-greedy","plan-wide"];
const rows=policies.map(k=>read(dir+"games/"+k+"__same+fresh__10400-128.json")
  .policies.hybrid.gameResults.map(g=>g.calibrationTurns[0]));
const examples=[0,23];
const hands=examples.map(i=>rows[0][i].words.map(({word,team})=>({word,team})));
const known=[];
for (const [j,hand] of hands.entries()) {
  const view=compare(hand,30000);
  const picks=[view.current,view.greedy.turns[0],view.plan.turns[0]];
  for (const [k,pick] of picks.entries()) {
    const t=rows[k][examples[j]];
    assert.equal(pick.clue,t.clue);
    assert.equal(pick.number,t.number);
    assert.deepEqual(pick.targets,t.intendedLayoutIds.map(id=>t.words.find(w=>w.layoutId===id).word));
  }
  known.push(view);
}
const bundle=await build({configFile:false,publicDir:false,logLevel:"error",
  plugins:[{
    name:"exclude-unused-loaders",
    enforce:"pre",
    resolveId(id,importer) {
      // The practice engine consumes the concept threshold only. Drop the
      // unused text encoder and Node table loader along with their modules.
      if (id.startsWith("node:") || (id==="../embeddings.js" && importer?.endsWith("/concept-ranking.js")))
        return {id:"\0no-loader:"+id,moduleSideEffects:false};
    },
    load(id) {
      if (id.startsWith("\0no-loader:")) return `
        function blocked(){throw Error("unexpected-inference-loader");}
        export {blocked as readFile,blocked as createHash,blocked as resolve,
          blocked as centerEmbeddings,blocked as embedTerms};
      `;
    },
  }],
  build:{
    write:false, target:"es2022",minify:true,lib:{entry:resolve("scripts/association-study/practice-engine.mjs"),
      name:"Treats",formats:["iife"]},
}});
const products=(Array.isArray(bundle)?bundle:[bundle]).flatMap(b=>b.output);
assert.equal(products.length,1);
const [main]=products;
assert.deepEqual(main.imports,[]);
assert.deepEqual(main.dynamicImports,[]);
assert.ok(main.code.length<1_000_000 && !/node:|\.cache\/|\bfetch\(|apiKey|import\(|huggingface|unexpected-inference-loader/u.test(main.code),
  "Unexpected external dependency");
const logic=main.code+`
let compare;
function bytes(s) {
  if(typeof Uint8Array.fromBase64==="function") return Uint8Array.fromBase64(s);
  const data=atob(s);
  const value=new Uint8Array(data.length);
  for(let i=0;i<value.length;i++) value[i]=data.charCodeAt(i);
  return value;
}
self.onmessage=({data})=>{
  try {
    if(data.dictionary) {
      compare=Treats.createPracticeEngine(data.dictionary,new Int8Array(bytes(data.weights).buffer),
        new Float32Array(bytes(data.vectors).buffer));
      return;
    }
    const result=compare(data.hand,data.n);
    self.postMessage({id:data.id,result});
  } catch(e) { self.postMessage({id:data.id,error:e.message}); }
};
`;
const css=source("mobile-demo.html").split("<style>")[1].split("</style>")[0];
const values={"common styles":css,weights:Buffer.from(vectors.buffer,vectors.byteOffset,vectors.byteLength).toString("base64"),
  vectors:Buffer.from(bank.buffer).toString("base64"),worker:logic.replaceAll("</script","<\\/script"),
  dictionary:JSON.stringify(info).replaceAll("<","\\u003c"),hands:JSON.stringify(hands).replaceAll("<","\\u003c")};
let html=source("practice-demo.html");
for(const [k,v] of Object.entries(values)) {
  const slot="/* "+k+" */";
  assert.ok(html.includes(slot));
  html=html.replace(slot,()=>v);
}
writeFileSync(dir+"compare.html",html,{mode:0o600});
writeFileSync(dir+"practice-expected.json",JSON.stringify({hands,known}),{mode:0o600});
console.log("Practice exercises",Buffer.byteLength(html),known.map(({current,greedy,plan})=>
  [current.clue,...[greedy,plan].map(route=>route.turns.map(t=>t.clue+" "+t.number).join(" / "))]));
