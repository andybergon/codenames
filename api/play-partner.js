import { cloudPartnerHandler } from "../server/partner-inference.js";
import { signedInOnly } from "../server/play-session.js";

export default signedInOnly(process.env, cloudPartnerHandler(process.env));
