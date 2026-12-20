import { partnerModel } from "../src/play/inference-models.js";
import { cloudModel } from "./cloud-provider.js";
import { inferenceHandler } from "./inference-http.js";
import { loadPartnerEngine, validPartnerRequest } from "./partner-engine.js";
import { createResourceAdmission } from "./resource-admission.js";

export const PARTNER_ROOT = "server/partner-assets";

export function partnerHandler(engine, provider, acquire) {
  const modelId = partnerModel(provider);
  if (!modelId) throw Error("Unsupported partner host");
  return inferenceHandler(engine, { modelId, acquire, validate: validPartnerRequest });
}

export function cloudPartnerHandler(
  env,
  {
    load = () => loadPartnerEngine(PARTNER_ROOT),
    admission = () => createResourceAdmission(env.DATABASE_URL),
  } = {},
) {
  const provider = env.TREATS_HUMAN_PLAY === "1" && cloudModel(env);
  if (!provider) return (_, res) => res.writeHead(404, { "Cache-Control": "no-store" }).end();
  let active;
  return partnerHandler(
    {
      async run(body) {
        active ??= load().catch((error) => {
          active = null;
          throw error;
        });
        return (await active).run(body);
      },
    },
    provider,
    quota => admission().acquire("play_inference", 1, quota),
  );
}
