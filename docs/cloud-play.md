# Cloud Play

## 1. What runs where

Guests play locally. **Sign in with Google** on the Play screen unlocks **Settings → All bots → Run bots** on a cloud host. Any Google account can sign in. The optional [human teammate pairing](#4-enable-human-teammates-on-a-private-host) becomes the default for new English Core games when both tables are installed, unless the device remembers a local preference. Train and Italian Play stay local. The private Mac preview uses its own network access boundary.

The standard Node function receives the key for clue selection. It searches the 30,000-clue BGE-small index for the active team when a bot gives a clue or a human opens **Hints**. Older clients that omit the team still receive both rankings. Guess requests contain public words and clues grouped by author. The function uses BGE-small for bot clues and looks up human clues in a separate 768-dimensional bank. The pack includes the 800 English board words plus the extra sample word, MARS. It includes no Python runtime, neural network weights, user history or secret. Each warm instance keeps the parsed data in memory.

Each scoring instance can reuse [English word scores](clue-engine.md#english-board-cache) across requests. The standard function keeps up to 100 public BGE-small word columns (12 MB at 30k). The separate partner function keeps means and disagreement for up to 64 Core words (30.72 MB). Both limits describe the numeric arrays alone. Neither cache stores roles, clue history, user identifiers or decisions. Eviction or instance teardown causes recomputation. Authentication, per-user admission and provider controls still run as before.

Only uncached human clues and one fixed public control word go to the configured provider. The control must match its centered reference at cosine similarity of at least 0.99. The handler rejects incompatible vectors, unknown bot clues, mismatched hosts and failed requests. It never switches providers. The app asks for fresh consent when reopening a game. Shared links identify the host type but carry no authorization or provider endpoints.

### Google sign-in

The Google Auth Platform project `treats-andybergon` uses an external audience and the **Treats web** web application client. Register each exact HTTPS callback for the production aliases.

- `https://treats.andybergon.me/api/play-auth`
- `https://codenames.andybergon.me/api/play-auth`
- `https://treats-game.vercel.app/api/play-auth`

Set `TREATS_PLAY_ORIGINS` to those origins separated by commas, without paths or trailing slashes. Other aliases stay local-only. Configure the [privacy page](https://treats.andybergon.me/privacy.html) in Google Auth Platform. The brand icon comes from [Google](https://www.gstatic.com/images/branding/productlogos/googleg/v6/24px.svg).

Use the following server variables in Vercel Production. Copy only the matching Doppler values from `apps/shared`. Never expose them as Vite variables.

| Doppler | Vercel |
|---|---|
| `CODENAMES_GOOGLE_CLIENT_ID` | `TREATS_GOOGLE_CLIENT_ID` |
| `CODENAMES_GOOGLE_CLIENT_SECRET` | `TREATS_GOOGLE_CLIENT_SECRET` |
| `CODENAMES_PLAY_SESSION_SECRET` | `TREATS_PLAY_SESSION_SECRET` |

Use a dedicated random session key with at least 32 bytes of entropy, encoded as base64url. The build checks configuration before fetching data. Only the registered origins are published in `treats-google`. A standard build with cloud inference off needs no sign-in configuration.

[Sign-in](../server/play-auth.js) uses Google OpenID Connect with authorization code, PKCE, state and nonce. A ten-minute, host-only HttpOnly cookie binds the return to this browser. After validating the ID token and signature, the handler derives a pseudonymous [quota key](../server/play-quota.js) from the verified subject and discards the raw ID and Google tokens. The [encrypted session cookie](../server/play-session.js) carries that key for seven days on this host. Sign out clears both cookies in this browser. Other devices sign in separately and use the same [account allowance](resource-admission.md#cloud-play).

The two hosted scoring handlers verify the session and origin before taking an admission lease. A missing, expired or older session without an account key returns 401 on a registered same-origin request. The client pauses a server game for sign-in and still requires **Use server** before resuming. Keep the current board and setup in the browser throughout login. Sign-in never syncs games or authorizes a shared position. The quota key stays out of analytics, game saves, links and browser-visible session responses.

## 2. Prepare a private pack

Follow the [study setup](evaluations/association-study/reproduce.md#1-prepare-and-validate-the-term-list) through generation of the local BGE cache and the finalized index for your chosen provider. The Google option uses the [Gemini index recipe](evaluations/association-study/cloud.md#4-reproduction). Run one of these commands from the repository root.

| Provider | Preparation command | Production credentials |
|---|---|---|
| Google | `node scripts/prepare-play-pack.mjs google` | `GEMINI_API_KEY` |
| Cloudflare | `node scripts/prepare-play-pack.mjs cloudflare` | `CLOUDFLARE_ACCOUNT_ID`, `WORKERS_AI_TOKEN` |

The Google preparation command needs a process-scoped API key to embed the missing public board words plus a control in one request. Cloudflare preparation runs the pinned Gemma text encoder locally, offline. The script writes `.cache/play-packs/<provider>.bin` and prints its size and SHA-256. Keep this roughly 154 MB file private. The model banks are incompatible even at equal dimensions.

## 3. Configure the host

For a release, stage the chosen pack under a versioned pathname in a **private** Vercel Blob store. Set these server-side build and function environment variables together.

- `TREATS_CLOUD_INFERENCE` selects `google` or `cloudflare`. An unset variable keeps the default local-only build and a disabled endpoint.
- `TREATS_PACK_BLOB` is the private pathname. `BLOB_READ_WRITE_TOKEN` provides build access. `TREATS_PACK_SHA256` pins the generated bytes.
- `DATABASE_URL` stores [per-account counters](resource-admission.md#cloud-play). Add only the credentials for the selected provider. For Cloudflare use Workers AI Read scoped to the intended account. Never use a DNS token or a VITE-prefixed secret.

The Treats Cloudflare credentials live in Doppler project `apps`, config `shared`. Map `CODENAMES_CLOUDFLARE_ACCOUNT_ID` to `CLOUDFLARE_ACCOUNT_ID` and `CODENAMES_WORKERS_AI_TOKEN` to `WORKERS_AI_TOKEN` on the server. Fetch the two named values individually. Do not inject the full shared config.

Vite stages and checks the file during the build before advertising the provider in HTML. The function includes `server/assets/play.bin`. It stays outside the web root and the app checks the model ID on every request. Outside Vercel, omitting the Blob pathname allows a local build to read the generated pack directly. Use a separate output directory for cloud build checks while the private Mac preview is running. Vite dev and static preview alone do not run Vercel functions.

Before enabling traffic, exercise an uncached human clue on the target provider and check pack compatibility, quota and response time. When an account reaches its limit, the server returns 429 and the player can retry the same turn later. A database or provider failure pauses play for retry. The [comparison](evaluations/association-study/cloud.md) describes the evidence behind the 30k choice.

## 4. Enable human teammates on a private host

The optional [Four and Combined + SWOW pairing](clue-engine.md#human-teammates) uses private study artifacts. Require Google sign-in on Vercel and keep the raw data, fitted weights and tables private. Source and fitted-data rights need review before any distribution of those files. A provider configuration alone never enables these tables.

1. Prepare and verify the tables on the study machine with `node scripts/partner-play-smoke.mjs --private`. Use the same version of the 30,000-word dictionary as the direct provider.
2. For a private hosted build, put just the following files from `.cache/strategy-study/` under one versioned prefix in private Blob storage. Preserve the relative directories. Set `TREATS_PARTNER_BLOB_PREFIX` to a relative Blob pathname such as `treats/four-swow-v1` and `TREATS_HUMAN_PLAY=1` for both build and runtime. Keep the base provider and admission settings above. A local build without this prefix uses the files on disk.
   - `owner/manifest.json`, `owner/bge.f32`, `owner/gemini.f32`, `owner/mini.f32`, `owner/gemma.f32`
   - `mobile/norms/decision.json`, `mobile/norms/lookup.json`, `mobile/norms/decision.bin`
3. Check that the page advertises both the original provider and `treats-partner=four-swow-v1`. In a private preview, inspect the packaged files, time a cold request, and verify each human seat, a bank miss and a resumed game on the target host.

The build stages only those files under `server/partner-assets/.cache/strategy-study/` and checks their digests before advertising the pairing. The separate `/api/play-partner` function carries about 204 MB of tables, independent of the 154 MB base pack. It shares the account’s request allowance with the standard function. It receives the key for Four, and only the clue, number, public words and remaining indices for Combined + SWOW. The browser asks the standard function for fallback scores only after an explicit lookup miss. Provider errors, malformed replies, unavailable tables and throttling pause play. Removing the flag disables the endpoint and a fresh build removes the capability and staged files.
