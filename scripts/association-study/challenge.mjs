import { readFile, writeFile } from "node:fs/promises";
import { env, pipeline } from "@huggingface/transformers";
env.cacheDir = ".cache/huggingface";
const source = await readFile(new URL("challenge.txt",import.meta.url), "utf8");
const cases = source.trim().split("\n").map(line => {
  const [category,clue,targets,others] = line.split("|");
  return {category,clue,targets:targets.split(" "),others:others.split(" ")};
});
const terms = [...new Set(cases.flatMap(t => [t.clue,...t.targets,...t.others]))].sort();
const model = await pipeline("feature-extraction","Xenova/bge-small-en-v1.5",{dtype:"q8"});
const vectors = (await model(terms,{pooling:"mean",normalize:true})).tolist();
await writeFile(".cache/treats-study/challenge.json",JSON.stringify({cases,terms,vectors}));
await model.dispose();
