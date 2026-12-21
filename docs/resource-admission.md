# Public resource admission

[Resource admission](../server/resource-admission.js) checks capacity in the configured
PostgreSQL database before model work or analytics replay. Time windows start on
UTC minute, hour and day boundaries according to the database clock.

| Operation | Scope | Unit | Per minute | Per hour | Per day | In flight |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Cloud Play | Google account | Scoring request | 60 | 600 | 3,000 | 6 |
| Semantic explanations | Service | Provider chunk | 30 | 120 | 1,000 | 6 |
| Analytics snapshots | Service | Request | 120 | 1,000 | 10,000 | 8 |
| Player feedback | Service | Request | 20 | 100 | 500 | 4 |

## Cloud Play

[Standard scoring](../api/play-inference.js) and [human teammates](../api/play-partner.js)
share one allowance per verified account across sessions, devices, origins and workers.
Each admitted request costs one unit before pack loading or scoring, even if it fails.
On a human Owner turn, only opening **Hints** requests clue suggestions. Reopening
the panel shares the same pending or completed request. The bot's guess and any
automatic post-game review use separate requests.
A lookup miss followed by a fallback costs two requests. Only the fallback for
an uncached human clue can call an external embedding provider, once per batch.
Local bots consume no server allowance. Total possible spend grows with the number
of active accounts. Infrastructure and provider limits still apply.

[Sign-in](cloud-play.md#google-sign-in) derives a [key](../server/play-quota.js) from
the validated Google subject using HMAC-SHA256 and the session secret. Only the
server can supply this key from the encrypted session. The table stores
`play_inference:<key>`, time windows, counters and temporary leases. It contains
no raw Google ID, IP address, clue or game ID. Never join these keys to analytics.
On the first lease release for each account each UTC day, the database removes
up to 32 unlocked Play rows last used before yesterday UTC. Cleanup depends on traffic.

Missing or legacy sessions require sign-in (401). An exhausted account receives
429 with `play_rate_limited`, the longest exhausted period (`minute`, `hour` or
`day`) and a `Retry-After` delay in seconds until the next boundary. A concurrency
limit or a race for the final slot can return `busy` with a five-second delay.
The browser pauses for manual retry. A separate four-request queue protects
each worker and can return a generic 429 even when an account has capacity.

## Shared services

Public explanations and anonymous analytics each use their own service-wide
rows. A semantic request consumes one unit per chunk of up to five recommendations,
including failed provider requests. A request with 15 recommendations claims
three units atomically before fan-out. These budgets limit aggregate work across
cookie rotation. A guest can exhaust shared capacity. Adjust defaults in source
after reviewing traffic requirements.

## Admission and recovery

PostgreSQL `INSERT ... ON CONFLICT ... WHERE` serializes admission on the budget
row. Releasing a lease removes only its random ID and never refunds spent quota.
Semantic batches await every provider attempt before releasing, even if one
chunk fails early. Provider requests retain their 30-second timeout. Leases
expire after 90 seconds to recover crashed workers. Admission database requests
time out after five seconds. Unavailable admission fails closed with 503.
Concurrent first-use table creation recovers catalog conflicts only after
verifying that the committed table exposes the required columns.
Expired leases are pruned on successful admission and rejected requests do not
create additional rows. Limits apply to admitted work. They cannot prevent the
cost of receiving HTTP traffic or querying the limiter itself.

Exhausted shared budgets return 429 with `Retry-After: 60`. Semantic explanation
controls keep their existing explicit Retry action and per-clue single-flight
guard. They do not automatically retry paid work. Analytics retains the newest
pending snapshot, respects backoff across flush/interval/beacon paths, and stops
for the page lifetime on `503/not_configured`. Reload rechecks configuration.
An observed successful upload remains acknowledged if the controller is torn
down before the response is processed, avoiding a redundant resend on reload.
Feedback errors preserve the existing user-visible retry flow and ownership gate.

## Setup and rollout

Semantic calls require both `OPENAI_API_KEY` and `DATABASE_URL`, including
local paid development. Keyless gameplay remains local.
The application creates the small `resource_admission` table on first use, using
the existing database setup convention. Deployment therefore needs database
permissions to create that table. No existing analytics rows are migrated or
deleted. Both scoring routes use the existing table without a migration. The old
global `play_inference` row stays unused. All aliases must share one database and
the same `TREATS_PLAY_SESSION_SECRET`. Rotating it expires sessions and starts
fresh allowances. The change to encrypted sessions requires one new sign-in
for existing users. Saved games stay on the device. Source tests do not verify
production edge controls or exposure.

### Legacy deployment fence

Old immutable deployments retain their original semantic handler and can bypass
new application admission limits. The `treats-game` project firewall rule
`Fence legacy semantic explanation deployments` denies requests when the host
is outside its reviewed allowlist and either `path` or resolved `target_path`
starts with `/api/explain-recommendations`. Both OR groups carry the same
negated host-set condition. There is no method restriction, client identifier,
SSO requirement, or persistent client ban. Other routes remain unchanged.

The allowlist contains the current public and compatibility aliases plus
explicitly verified guarded immutable deployments. Unknown hosts, including
new preview URLs, cannot use this endpoint until reviewed. Root pages and
local gameplay remain public. The `.js`, trailing-slash, query-string, and
percent-encoded route forms receive the same legacy-host denial.

For firewall commands, set process-scoped `VERCEL_PROJECT_ID` to
`prj_YQoXdpK9outFCz3D8hexcQCVdSpI` and `VERCEL_ORG_ID` to
`team_AcOSN9hD0vACgWTSNVWjf0ri`. Use the existing authenticated CLI; never
export application secrets to inspect or change this rule.

1. Before moving any allowed alias, verify the target deployment's exact commit
   contains the admission implementation from `fdbd52c` and retains its database
   binding. List every deployment, project alias, and domain through terminal
   pagination; compare host coverage rather than inferring it from one probe.
2. Inspect `vercel firewall overview --json` and `vercel firewall diff --json`.
   Preserve unrelated rules and pending changes. Add a reviewed immutable host
   to **both** host conditions without a wildcard or a separate bypass rule.
3. Review the staged rule and publish through the approved release workflow with
   `vercel firewall publish --yes`. This is a project-level control, not a rule
   embedded in a new deployment. See the [Vercel firewall API](https://vercel.com/docs/vercel-firewall/firewall-api).
4. Verify invalid semantic POST requests return application `400` on current
   aliases and approved immutable URLs, but edge `403` with
   `x-vercel-mitigated: deny` on a representative old deployment and legacy
   aliases. Verify homepages remain `200`. Never use valid paid requests as a
   security probe. Recheck active configuration and absence of unpublished changes.

Keep rollback deployment artifacts. Prefer rolling back to a guarded version.
Before promoting pre-admission source onto an allowed alias, first publish a
temporary all-host denial for this endpoint and verify it; otherwise moving the
alias would reopen paid work. Reintroduce host exceptions only after the guarded
version is restored and checked. Do not remove or disable the legacy fence until
all reachable old handlers have another verified equivalent protection. To
correct an over-block, edit the narrow host conditions rather than turning off
the whole firewall or enabling SSO. Firewall edits and removals require draft
review, explicit lifecycle authority, publication, and the same before/after checks.

## Verification

`npm run test:admission` launches a fresh loopback-only PostgreSQL instance in an
OS temporary directory, uses 12 independent connections, and stops its own
process in `finally`. It never reads an environment database URL or contacts an
application provider. The dev-only `embedded-postgres` dependency supplies the
binary ([upstream](https://github.com/leinelissen/embedded-postgres)); normal `npm install` hydrates its required symlinks. If setup deliberately
uses `--ignore-scripts`, run that installed platform package's
`scripts/hydrate-symlinks.js` from its own directory. Root execution and automatic
OS-user creation are not supported. Synthetic database files remain in the
named temporary directory for inspection; no existing service is modified.

The checks cover concurrent cold schema creation, weighted contention, quota
rollover, account isolation across both Play routes, cross-origin session rejection,
inactive row cleanup, lease expiry, stale release, provider request counts, partial
provider failure, failure-closed admission, and rejection before
analytics replay. `npm run check` includes scoring work counts, exact paired
outputs, existing API/ownership checks, and analytics lifecycle tests.
The admission command also mocks the Neon HTTP boundary to check its redirect
policy, actual five-second timeout, and absence of transparent retries.
`node scripts/scoring-pair-comparison.mjs` compares separate versus paired calls
on a small local index with deterministic synthetic vectors. The full local
`npm run benchmark:picker` records current paired timings without model inference,
private corpora, or paid calls. Neither synthetic timing is a production latency
claim.
