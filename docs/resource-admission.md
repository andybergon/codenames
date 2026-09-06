# Public resource admission

Public explanations and anonymous analytics retain their existing guest policy.
Before paid calls or analytics replay, `server/resource-admission.js` atomically
claims capacity in the configured `DATABASE_URL` database. All aliases and
workers sharing that database share the same three server-owned budget rows.
No IP address, new browser identifier, clue, or feedback content is stored here.

The conservative source defaults are:

- Semantic: 30 provider chunks/minute, 120/hour, 1,000/day, six concurrent chunks.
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
