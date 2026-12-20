import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { PlayLimitError, validPlayQuotaKey } from "./play-quota.js";

// Each Play account has these limits across aliases and both scoring routes.
// Anonymous analytics and paid explanations retain their service-wide limits.
export const RESOURCE_LIMITS = Object.freeze({
  semantic: { minute: 30, hour: 120, day: 1000, concurrent: 6 },
  play_inference: { minute: 60, hour: 600, day: 3000, concurrent: 6 },
  analytics_snapshot: { minute: 120, hour: 1000, day: 10000, concurrent: 8 },
  analytics_feedback: { minute: 20, hour: 100, day: 500, concurrent: 4 },
});
export const ADMISSION_LEASE_SECONDS = 90;
export const ADMISSION_SCHEMA = `CREATE TABLE IF NOT EXISTS resource_admission (
  scope TEXT PRIMARY KEY,
  minute BIGINT NOT NULL, hour BIGINT NOT NULL, day BIGINT NOT NULL,
  minute_used INTEGER NOT NULL, hour_used INTEGER NOT NULL, day_used INTEGER NOT NULL,
  leases JSONB NOT NULL
)`;

// ON CONFLICT locks and tests the current row, including after a concurrent wait.
// The server supplies the entire row key. Rejected requests create no row.
export const ADMISSION_SQL = `
  INSERT INTO resource_admission AS budget
    (scope, minute, hour, day, minute_used, hour_used, day_used, leases)
  VALUES ($1, floor(extract(epoch FROM now()) / 60),
    floor(extract(epoch FROM now()) / 3600), floor(extract(epoch FROM now()) / 86400),
    $2, $2, $2, jsonb_build_array(jsonb_build_object(
      'id', $3::text, 'cost', $2::int, 'expires', extract(epoch FROM now()) + $8::int)))
  ON CONFLICT (scope) DO UPDATE SET
    minute = greatest(budget.minute, EXCLUDED.minute), hour = greatest(budget.hour, EXCLUDED.hour), day = greatest(budget.day, EXCLUDED.day),
    minute_used = CASE WHEN budget.minute >= EXCLUDED.minute THEN budget.minute_used ELSE 0 END + $2,
    hour_used = CASE WHEN budget.hour >= EXCLUDED.hour THEN budget.hour_used ELSE 0 END + $2,
    day_used = CASE WHEN budget.day >= EXCLUDED.day THEN budget.day_used ELSE 0 END + $2,
    leases = (SELECT COALESCE(jsonb_agg(lease), '[]'::jsonb)
      FROM jsonb_array_elements(budget.leases) AS lease
      WHERE (lease->>'expires')::numeric > extract(epoch FROM now())) || EXCLUDED.leases
  WHERE (CASE WHEN budget.minute >= EXCLUDED.minute THEN budget.minute_used ELSE 0 END) + $2 <= $4
    AND (CASE WHEN budget.hour >= EXCLUDED.hour THEN budget.hour_used ELSE 0 END) + $2 <= $5
    AND (CASE WHEN budget.day >= EXCLUDED.day THEN budget.day_used ELSE 0 END) + $2 <= $6
    AND (SELECT COALESCE(sum((lease->>'cost')::int), 0)
      FROM jsonb_array_elements(budget.leases) AS lease
      WHERE (lease->>'expires')::numeric > extract(epoch FROM now())) + $2 <= $7
  RETURNING scope, day_used`;

// Report the longest exhausted window without another database round trip.
// Only the upsert decides admission. If another transaction used the last
// slot after our snapshot, give the same short retry as a busy account.
const PLAY_ADMISSION_SQL = `WITH admitted AS (${ADMISSION_SQL}), blocked AS (
  SELECT CASE
    WHEN day_used >= $6 AND day >= floor(extract(epoch FROM now()) / 86400) THEN 86400
    WHEN hour_used >= $5 AND hour >= floor(extract(epoch FROM now()) / 3600) THEN 3600
    WHEN minute_used >= $4 AND minute >= floor(extract(epoch FROM now()) / 60) THEN 60
  END AS seconds
  FROM resource_admission WHERE scope = $1 AND NOT EXISTS (SELECT FROM admitted)
)
SELECT day_used, NULL::int AS seconds, NULL::int AS retry_after FROM admitted
UNION ALL
SELECT NULL, seconds, coalesce(ceil(seconds - mod(extract(epoch FROM now()), seconds))::int, 5)
FROM blocked`;

export const RELEASE_SQL = `UPDATE resource_admission SET leases = (
  SELECT COALESCE(jsonb_agg(lease), '[]'::jsonb)
  FROM jsonb_array_elements(leases) AS lease WHERE lease->>'id' <> $2
) WHERE scope = $1`;

// Piggyback on the first release of each account's UTC day. Only touch old
// Play rows, long past any 90-second lease. Never wait on an active account.
const PLAY_RELEASE_AND_PRUNE_SQL = `WITH expired AS (
  SELECT scope FROM resource_admission
  WHERE starts_with(scope, 'play_inference:') AND scope <> $1
    AND day < floor(extract(epoch FROM now()) / 86400) - 1
  LIMIT 32 FOR UPDATE SKIP LOCKED
), pruned AS (
  DELETE FROM resource_admission USING expired
  WHERE resource_admission.scope = expired.scope
)
${RELEASE_SQL}`;

const ready = new Map();

export async function ensureAdmissionSchema(query) {
  try {
    await query(ADMISSION_SCHEMA);
  } catch (error) {
    if (!["23505", "42P07"].includes(error.code)) throw error;
    // A concurrent creator may win the catalog race despite IF NOT EXISTS.
    // Verify the committed table shape instead of swallowing arbitrary errors.
    await query(`SELECT scope, minute, hour, day, minute_used, hour_used, day_used, leases
      FROM resource_admission LIMIT 0`);
  }
}

export function createResourceAdmission(databaseUrl) {
  if (!databaseUrl) throw new Error("Resource admission database is not configured.");
  const sql = neon(databaseUrl);
  const query = (text, params = []) => sql.query(text, params, {
    fetchOptions: { signal: AbortSignal.timeout(5_000), redirect: "error" },
  });
  return createAdmissionStore(query, async () => {
    if (!ready.has(databaseUrl)) {
      ready.set(databaseUrl, ensureAdmissionSchema(query).catch((error) => {
        ready.delete(databaseUrl);
        throw error;
      }));
    }
    await ready.get(databaseUrl);
  });
}

export function createAdmissionStore(query, ensureReady = async () => {}) {
  return {
    async acquire(scope, cost = 1, quota) {
      const limits = RESOURCE_LIMITS[scope];
      const play = scope === "play_inference";
      if (typeof scope !== "string" || !Object.hasOwn(RESOURCE_LIMITS, scope) ||
          (play ? !validPlayQuotaKey(quota) || cost !== 1 : quota !== undefined) ||
          !Number.isSafeInteger(cost) || cost < 1 ||
          cost > Math.min(limits.minute, limits.hour, limits.day, limits.concurrent)) {
        throw new Error("Invalid resource admission request.");
      }
      await ensureReady();
      const rowKey = play ? scope + ":" + quota : scope;
      const id = randomUUID();
      const rows = await query(play ? PLAY_ADMISSION_SQL : ADMISSION_SQL, [rowKey, cost, id,
        limits.minute, limits.hour, limits.day, limits.concurrent, ADMISSION_LEASE_SECONDS]);
      if (play && !rows[0]?.day_used) {
        throw new PlayLimitError(rows[0]?.seconds, rows[0]?.retry_after ?? 5);
      }
      if (!rows.length) return null;
      const release = play && rows[0].day_used === 1 ? PLAY_RELEASE_AND_PRUNE_SQL : RELEASE_SQL;
      return { async release() { await query(release, [rowKey, id]); } };
    },
  };
}

export function throttledResult() {
  return {
    status: 429,
    headers: { "Retry-After": "60", "Cache-Control": "private, no-store" },
    body: { code: "rate_limited", error: "Service capacity reached. Please try again later." },
  };
}
