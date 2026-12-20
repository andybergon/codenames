export const SERVER_MODEL_ID = "bge-gemma-v1";
export const CLOUD_MODELS = Object.freeze({
  google: "bge-gemini-google-v1",
  cloudflare: "bge-gemma-cloudflare-v1",
});

// Keep the fallback provider in a saved game's identity. A partner game
// cannot move from the private host to a cloud provider without consent.
export const PARTNER_VERSION = "four-swow-v1";
const providers = [SERVER_MODEL_ID, ...Object.values(CLOUD_MODELS)];
const partnerIds = new Map(providers.map((id) => [id, PARTNER_VERSION + ":" + id]));
export const partnerModel = (provider) => partnerIds.get(provider) ?? null;
export const isPartnerModel = (id) => providers.some((provider) => partnerIds.get(provider) === id);
export const isServerModel = (id) => providers.includes(id) || isPartnerModel(id);
