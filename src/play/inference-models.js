export const SERVER_MODEL_ID = "bge-gemma-v1";
export const CLOUD_MODELS = Object.freeze({
  google: "bge-gemini-google-v1",
  cloudflare: "bge-gemma-cloudflare-v1",
});
export const isServerModel = (id) =>
  id === SERVER_MODEL_ID || Object.values(CLOUD_MODELS).includes(id);
