import { randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

// These are distinct from analytics, calibration and shared game identifiers.
// A Google account proves eligibility. Its profile and ID need no persistence.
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
const audience = (env, name) => env.TREATS_GOOGLE_CLIENT_ID + "/" + name;

export async function playCookie(env, origin, name, values = {}) {
  const ttl = durations[name];
  const value = await new SignJWT(values)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(origin).setAudience(audience(env, name)).setJti(randomUUID())
    .setIssuedAt().setExpirationTime(Math.floor(Date.now() / 1000) + ttl)
    .sign(key(env));
  return cookie(name, value, ttl);
}

export async function readPlayCookie(req, env, origin, name) {
  if (!origin) return null;
  const prefix = name + "=";
  const matches = (req.headers.cookie ?? "").split(";").map(s => s.trim())
    .filter(s => s.startsWith(prefix));
  if (matches.length !== 1 || matches[0].length > 2048) return null;
  try {
    const { payload } = await jwtVerify(matches[0].slice(prefix.length), key(env), {
      algorithms: ["HS256"], issuer: origin, audience: audience(env, name),
      maxTokenAge: durations[name], requiredClaims: ["exp", "iat"],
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
    if (!await readPlayCookie(req, env, origin, SESSION)) return res.writeHead(401).end();
    return handler(req, res);
  };
}
