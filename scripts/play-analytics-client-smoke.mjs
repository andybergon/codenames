import assert from "node:assert/strict";
import { createSampleBoardState } from "../src/board-share.js";
import { SIDE } from "../src/gameplay.js";
import {
  GAME_ORIGIN,
  PLAYER_ROLE,
  createPlayGame,
  giveClue,
  guessCard,
  passTurn,
} from "../src/play/game-state.js";
import {
  createPlayAnalyticsSync,
  isAnalyticsEligible,
} from "../src/play/analytics.js";

const sample = createSampleBoardState();

function newGame(origin = GAME_ORIGIN.LOCAL) {
  return createPlayGame({
    cards: sample.cards,
    humanSeat: { side: SIDE.BLUE, role: PLAYER_ROLE.SPYMASTER },
    origin,
    seed: "analytics-client-smoke",
    wordSet: sample.wordSet,
  });
}

function playedGame(origin = GAME_ORIGIN.LOCAL) {
  let game = newGame(origin);
  game.analyticsSequence = 1;
  game = giveClue(game, {
    actor: "human",
    clue: "SPACE",
    number: 1,
    intendedLayoutIds: [0],
  });
  game = passTurn(game, { actor: "bot" });
  game.analyticsSequence = 3;
  return game;
}

{
  const requests = [];
  const sync = createPlayAnalyticsSync({
    activeFlushIntervalMs: 0,
    fetchImpl: async (_url, options) => {
      requests.push(JSON.parse(options.body));
      return response(200, { applied: true });
    },
    storage: memoryStorage(),
    windowImpl: eventTarget(),
  });
  const unplayed = newGame();
  unplayed.analyticsSequence = 1;
  assert.equal(isAnalyticsEligible(unplayed), false);
  assert.equal(sync.record(unplayed, { flush: true }), false);
  assert.equal(sync.record(playedGame(GAME_ORIGIN.SHARED)), false);
  const game = playedGame();
  assert.equal(sync.record(game), true);
  assert.equal(await sync.flush(), true);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].action, "snapshot");
  assert.equal(requests[0].snapshotSequence, 3);
  assert.equal(sync.record(game), false);
  assert.equal(await sync.flush(), true);
  assert.equal(requests.length, 1);
}

{
  const requests = [];
  let releaseFirst;
  const blocked = new Promise((resolve) => {
    releaseFirst = resolve;
  });
  let started;
  const firstStarted = new Promise((resolve) => {
    started = resolve;
  });
  const sync = createPlayAnalyticsSync({
    activeFlushIntervalMs: 0,
    fetchImpl: async (_url, options) => {
      const body = JSON.parse(options.body);
      requests.push(body);
      if (requests.length === 1) {
        started();
        await blocked;
      }
      return response(200, { applied: true });
    },
    storage: memoryStorage(),
    windowImpl: eventTarget(),
  });
  const first = playedGame();
  sync.record(first);
  const flushing = sync.flush();
  await firstStarted;
  const newer = { ...first, analyticsSequence: 4 };
  sync.record(newer);
  releaseFirst();
  assert.equal(await flushing, true);
  assert.deepEqual(
    requests.map(({ snapshotSequence }) => snapshotSequence),
    [3, 4],
  );
}

{
  const requests = [];
  const sync = createPlayAnalyticsSync({
    activeFlushIntervalMs: 0,
    fetchImpl: async (_url, options) => {
      const body = JSON.parse(options.body);
      requests.push(body);
      return response(
        body.action === "feedback" ? 201 : 200,
        body.action === "feedback"
          ? { feedback: { id: "feedback-1" } }
          : { applied: true },
      );
    },
    storage: memoryStorage(),
    windowImpl: eventTarget(),
  });
  const feedback = await sync.submitFeedback(playedGame(), {
    scope: { type: "turn", turn: 1 },
    category: "bot",
    note: "Passed too early",
  });
  assert.equal(feedback.id, "feedback-1");
  assert.deepEqual(
    requests.map(({ action }) => action),
    ["snapshot", "feedback"],
  );
}

{
  const beacons = [];
  const target = eventTarget();
  const sync = createPlayAnalyticsSync({
    activeFlushIntervalMs: 0,
    fetchImpl: async () => response(200, {}),
    navigatorImpl: {
      sendBeacon(url, body) {
        beacons.push({ url, body });
        return true;
      },
    },
    storage: memoryStorage(),
    windowImpl: target,
  });
  sync.record(playedGame());
  target.dispatch("pagehide");
  assert.equal(beacons.length, 1);
  assert.equal(beacons[0].url, "/api/play-analytics");
  sync.destroy();
}

console.log("Play analytics client smoke checks passed.");

function response(status, body) {
  return {
    status,
    ok: status >= 200 && status < 300,
    async json() {
      return body;
    },
  };
}

function memoryStorage() {
  const values = new Map();
  return {
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };
}

function eventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
    dispatch(type) {
      listeners.get(type)?.();
    },
  };
}

function fakeClock() {
  let time = 0;
  let id = 0;
  const jobs = new Map();
  const add = (callback, delay, repeat) => {
    jobs.set(++id, { callback, at: time + delay, repeat });
    return id;
  };
  return {
    now: () => time,
    timers: {
      setTimeout: (callback, delay) => add(callback, delay, 0),
      clearTimeout: (id) => jobs.delete(id),
      setInterval: (callback, delay) => add(callback, delay, delay),
      clearInterval: (id) => jobs.delete(id),
    },
    get size() { return jobs.size; },
    async advance(milliseconds) {
      const end = time + milliseconds;
      while (true) {
        const next = [...jobs.entries()].filter(([, job]) => job.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        const [id, job] = next;
        time = job.at;
        if (job.repeat) job.at += job.repeat;
        else jobs.delete(id);
        job.callback();
        for (let i = 0; i < 20; i += 1) await Promise.resolve();
      }
      time = end;
    },
  };
}

const completed = guessCard(giveClue(newGame(), {
  actor: "human", clue: "SPACE", number: 1, intendedLayoutIds: [0],
}), { actor: "bot", layoutId: sample.cards.find((card) => card.team === "assassin").layoutId });
completed.analyticsSequence = 4;
for (const game of [playedGame(), completed, JSON.parse(JSON.stringify(completed))]) {
  const clock = fakeClock();
  const target = eventTarget();
  const storage = memoryStorage();
  let requests = 0;
  let beacons = 0;
  const sync = createPlayAnalyticsSync({
    timers: clock.timers, now: clock.now, storage, windowImpl: target,
    navigatorImpl: { sendBeacon() { beacons += 1; return true; } },
    fetchImpl: async () => { requests += 1; return response(503, { code: "not_configured" }); },
  });
  sync.record(game);
  assert.equal(await sync.flush(), false);
  assert.equal(sync.state, "disabled");
  assert.equal(clock.size, 0);
  await clock.advance(3_600_000);
  target.dispatch("pagehide");
  sync.record({ ...game, analyticsSequence: 5 }, { flush: true });
  await sync.flush();
  assert.equal(requests, 1);
  assert.equal(beacons, 0);
  assert.equal(clock.size, 0);
  sync.destroy();
  const reloaded = createPlayAnalyticsSync({
    activeFlushIntervalMs: 0, storage, windowImpl: eventTarget(),
    fetchImpl: async () => { requests += 1; return response(200, {}); },
  });
  assert.equal(reloaded.record(game), true, "disabled state never acknowledges unsent snapshots");
  assert.equal(await reloaded.flush(), true, "reload rechecks configuration");
  assert.equal(requests, 2);
  reloaded.destroy();
}

for (const status of [429, 503]) {
  const clock = fakeClock();
  const snapshots = [];
  let beacons = 0;
  const target = eventTarget();
  const sync = createPlayAnalyticsSync({
    timers: clock.timers, now: clock.now, activeFlushIntervalMs: 1000,
    storage: memoryStorage(), windowImpl: target,
    navigatorImpl: { sendBeacon() { beacons += 1; return true; } },
    fetchImpl: async (_url, options) => {
      snapshots.push(JSON.parse(options.body));
      if (snapshots.length > 1) return response(200, {});
      return { ...response(status, { code: status === 429 ? "rate_limited" : "database_unavailable" }), headers: new Headers({ "Retry-After": "60" }) };
    },
  });
  const game = playedGame();
  sync.record(game);
  assert.equal(await sync.flush(), false);
  sync.record({ ...game, analyticsSequence: 10 }, { flush: true });
  target.dispatch("pagehide");
  assert.equal(beacons, 0);
  const delay = status === 429 ? 60000 : 1000;
  await clock.advance(delay - 1);
  assert.equal(snapshots.length, 1, "record, interval, flush and beacon cannot bypass backoff");
  await clock.advance(1);
  assert.equal(snapshots.length, 2);
  assert.equal(snapshots[1].snapshotSequence, 10, "throttling preserves newest pending snapshot");
  assert.equal(sync.state, "synced");
  sync.destroy();
  assert.equal(clock.size, 0);
}
console.log("Analytics disabled, reload, throttle and transient lifecycle checks passed.");

{
  const storage = memoryStorage();
  const clock = fakeClock();
  let resolveResponse;
  const responsePromise = new Promise((resolve) => { resolveResponse = resolve; });
  const sync = createPlayAnalyticsSync({
    timers: clock.timers, now: clock.now, storage, windowImpl: eventTarget(),
    fetchImpl: () => responsePromise,
  });
  const game = playedGame();
  sync.record(game);
  const flushing = sync.flush();
  resolveResponse(response(200, {}));
  sync.destroy();
  assert.equal(await flushing, true, "an observed success is acknowledged even during teardown");
  assert.equal(clock.size, 0);
  const reloaded = createPlayAnalyticsSync({ activeFlushIntervalMs: 0, storage, windowImpl: eventTarget() });
  assert.equal(reloaded.record(game), false, "reload does not resend the acknowledged snapshot");
  reloaded.destroy();
}
console.log("Analytics teardown acknowledgment regression passed.");

{
  const clock = fakeClock();
  let requests = 0;
  const sync = createPlayAnalyticsSync({
    activeFlushIntervalMs: 0, timers: clock.timers, now: clock.now,
    storage: memoryStorage(), windowImpl: eventTarget(),
    fetchImpl: (_url, { signal }) => {
      requests += 1;
      return new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
    },
  });
  sync.record(playedGame());
  const flushing = sync.flush();
  await clock.advance(30000);
  assert.equal(await flushing, false);
  assert.equal(requests, 1);
  assert.equal(sync.state, "offline");
  sync.destroy();
  assert.equal(clock.size, 0, "timeout and retry resources are released");
}
console.log("Analytics 30-second HTTP timeout regression passed.");
