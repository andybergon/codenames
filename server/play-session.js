import { hkdfSync, randomUUID } from "node:crypto";
import { EncryptJWT, SignJWT, jwtDecrypt, jwtVerify } from "jose";
import { validPlayQuotaKey } from "./play-quota.js";

// These are distinct from analytics, calibration and shared game identifiers.
// Login challenges stay signed. Encrypt sessions so even decoding a cookie
// cannot reveal the reusable quota key. There is no Google profile or token.
export const SESSION = "__Host-treats-play";
export const CHALLENGE = "__Host-treats-google";
const durations = { [SESSION]: 7 * 86400, [CHALLENGE]: 600 };

export function playOrigins(env) {
  const values = env.TREATS_PLAY_ORIGINS?.split(",").map(value => value.trim()) ?? [];
  if (!values.length || !values.every(value => /^https:\/\/[a-z0-9.-]+$/.test(value) &&
    new URL(value).origin === value) || !env.TREATS_GOOGLE_CLIENT_ID ||
    !env.TREATS_GOOGLE_CLIENT_SECRET || !(env.TREATS_PLAY_SESSION_SECRET?.length >= 43)) return [];
  return values;
}

export function playOrigin(req, env) {
  // Never infer a redirect URI or a trust boundary from forwarded headers.
  return playOrigins(env).find(origin => origin === "https://" + req.headers.host);
}

export function clearCookie(name) {
  return cookie(name, "", 0);
}

function cookie(name, value, ttl) {
  const sameSite = name === SESSION ? "Strict" : "Lax";
  return name + "=" + value + "; Path=/; Secure; HttpOnly; SameSite=" + sameSite + "; Max-Age=" + ttl;
}

const key = env => new TextEncoder().encode(env.TREATS_PLAY_SESSION_SECRET);
const sessionKey = env => new Uint8Array(hkdfSync("sha256", key(env), "", "treats/play-session/v2", 32));
const audience = (env, name) => env.TREATS_GOOGLE_CLIENT_ID + "/" + name;

export async function playCookie(env, origin, name, values) {
  const ttl = durations[name];
  const session = name === SESSION;
  if (session && !validPlayQuotaKey(values?.quota)) throw Error("Missing Play quota key");
  const token = session
    ? new EncryptJWT({ quota: values.quota }).setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    : new SignJWT(values).setProtectedHeader({ alg: "HS256" });
  token.setIssuer(origin).setAudience(audience(env, name)).setJti(randomUUID())
    .setIssuedAt().setExpirationTime(Math.floor(Date.now() / 1000) + ttl);
  const value = session ? await token.encrypt(sessionKey(env)) : await token.sign(key(env));
  return cookie(name, value, ttl);
}

export async function readPlayCookie(req, env, origin, name) {
  if (!origin) return null;
  const prefix = name + "=";
  const matches = (req.headers.cookie ?? "").split(";").map(s => s.trim())
    .filter(s => s.startsWith(prefix));
  if (matches.length !== 1 || matches[0].length > 2048) return null;
  try {
    const token = matches[0].slice(prefix.length);
    const options = {
      issuer: origin, audience: audience(env, name),
      maxTokenAge: durations[name], requiredClaims: ["exp", "iat"],
    };
    if (name === SESSION) {
      const { payload } = await jwtDecrypt(token, sessionKey(env), {
        ...options, keyManagementAlgorithms: ["dir"], contentEncryptionAlgorithms: ["A256GCM"],
      });
      return validPlayQuotaKey(payload.quota) ? payload : null;
    }
    const { payload } = await jwtVerify(token, key(env), {
      ...options, algorithms: ["HS256"],
    });
    return payload;
  } catch {
    return null;
  }
}

// Enforce this at the hosted function boundary, before reading the request
// body, taking a database lease, loading either pack or contacting a provider.
export function signedInOnly(env, handler) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    if (!env.TREATS_CLOUD_INFERENCE) return res.writeHead(404).end();
    const origin = playOrigin(req, env);
    if (!origin || req.headers.origin !== origin || req.headers["sec-fetch-site"] !== "same-origin")
      return res.writeHead(403).end();
    const session = await readPlayCookie(req, env, origin, SESSION);
    if (!session) return res.writeHead(401).end();
    return handler(req, res, session.quota);
  };
}
