# Public resource admission

Public explanations and anonymous analytics retain their existing guest policy.
Before paid calls or analytics replay, `server/resource-admission.js` atomically
claims capacity in the configured `DATABASE_URL` database. All aliases and
workers sharing that database share the same four server-owned budget rows.
No IP address, new browser identifier, clue, or feedback content is stored here.

The conservative source defaults are:

- Semantic: 30 provider chunks/minute, 120/hour, 1,000/day, six concurrent chunks.
- Cloud Play (`play_inference`) allows 60 requests per minute, 600 per hour, 3,000 per day and six concurrent. Each validated request costs one unit before pack loading or scoring. Only a human guess request may make a provider call, at most one batch per request.
- Analytics snapshots: 120 requests/minute, 1,000/hour, 10,000/day, eight concurrent requests.
- Player feedback: 20 requests/minute, 100/hour, 500/day, four concurrent requests.

Windows follow database UTC time. A semantic request consumes one unit for each
up-to-five-recommendation chunk, including failed provider requests. A request
with 15 recommendations consumes three units atomically, before fan-out.
These are request/resource caps, not estimates of incurred USD. They bound
aggregate abuse across cookie rotation, not fairness between players. An abusive
guest can exhaust shared capacity, so edge controls can still improve fairness.
Adjust defaults in source after reviewing normal traffic requirements, not from
client fields. Existing analytics retention and collection policy are unchanged.

PostgreSQL `INSERT ... ON CONFLICT ... WHERE` serializes admission on the budget
row. Releasing a lease removes only its random ID and never refunds spent quota.
Semantic batches await every provider attempt before releasing, even if one
chunk fails early. Provider requests retain their 30-second timeout. Leases
expire after 90 seconds to recover crashed workers. Admission database requests
have a five-second client timeout; unavailable admission fails closed with 503.
Concurrent first-use table creation recovers catalog conflicts only after
verifying that the committed table exposes the required columns.
Expired leases are pruned on successful admission and rejected requests do not
create additional rows. Limits apply to admitted work; they cannot prevent the
cost of receiving HTTP traffic or querying the limiter itself.

Exhausted capacity returns 429 with `Retry-After: 60`. Semantic explanation
controls keep their existing explicit Retry action and per-clue single-flight
guard. They do not automatically retry paid work. Analytics retains the newest
pending snapshot, respects backoff across flush/interval/beacon paths, and stops
for the page lifetime on `503/not_configured`. Reload rechecks configuration.
An observed successful upload remains acknowledged if the controller is torn
down before the response is processed, avoiding a redundant resend on reload.
Feedback errors preserve the existing user-visible retry flow and ownership gate.

## Setup and rollout

`OPENAI_API_KEY` alone no longer enables semantic calls: `DATABASE_URL` is also
required, including local paid development. Keyless gameplay remains local.
The application creates the small `resource_admission` table on first use, using
the existing database setup convention. Deployment therefore needs database
permissions to create that table. No existing analytics rows are migrated or
deleted. Review these source defaults and confirm aliases share one database
before rollout. Source tests do not verify production edge controls or exposure.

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

The checks cover concurrent cold schema creation, weighted contention, quotas
and rollover, lease expiry, stale release, provider request counts, partial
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
