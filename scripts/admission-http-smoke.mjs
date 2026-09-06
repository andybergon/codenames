import assert from "node:assert/strict";
import { neonConfig } from "@neondatabase/serverless";
import { createResourceAdmission } from "../server/resource-admission.js";

const originalFetch = neonConfig.fetchFunction;
let calls = 0;
try {
  neonConfig.fetchFunction = async (_url, options) => {
    calls += 1;
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    const body = JSON.parse(options.body);
    const returnsScope = body.query.includes("RETURNING scope");
    return Response.json({
      fields: returnsScope ? [{ name: "scope", dataTypeID: 25 }] : [],
      rows: returnsScope ? [["semantic"]] : [],
      command: returnsScope ? "INSERT" : "CREATE",
      rowCount: returnsScope ? 1 : 0,
      rowAsArray: true,
    });
  };
  const admission = createResourceAdmission("postgresql://mock:local-only@fixture.invalid/test");
  const lease = await admission.acquire("semantic");
  assert.ok(lease);
  await lease.release();
  assert.equal(calls, 3, "schema, admission and release all use the bounded transport");

  let timeoutCalls = 0;
  neonConfig.fetchFunction = async (_url, options) => {
    timeoutCalls += 1;
    return new Promise((_resolve, reject) => {
      options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true });
    });
  };
  const start = performance.now();
  // Keep this synthetic transport alive until AbortSignal.timeout fires.
  const keepAlive = setInterval(() => {}, 1000);
  try {
    await assert.rejects(admission.acquire("semantic"));
  } finally {
    clearInterval(keepAlive);
  }
  const elapsedMs = performance.now() - start;
  assert.equal(timeoutCalls, 1, "timed-out admission does not retry transparently");
  assert.ok(elapsedMs >= 4900 && elapsedMs < 8000);
  console.log(JSON.stringify({ mockedRequests: calls, redirectPolicy: "error", timeoutRequests: timeoutCalls, timeoutElapsedMs: Math.round(elapsedMs), realNetworkRequests: 0, result: "passed" }));
} finally {
  neonConfig.fetchFunction = originalFetch;
}
