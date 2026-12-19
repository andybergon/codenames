import { CLOUD_MODELS } from "../src/play/inference-models.js";

export function cloudModel(env) {
  const name = env.TREATS_CLOUD_INFERENCE;
  if (!name) return null;
  if (!Object.hasOwn(CLOUD_MODELS, name)) throw Error("Unknown Play provider");
  if (name === "google" ? !env.GEMINI_API_KEY :
    !env.WORKERS_AI_TOKEN || !/^[a-f0-9]{32}$/.test(env.CLOUDFLARE_ACCOUNT_ID)) {
    throw Error("Missing inference credentials");
  }
  return CLOUD_MODELS[name];
}

// Only misses and a public control word ever leave the function.
export async function embedMisses(env, words, fetchImpl = fetch) {
  const modelId = cloudModel(env);
  if (!modelId) throw Error("Play inference disabled");
  const google = modelId === CLOUD_MODELS.google;
  const input = words.map(word => "task: sentence similarity | query: " + word);
  const model = "models/gemini-embedding-2";
  const url = google
    ? "https://generativelanguage.googleapis.com/v1beta/" + model + ":batchEmbedContents"
    : "https://api.cloudflare.com/client/v4/accounts/" + env.CLOUDFLARE_ACCOUNT_ID +
      "/ai/run/@cf/google/embeddinggemma-2";
  const response = await fetchImpl(url, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000),
    headers: {
      "Content-Type": "application/json",
      ...(google ? { "x-goog-api-key": env.GEMINI_API_KEY }
        : { Authorization: "Bearer " + env.WORKERS_AI_TOKEN }),
    },
    body: JSON.stringify(google ? {
      requests: input.map(text => ({ model, content: { parts: [{ text }] }, outputDimensionality: 768 })),
    } : { input, dimensions: 768 }),
  });
  if (!response.ok) throw Error("Embedding service failed (" + response.status + ")");
  const data = await response.json();
  const rows = google ? data.embeddings?.map(e => e.values)
    : data.result?.data?.map(e => e.embedding);
  if (!Array.isArray(rows) || rows.length !== words.length ||
      rows.some(row => !Array.isArray(row) || row.length !== 768 || !row.every(Number.isFinite))) {
    throw Error("Invalid embedding response");
  }
  return rows;
}
