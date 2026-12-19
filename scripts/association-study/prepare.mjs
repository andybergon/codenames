import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { env, pipeline } from "@huggingface/transformers";
import { loadHumanEmbeddingBenchmark } from "../human-embedding-benchmark.mjs";

const cache = ".cache/treats-study";
await mkdir(cache, { recursive: true });
const { terms, inputHash } = JSON.parse(await readFile(".cache/embedding-experiments/gemma2/terms.json"));
const { datasets, metadata } = await loadHumanEmbeddingBenchmark(process.cwd());
await writeFile(cache + "/turns.json", JSON.stringify({ datasets, metadata }));
env.cacheDir = ".cache/huggingface";
env.allowLocalModels = false;
for (const id of ["bge-small", "minilm-l6", "minilm-l12", "mpnet-base"]) {
  const { model } = JSON.parse(await readFile("public/data/model-lab/" + id + "/manifest.json"));
  const extractor = await pipeline("feature-extraction", model, { dtype: "q8", session_options: { intraOpNumThreads: 3 } });
  const start = performance.now();
  const chunks = [];
  for (let i = 0; i < terms.length; i += 64) {
    const { data } = await extractor(terms.slice(i, i + 64), { pooling: "mean", normalize: true });
    if (!data.every(Number.isFinite)) throw Error("Nonfinite output");
    chunks.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
  }
  const bytes = Buffer.concat(chunks);
  const meta = { inputHash, model, dimensions: bytes.length / 4 / terms.length,
    seconds: (performance.now() - start) / 1000, sha256: createHash("sha256").update(bytes).digest("hex") };
  await writeFile(cache + "/" + id + ".f32", bytes);
  await writeFile(cache + "/" + id + ".json", JSON.stringify(meta));
  console.log(id, meta);
  await extractor.dispose();
}
