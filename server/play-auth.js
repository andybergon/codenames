import * as oidc from "openid-client";
import { playQuotaKey } from "./play-quota.js";
import {
  CHALLENGE, SESSION, clearCookie, playCookie, playOrigin, readPlayCookie,
} from "./play-session.js";

const callback = "/api/play-auth";
const google = {
  issuer: "https://accounts.google.com",
  authorization_endpoint: "https://accounts.google.com/o/oauth2/v2/auth",
  token_endpoint: "https://oauth2.googleapis.com/token",
  jwks_uri: "https://www.googleapis.com/oauth2/v3/certs",
  id_token_signing_alg_values_supported: ["RS256"],
};

export function playAuth(env, fetchImpl) {
  let config;
  function provider() {
    if (!config) {
      config = new oidc.Configuration(google, env.TREATS_GOOGLE_CLIENT_ID,
        env.TREATS_GOOGLE_CLIENT_SECRET);
      config.timeout = 10;
      if (fetchImpl) config[oidc.customFetch] = fetchImpl;
      oidc.enableNonRepudiationChecks(config);
    }
    return config;
  }
  return async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const origin = playOrigin(req, env);
    if (!origin || !env.TREATS_CLOUD_INFERENCE) return res.writeHead(404).end();
    const redirect = (url, cookies) => {
      if (cookies.length) res.setHeader("Set-Cookie", cookies);
      res.setHeader("Location", String(url));
      res.writeHead(303).end();
    };
    const sameSite = req.headers["sec-fetch-site"] === "same-origin";
    const url = new URL(req.url, origin);
    if (url.origin !== origin || url.pathname !== callback) return res.writeHead(400).end();
    const action = url.searchParams.get("action");
    if (sameSite && action === "session" && req.method === "GET") {
      const signedIn = Boolean(await readPlayCookie(req, env, origin, SESSION));
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ signedIn }));
    }
    if (sameSite && action === "logout" && req.method === "POST" && req.headers.origin === origin) {
      res.setHeader("Set-Cookie", [clearCookie(SESSION), clearCookie(CHALLENGE)]);
      return res.writeHead(204).end();
    }
    if (sameSite && action === "login" && req.method === "GET") {
      const state = oidc.randomState();
      const nonce = oidc.randomNonce();
      const verifier = oidc.randomPKCECodeVerifier();
      const location = oidc.buildAuthorizationUrl(provider(), {
        redirect_uri: origin + callback, scope: "openid", response_type: "code",
        prompt: "select_account", nonce, state, code_challenge_method: "S256",
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      });
      return redirect(location, [await playCookie(env, origin, CHALLENGE, { state, nonce, verifier })]);
    }
    if (req.method !== "GET" || action !== null || !url.searchParams.has("state"))
      return res.writeHead(403).end();

    const challenge = await readPlayCookie(req, env, origin, CHALLENGE);
    const cookies = [clearCookie(CHALLENGE)];
    // The only cross-site entry point accepts a short-lived, browser-bound
    // Google response. Never forward a user-supplied return URL or token.
    if (!challenge || challenge.state !== url.searchParams.get("state")) {
      // Another tab may have started a newer flow. Leave its cookie alone.
      return redirect("/?mode=play&login=failed", []);
    }
    try {
      const tokens = await oidc.authorizationCodeGrant(provider(), url, {
        pkceCodeVerifier: challenge.verifier,
        expectedState: challenge.state,
        expectedNonce: challenge.nonce,
        idTokenExpected: true,
      });
      const quota = playQuotaKey(env, tokens.claims()?.sub);
      cookies.push(await playCookie(env, origin, SESSION, { quota }));
    } catch {
      return redirect("/?mode=play&login=failed", cookies);
    }
    return redirect("/?mode=play&login=success", cookies);
  };
}
