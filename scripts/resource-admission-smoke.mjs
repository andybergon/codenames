import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import EmbeddedPostgres from "embedded-postgres";
import { ADMISSION_SCHEMA, createAdmissionStore, ensureAdmissionSchema } from "../server/resource-admission.js";
import { handleRecommendationExplanationRequest } from "../server/recommendation-explanation-service.js";
import { handlePlayAnalyticsRequest } from "../server/play-analytics-service.js";

// No environment database or provider credentials are used by this test.
const port = await new Promise((resolve, reject) => {
  const server = createServer();
  server.once("error", reject);
  server.listen(0, "127.0.0.1", () => {
    const selected = server.address().port;
    server.close(() => resolve(selected));
  });
});
const directory = await mkdtemp(join(tmpdir(), "treats-admission-"));
const database = new EmbeddedPostgres({
  databaseDir: join(directory, "database"), port,
  user: "test", password: "isolated-test-only", persistent: true,
  createPostgresUser: false,
  postgresFlags: ["-h", "127.0.0.1", "-k", directory],
  onLog: () => {}, onError: () => {},
});
const clients = [];
try {
  await database.initialise();
  await database.start();
  for (let index = 0; index < 12; index += 1) {
    const client = database.getPgClient("postgres", "127.0.0.1");
    await client.connect();
    clients.push(client);
  }
  await clients[0].query("BEGIN");
  await clients[0].query(ADMISSION_SCHEMA);
  let recoveredSchemaRaces = 0;
  const concurrentSetup = clients.slice(1).map((client) => ensureAdmissionSchema(async (sql, params) => {
    try { return (await client.query(sql, params)).rows; }
    catch (error) { if (["23505", "42P07"].includes(error.code)) recoveredSchemaRaces += 1; throw error; }
  }));
  let blockedCreators = 0;
  for (let attempt = 0; attempt < 100 && blockedCreators !== 11; attempt += 1) {
    blockedCreators = (await clients[0].query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE 'CREATE TABLE IF NOT EXISTS resource_admission%'")).rows[0].n;
    if (blockedCreators !== 11) await new Promise((resolve) => setTimeout(resolve, 5));
  }
  await clients[0].query("COMMIT");
  await Promise.all(concurrentSetup);
  assert.equal(blockedCreators, 11);
  assert.equal(recoveredSchemaRaces, 11, "eleven independent cold creators recover the real catalog race");
  const postgresVersion = (await clients[0].query("SHOW server_version")).rows[0].server_version;
  const stores = clients.map((client) => createAdmissionStore(async (sql, params) => (await client.query(sql, params)).rows));
  const reset = () => clients[0].query("TRUNCATE resource_admission");

  const play = await Promise.all(stores.map(store => store.acquire("play_inference")));
  assert.equal(play.filter(Boolean).length, 6);
  assert.ok(await stores[0].acquire("semantic", 3), "cloud Play has a separate budget");
  await Promise.all(play.filter(Boolean).map(lease => lease.release()));
  await reset();

  const leases = await Promise.all(stores.map((store) => store.acquire("semantic", 3)));
  assert.equal(leases.filter(Boolean).length, 2, "12 independent connections admit exactly six provider slots");
  await Promise.all(leases.filter(Boolean).map((lease) => lease.release()));
  await leases.find(Boolean).release();
  const replacement = await stores[0].acquire("semantic", 3);
  assert.ok(replacement, "release is idempotent and frees capacity");
  await clients[0].query("UPDATE resource_admission SET leases = jsonb_build_array(jsonb_build_object('id', 'expired', 'cost', 6, 'expires', 0))");
  assert.ok(await stores[1].acquire("semantic", 3), "expired worker leases recover");
  await replacement.release();
  assert.equal((await clients[0].query("SELECT jsonb_array_length(leases) AS n FROM resource_admission")).rows[0].n, 1, "stale release cannot remove a new lease");

  await reset();
  for (let index = 0; index < 10; index += 1) {
    const lease = await stores[index % stores.length].acquire("semantic", 3);
    assert.ok(lease);
    await lease.release();
  }
  assert.equal(await stores[0].acquire("semantic"), null, "released work still consumes minute quota");
  await clients[0].query("UPDATE resource_admission SET minute = minute - 1, hour_used = 120");
  assert.equal(await stores[0].acquire("semantic"), null, "hour quota survives minute rollover");
  await clients[0].query("UPDATE resource_admission SET hour = hour - 1, day_used = 1000");
  assert.equal(await stores[0].acquire("semantic"), null, "day quota survives hour rollover");
  await clients[0].query("UPDATE resource_admission SET day = day - 1");
  assert.ok(await stores[0].acquire("semantic"), "new day recovers admission");

  await clients[0].query("UPDATE resource_admission SET minute = minute + 1, minute_used = 30");
  assert.equal(await stores[0].acquire("semantic"), null, "an older statement window cannot reset newer counters");

  await reset();
  let providerCalls = 0;
  let releaseProviders;
  const blocked = new Promise((resolve) => { releaseProviders = resolve; });
  let admissions = 0;
  let allAdmitted;
  const admitted = new Promise((resolve) => { allAdmitted = resolve; });
  const recommendations = Array.from({ length: 15 }, (_, index) => ({ id: `fixture-${index}`, clue: "MEDICAL", targets: ["DOCTOR"] }));
  const calls = stores.map((store) => handleRecommendationExplanationRequest({
    method: "POST", body: { recommendations }, apiKey: "mock-only", databaseUrl: "synthetic",
    admissionFactory: () => ({ async acquire(...args) {
      const lease = await store.acquire(...args);
      if (++admissions === stores.length) allAdmitted();
      return lease;
    } }),
    fetchImpl: async () => {
      providerCalls += 1;
      await blocked;
      return Response.json({}, { status: 502 });
    },
  }));
  // Wait for each connection to finish its admission statement, not for providers.
  await admitted;
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(providerCalls, 6, "12 requests fan out to only six mocked provider calls");
  releaseProviders();
  const responses = await Promise.all(calls);
  assert.equal(responses.filter(({ status }) => status === 429).length, 10);
  assert.equal(responses.filter(({ status }) => status === 502).length, 2);
  assert.equal((await clients[0].query("SELECT jsonb_array_length(leases) AS n FROM resource_admission")).rows[0].n, 0);

  const failedClosed = await handleRecommendationExplanationRequest({
    method: "POST", body: { recommendations }, apiKey: "mock-only", databaseUrl: "synthetic",
    admissionFactory: () => { throw new Error("synthetic outage"); },
    fetchImpl: () => { throw new Error("must not call provider"); },
  });
  assert.equal(failedClosed.status, 503);

  await reset();
  let partialCalls = 0;
  let settleRemaining;
  const remaining = new Promise((resolve) => { settleRemaining = resolve; });
  let chunksStarted;
  const started = new Promise((resolve) => { chunksStarted = resolve; });
  let completed = false;
  const partial = handleRecommendationExplanationRequest({
    method: "POST", body: { recommendations }, apiKey: "mock-only", databaseUrl: "synthetic",
    admissionFactory: () => stores[0],
    fetchImpl: async () => {
      const ordinal = ++partialCalls;
      if (partialCalls === 3) chunksStarted();
      if (ordinal === 1) throw new Error("early mock failure");
      await remaining;
      return Response.json({}, { status: 502 });
    },
  }).then((result) => { completed = true; return result; });
  await started;
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(completed, false, "early failure cannot release other provider attempts");
  assert.equal((await clients[1].query("SELECT jsonb_array_length(leases) AS n FROM resource_admission")).rows[0].n, 1);
  settleRemaining();
  assert.equal((await partial).status, 502);
  assert.equal(partialCalls, 3);
  assert.equal((await clients[1].query("SELECT jsonb_array_length(leases) AS n FROM resource_admission")).rows[0].n, 0);

  await reset();
  const snapshotLeases = await Promise.all(stores.map((store) => store.acquire("analytics_snapshot")));
  assert.equal(snapshotLeases.filter(Boolean).length, 8);
  let replayReads = 0;
  const limitedBody = { action: "snapshot", get snapshotCode() { replayReads += 1; throw new Error("must not decode"); } };
  const rotatingGuests = await Promise.all(stores.map((store) => handlePlayAnalyticsRequest({
    method: "POST", body: limitedBody, headers: {}, databaseUrl: "synthetic",
    storeFactory: () => ({}), admissionFactory: () => store,
  })));
  assert.ok(rotatingGuests.every(({ status }) => status === 429));
  assert.equal(replayReads, 0, "cookie-less requests are throttled before replay");
  await Promise.all(snapshotLeases.filter(Boolean).map((lease) => lease.release()));
  const feedbackLeases = await Promise.all(stores.map((store) => store.acquire("analytics_feedback")));
  assert.equal(feedbackLeases.filter(Boolean).length, 4);
  const feedbackLimited = await handlePlayAnalyticsRequest({
    method: "POST", body: { action: "feedback" }, databaseUrl: "synthetic",
    storeFactory: () => ({}), admissionFactory: () => stores[0],
  });
  assert.equal(feedbackLimited.status, 429);
  await Promise.all(feedbackLeases.filter(Boolean).map((lease) => lease.release()));
  assert.equal((await clients[0].query("SELECT count(*)::int AS n FROM resource_admission")).rows[0].n, 2);
  console.log(JSON.stringify({ postgresVersion, connections: 12, recoveredSchemaRaces, semanticRequests: 12, mockedProviderCalls: providerCalls, partialFailureProviderCalls: partialCalls, rejectedSemanticRequests: 10, snapshotConcurrency: 8, feedbackConcurrency: 4, replayReads, realProviderCalls: 0, result: "passed" }));
} finally {
  await Promise.all(clients.map((client) => client.end()));
  await database.stop();
}
