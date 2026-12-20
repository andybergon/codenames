import assert from "node:assert/strict";
import { BOARD_ORDER, createGeneratedBoardState } from "../src/board-share.js";
import { CLOUD_MODELS, partnerModel } from "../src/play/inference-models.js";
import { cloudHandler } from "../server/cloud-inference.js";
import { cloudPartnerHandler } from "../server/partner-inference.js";
import { PlayLimitError, playQuotaKey } from "../server/play-quota.js";
import { SESSION, playCookie, signedInOnly } from "../server/play-session.js";

// Called only with the temporary PostgreSQL clients from resource-admission-smoke.
export async function checkPlayAdmission(clients, stores) {
  const env = { TREATS_PLAY_SESSION_SECRET: "test-only".repeat(6) };
  const first = playQuotaKey(env, "mock-account-a");
  const second = playQuotaKey(env, "mock-account-b");
  const play = (account, db = stores[0]) => db.acquire("play_inference", 1, account).catch(error => {
    if (error instanceof PlayLimitError) return null;
    throw error;
  });
  const expectLimit = async (period, maxSeconds) => {
    await assert.rejects(stores[0].acquire("play_inference", 1, first), error => {
      assert.ok(error instanceof PlayLimitError);
      assert.equal(error.period, period);
      assert.ok(Number.isInteger(error.retryAfter) && error.retryAfter > 0 && error.retryAfter <= maxSeconds);
      return true;
    });
  };
  const key = account => "play_inference:" + account;
  for (const invalid of [undefined, "", "mock-account-a", null, "f".repeat(65), [first]]) {
    await assert.rejects(play(invalid), /Invalid resource/);
  }
  await assert.rejects(stores[0].acquire("semantic", 1, first), /Invalid resource/);
  await assert.rejects(stores[0].acquire(key(first)), /Invalid resource/);
  await assert.rejects(stores[0].acquire("play_inference", 2, first), /Invalid resource/);
  assert.equal((await clients[0].query("SELECT count(*)::int AS n FROM resource_admission")).rows[0].n, 0);

  const a = await Promise.all(stores.map(store => play(first, store)));
  assert.equal(a.filter(Boolean).length, 6, "one Play account gets six concurrent leases");
  await expectLimit("busy", 5);
  const b = await Promise.all(stores.map(store => play(second, store)));
  assert.equal(b.filter(Boolean).length, 6, "another account has all six leases available");
  assert.ok(await stores[0].acquire("semantic", 3), "cloud Play has a separate budget");
  await Promise.all(a.filter(Boolean).map(lease => lease.release()));
  assert.equal(await play(second), null, "the first account cannot free the second account's leases");
  await Promise.all(b.filter(Boolean).map(lease => lease.release()));

  // Hold the window forward so a wall-clock rollover cannot make this test flaky.
  await clients[0].query(`UPDATE resource_admission SET minute = minute + 1, minute_used = 59,
    hour = hour + 1, hour_used = 599, day = day + 1, day_used = 2999 WHERE scope = $1`, [key(first)]);
  const finalSlot = await Promise.all(stores.map(store => play(first, store)));
  assert.equal(finalSlot.filter(Boolean).length, 1, "one request gets the final slot under contention");
  await finalSlot.find(Boolean).release();
  const active = await clients[0].query("SELECT minute_used, hour_used, day_used FROM resource_admission WHERE scope = $1", [key(first)]);
  assert.deepEqual(active.rows[0], { minute_used: 60, hour_used: 600, day_used: 3000 });
  await expectLimit("day", 86400);
  const independent = await play(second);
  assert.ok(independent, "an exhausted account does not block another player");
  await independent.release();
  await clients[0].query("UPDATE resource_admission SET day = day - 2 WHERE scope = $1", [key(first)]);
  await expectLimit("hour", 3600);
  await clients[0].query("UPDATE resource_admission SET hour = hour - 2 WHERE scope = $1", [key(first)]);
  await expectLimit("minute", 60);
  await clients[0].query("UPDATE resource_admission SET minute = minute - 2 WHERE scope = $1", [key(first)]);
  const renewed = await play(first);
  assert.ok(renewed, "a new UTC day restores the allowance");
  await renewed.release();

  // Prune old Play rows in bounded batches, never shared scopes, recent counters
  // or another connection's in-flight update. Old releases are safe to replay.
  await clients[0].query(`INSERT INTO resource_admission
    SELECT 'play_inference:' || lpad(i::text, 64, '0'), 0, 0, 0, 1, 1, 1, '[]'::jsonb
    FROM generate_series(1, 34) i`);
  await clients[0].query("UPDATE resource_admission SET day = 0 WHERE scope = 'semantic'");
  await clients[0].query("UPDATE resource_admission SET day = day - 1 WHERE scope = $1", [key(second)]);
  await clients[1].query("BEGIN");
  await clients[1].query("SELECT scope FROM resource_admission WHERE scope = $1 FOR UPDATE", [key("1".padStart(64, "0"))]);
  await clients[0].query("SET lock_timeout = '2s'");
  const newcomer = await play(playQuotaKey(env, "newcomer"));
  await newcomer.release();
  await clients[1].query("ROLLBACK");
  const old = await clients[0].query("SELECT scope FROM resource_admission WHERE day = 0");
  assert.equal(old.rows.length, 3, "one release prunes at most 32 idle Play rows");
  assert.ok(old.rows.some(r => r.scope === "semantic"));
  assert.ok(old.rows.some(r => r.scope === key("1".padStart(64, "0"))));
  assert.equal((await clients[0].query("SELECT scope FROM resource_admission WHERE scope = $1", [key(second)])).rowCount, 1);
  await clients[0].query("RESET lock_timeout");

  await clients[0].query("TRUNCATE resource_admission");
  await checkHostedRequests(clients[0], stores, env, first, second);
}

async function checkHostedRequests(client, stores, secrets, first, second) {
  const origin = "https://play.example.org", alias = "https://other.example.org";
  const env = {
    ...secrets, TREATS_GOOGLE_CLIENT_ID: "test-client", TREATS_GOOGLE_CLIENT_SECRET: "test",
    TREATS_PLAY_ORIGINS: [origin, alias].join(","), TREATS_CLOUD_INFERENCE: "cloudflare",
    TREATS_HUMAN_PLAY: "1", WORKERS_AI_TOKEN: "offline", CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
  };
  const cookie = async (site, quota) => (await playCookie(env, site, SESSION, { quota })).split(";")[0];
  const a = await cookie(origin, first), b = await cookie(origin, second);
  const aAlias = await cookie(alias, first);
  const { cards } = createGeneratedBoardState("Q09ERQAAAAA", BOARD_ORDER.RANDOM, "official", "en");
  const words = cards.map(c => c.word);
  const turn = { clue: "ocean", number: 2, remaining: words.map((_, i) => i) };
  const guess = { action: "guess", words, clues: [turn.clue] };
  const interpret = { action: "interpret", words, turns: [turn] };
  let runs = 0, loads = 0;
  const partner = signedInOnly(env, cloudPartnerHandler(env, {
    admission: () => stores[0],
    load: async () => ({ run() { runs++; return [null]; } }),
  }));
  const base = signedInOnly(env, cloudHandler(env, {
    admission: () => stores[1],
    load: async () => { loads++; throw Error("Must not load the base pack"); },
  }));
  async function send(handler, session, site = origin, body = handler === partner ? interpret : guess) {
    const model = CLOUD_MODELS.cloudflare;
    const req = {
      method: "POST", body,
      headers: {
        "sec-fetch-site": "same-origin", "content-type": "application/json",
        "x-treats-model": handler === partner ? partnerModel(model) : model,
        host: new URL(site).host, origin: site, cookie: session,
        "x-treats-user": second, "x-forwarded-for": "192.0.2.1",
      },
    };
    const res = {
      status: 200, headers: {},
      setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      writeHead(status) { this.status = status; return this; },
      end(value) { this.body = value; },
    };
    await handler(req, res);
    assert.match(res.headers["cache-control"], /no-store/);
    return res;
  }
  assert.equal((await send(base, "")).status, 401);
  assert.equal((await send(partner, a, alias)).status, 401, "each origin needs its own session");
  assert.equal((await send(base, a, origin, { ...guess, quota: second })).status, 400);
  assert.equal((await client.query("SELECT scope FROM resource_admission")).rowCount, 0);
  // A full pre-upgrade global row must not restrict an account after rollout.
  await client.query("INSERT INTO resource_admission VALUES ('play_inference', 0, 0, 999999, 0, 0, 3000, '[]')");
  assert.equal((await send(partner, a)).status, 200);
  await client.query("UPDATE resource_admission SET day = day + 1, day_used = 2999 WHERE scope = $1",
    ["play_inference:" + first]);
  assert.equal((await send(partner, aAlias, alias)).status, 200);
  for (const response of [await send(base, a), await send(base, await cookie(origin, first)),
    await send(partner, aAlias, alias)]) {
    assert.equal(response.status, 429);
    const wait = Number(response.headers["retry-after"]);
    assert.ok(wait > 0 && wait <= 86400);
    assert.deepEqual(JSON.parse(response.body), { code: "play_rate_limited", period: "day" });
  }
  assert.equal(loads, 0, "a denied fallback never opens the pack or calls a provider");
  assert.equal((await send(partner, b)).status, 200);
  assert.equal(runs, 3, "the second account can play even from the same IP address");
  const result = await client.query("SELECT scope, day_used, leases FROM resource_admission ORDER BY scope");
  assert.equal(result.rowCount, 3);
  assert.deepEqual(result.rows.map(r => [r.scope, r.day_used, r.leases]), [
    ["play_inference", 3000, []],
    ["play_inference:" + first, 3000, []],
    ["play_inference:" + second, 1, []],
  ].sort(([x], [y]) => x.localeCompare(y)));
}
