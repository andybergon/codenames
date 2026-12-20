import { cloudHandler } from "../server/cloud-inference.js";
import { signedInOnly } from "../server/play-session.js";

export default signedInOnly(process.env, cloudHandler(process.env));
