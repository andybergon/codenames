import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { calculatePKCECodeChallenge } from "openid-client";
import { playAuth } from "../server/play-auth.js";
import { CHALLENGE, SESSION, playOrigins, readPlayCookie, signedInOnly } from "../server/play-session.js";
import { playQuotaKey } from "../server/play-quota.js";

const origin = "https://play.example.org";
const env = {
  TREATS_CLOUD_INFERENCE: "cloudflare",
  TREATS_PLAY_ORIGINS: origin + ",https://play.example.net",
  TREATS_GOOGLE_CLIENT_ID: "test-client",
  TREATS_GOOGLE_CLIENT_SECRET: randomBytes(32).toString("base64url"),
  TREATS_PLAY_SESSION_SECRET: randomBytes(48).toString("base64url"),
};
assert.deepEqual(playOrigins({}), []);
for (const invalid of ["http://example.org", "https://*.example.org", origin + "/x", origin + "@example.net"]) {
  assert.deepEqual(playOrigins({ ...env, TREATS_PLAY_ORIGINS: invalid }), []);
}
assert.deepEqual(playOrigins({ ...env, TREATS_PLAY_SESSION_SECRET: "short" }), []);
const { privateKey, publicKey } = await generateKeyPair("RS256");
const jwk = { ...await exportJWK(publicKey), kid: "local", alg: "RS256", use: "sig" };
const issuer = "https://accounts.google.com";
let exchanged = 0, claims, challenge, error;
const auth = playAuth(env, async (url, options) => {
  if (String(url) === "https://www.googleapis.com/oauth2/v3/certs") {
    return Response.json({ keys: [jwk] });
  }
  assert.equal(String(url), "https://oauth2.googleapis.com/token");
  exchanged++;
  const data = new URLSearchParams(options.body);
  assert.equal(data.get("code"), "from-google");
  assert.equal(data.get("redirect_uri"), origin + "/api/play-auth");
  assert.equal(data.get("client_secret"), env.TREATS_GOOGLE_CLIENT_SECRET);
  assert.equal(await calculatePKCECodeChallenge(data.get("code_verifier")), challenge);
  if (error === "network") throw Error("offline");
  const token = await new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: "local" })
    .setIssuedAt().setExpirationTime(error === "expired" ? Math.floor(Date.now() / 1000) - 300 : "5m")
    .sign(error === "signature" ? (await generateKeyPair("RS256")).privateKey : privateKey);
  return Response.json({ token_type: "Bearer", access_token: "unused", id_token: token });
});

const headers = { host: new URL(origin).host, "sec-fetch-site": "same-origin", origin };
async function call(handler, query, cookie = "", extra = {}, method = "GET") {
  const res = {
    code: 200, headers: {},
    setHeader(key, value) { this.headers[key.toLowerCase()] = value; },
    writeHead(status) { this.code = status; return this; },
    end(body) { this.body = body; },
  };
  await handler({
    url: "/api/play-auth?" + query, method, headers: { ...headers, cookie, ...extra },
  }, res);
  assert.match(res.headers["cache-control"], /no-store/);
  return res;
}
const cross = { "sec-fetch-site": "cross-site", origin: undefined };
const login = () => call(auth, "action=login");
const status = cookie => call(auth, "action=session", cookie).then(r => JSON.parse(r.body));
assert.equal((await call(playAuth({}), "action=session")).code, 404);
assert.equal((await call(auth, "action=login", "", cross)).code, 403);
assert.equal((await call(auth, "action=login", "", { host: "elsewhere.example.org" })).code, 404);
const start = await login();
const params = new URL(start.headers.location);
assert.equal(start.code, 303);
assert.equal(params.origin, issuer);
assert.equal(params.searchParams.get("scope"), "openid");
assert.equal(params.searchParams.get("redirect_uri"), origin + "/api/play-auth");
assert.equal(params.searchParams.get("code_challenge_method"), "S256");
assert.equal(start.headers["referrer-policy"], "no-referrer");
challenge = params.searchParams.get("code_challenge");
const state = params.searchParams.get("state");
const nonce = params.searchParams.get("nonce");
const pending = start.headers["set-cookie"][0];
assert.ok(pending.startsWith(CHALLENGE + "="));
assert.match(pending, /Secure; HttpOnly; SameSite=Lax; Max-Age=600$/);
const challengeCookie = pending.split(";")[0];
assert.deepEqual(await status(challengeCookie), { signedIn: false });
const callback = "code=from-google&state=" + state;
for (const [query, cookie] of [[callback, ""], [callback, challengeCookie + "x"],
  ["state=other&code=from-google", challengeCookie], [callback, (await login()).headers["set-cookie"][0]]]) {
  const invalid = await call(auth, query, cookie, cross);
  assert.equal(invalid.code, 303);
  assert.equal(invalid.headers.location, "/?mode=play&login=failed");
  assert.equal(invalid.headers["set-cookie"], undefined);
}
assert.equal(exchanged, 0);
const validClaims = { iss: issuer, aud: env.TREATS_GOOGLE_CLIENT_ID, nonce, sub: "only-for-verification" };
for (const [failure, override] of [["nonce", { nonce: "different" }], ["subject", { sub: undefined }],
  ["empty subject", { sub: "" }], ["oversized subject", { sub: "a".repeat(256) }],
  ["issuer", { iss: origin }], ["audience", { aud: "another" }], ["expired"], ["signature"], ["network"]]) {
  claims = { ...validClaims, ...override };
  error = failure;
  const bad = await call(auth, callback, challengeCookie, cross);
  assert.equal(bad.headers.location, "/?mode=play&login=failed", failure);
  assert.equal(bad.headers["set-cookie"].length, 1);
  assert.match(bad.headers["set-cookie"][0], /Max-Age=0$/);
}
error = null;
claims = validClaims;
const complete = await call(auth, callback + "&next=https://elsewhere.example.org/", challengeCookie, cross);
assert.equal(complete.code, 303);
assert.equal(complete.headers.location, "/?mode=play&login=success");
const issued = complete.headers["set-cookie"][1];
assert.ok(issued.startsWith(SESSION + "="));
assert.match(issued, /Secure; HttpOnly; SameSite=Strict; Max-Age=604800$/);
const cookie = issued.split(";")[0];
assert.deepEqual(await status(cookie), { signedIn: true });
assert.deepEqual(await status(cookie + "; " + cookie), { signedIn: false });
assert.deepEqual(await status(CHALLENGE + cookie.slice(SESSION.length)), { signedIn: false });
const sessionPayload = c => readPlayCookie({ headers: { cookie: c } }, env, origin, SESSION);
const payload = await sessionPayload(cookie);
assert.deepEqual(Object.keys(payload).sort(), ["aud", "exp", "iat", "iss", "jti", "quota"]);
assert.equal(payload.quota, playQuotaKey(env, validClaims.sub));
assert.ok(!JSON.stringify(payload).includes(validClaims.sub));
assert.equal(cookie.split(".").length, 5, "encrypted cookie");
assert.ok(!cookie.includes(payload.quota));
assert.notEqual(playQuotaKey({ ...env, TREATS_PLAY_SESSION_SECRET: "x".repeat(48) }, validClaims.sub), payload.quota);

// A new sign-in has a fresh browser session but the same quota across hosts.
const again = await call(auth, callback, challengeCookie, cross);
const otherSession = again.headers["set-cookie"][1].split(";")[0];
assert.notEqual(cookie, otherSession);
assert.notEqual((await sessionPayload(otherSession)).jti, payload.jti);
assert.equal((await sessionPayload(otherSession)).quota, payload.quota);
claims = { ...validClaims, sub: "second-account" };
const other = await call(auth, callback, challengeCookie, cross);
const otherCookie = other.headers["set-cookie"][1].split(";")[0];
assert.notEqual((await sessionPayload(otherCookie)).quota, payload.quota);

// Old validly signed anonymous cookies must not create a shared fallback bucket.
const legacy = SESSION + "=" + await new SignJWT({}).setProtectedHeader({ alg: "HS256" })
  .setIssuer(origin).setAudience(env.TREATS_GOOGLE_CLIENT_ID + "/" + SESSION)
  .setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(env.TREATS_PLAY_SESSION_SECRET));
assert.deepEqual(await status(legacy), { signedIn: false });
let work = 0;
const endpoint = signedInOnly(env, (_req, res, quota) => {
  assert.equal(quota, payload.quota);
  work++;
  res.end();
});
const request = (c, h) => call(endpoint, "", c, h, "POST");
for (const c of ["", legacy, challengeCookie, cookie + "x", SESSION + "=" + challengeCookie.split("=")[1]]) {
  assert.equal((await request(c)).code, 401);
}
assert.equal((await request(cookie, cross)).code, 403);
assert.equal((await request(cookie, { origin: "https://other.example.org" })).code, 403);
assert.equal((await request(cookie, { host: "play.example.net", origin: "https://play.example.net" })).code, 401);
assert.equal(work, 0);
assert.equal((await request(cookie, { "x-treats-user": "second-account" })).code, 200);
assert.equal(work, 1);
// Check the actual Vercel entry points too. A missing session must be
// rejected even before body/model validation or a database connection.
const configured = { ...env, TREATS_HUMAN_PLAY: "1", WORKERS_AI_TOKEN: "offline",
  CLOUDFLARE_ACCOUNT_ID: "a".repeat(32), DATABASE_URL: "" };
const prior = { ...process.env };
try {
  Object.assign(process.env, configured);
  for (const path of ["../api/play-inference.js", "../api/play-partner.js"]) {
    const { default: api } = await import(path);
    assert.equal((await call(api, "", "", {}, "POST")).code, 401);
    assert.equal((await call(api, "", challengeCookie, {}, "POST")).code, 401);
    assert.equal((await call(api, "", cookie, { "content-type": "application/json" }, "POST")).code, 409);
  }
} finally {
  for (const key of Object.keys(configured)) {
    if (prior[key] === undefined) delete process.env[key];
    else process.env[key] = prior[key];
  }
}
assert.equal((await call(auth, "action=logout", cookie, cross, "POST")).code, 403);
assert.equal((await call(auth, "action=logout", cookie)).code, 403);
const end = await call(auth, "action=logout", cookie, {}, "POST");
assert.equal(end.code, 204);
assert.ok(end.headers["set-cookie"].every(value => value.endsWith("Max-Age=0")));
console.log("Play login, PKCE, Google signature and claims, session isolation and logout passed.");
