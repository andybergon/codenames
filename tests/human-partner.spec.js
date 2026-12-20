import { test, expect } from "@playwright/test";
import { BOARD_ORDER, createGeneratedBoardState } from "../src/board-share.js";
import { createPlayGame, giveClue, guessCard } from "../src/play/game-state.js";
import { encodePlayGame, decodePlayGame } from "../src/play/game-share.js";
import {
  SERVER_MODEL_ID,
  CLOUD_MODELS,
  partnerModel,
  PARTNER_VERSION,
} from "../src/play/inference-models.js";
import { validPartnerRequest } from "../server/partner-engine.js";

const session = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("codenames-play-session-v1")));
const seat = (role) => '[data-play-seat="' + role + '"]';
const bank = "#play-inference";
const start = "#start-play-game";
const allow = "#play-server-allow";

function gameFor(role, provider = SERVER_MODEL_ID, partner = true) {
  const seed = "Q09ERQAAAAA";
  const { cards, wordSet } = createGeneratedBoardState(seed, BOARD_ORDER.RANDOM, "official", "en");
  return createPlayGame({
    seed,
    cards,
    wordSet,
    humanSeat: { side: "blue", role },
    botSettings: { modelId: partner ? partnerModel(provider) : provider, bonusGuesses: "allow" },
  });
}

async function setupHost(page) {
  const host = { id: SERVER_MODEL_ID, version: PARTNER_VERSION, calls: [], errors: [], fail: false };
  page.on("pageerror", (error) => host.errors.push(error.message));
  await page.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (req.resourceType() === "document") {
      const response = await route.fetch();
      const meta =
        '<meta name="treats-inference" content="' +
        host.id +
        '"><meta name="treats-partner" content="' +
        host.version +
        '">';
      return route.fulfill({
        response,
        body: (await response.text()).replace("<head>", "<head>" + meta),
      });
    }
    if (url.pathname === "/api/play-analytics") return route.abort();
    if (url.hostname !== "127.0.0.1" || url.pathname.startsWith("/data/model-lab/")) {
      host.errors.push(url.pathname);
      return route.abort();
    }
    if (!["/api/play-partner", "/api/play-inference"].includes(url.pathname)) return route.continue();
    const body = req.postDataJSON();
    const partner = url.pathname === "/api/play-partner";
    expect(req.headers().referer).toBeUndefined();
    expect(req.headers()["x-treats-model"]).toBe(partner ? partnerModel(host.id) : host.id);
    if (partner) expect(validPartnerRequest(body)).toBe(true);
    host.calls.push(body);
    if (host.fail) return route.fulfill({ status: 503, json: {} });
    if (body.action === "four") {
      const targets = body.cards.filter((c) => c.team === "friendly" && !c.done).slice(0, 2);
      const selected = {
        clue: "orbitality",
        number: 2,
        targets,
        utility: 0.9,
        success: 0.8,
        margin: 0.1,
        vet: 0,
        expectedNet: 1,
      };
      return route.fulfill({
        json: { selected, ranked: [{ suggestion: selected, playScore: 90 }], selection: "best-score" },
      });
    }
    if (body.action === "interpret")
      return route.fulfill({
        json: body.turns.map((t) => {
          if (t.clue.toLowerCase() === "zorbglimmer") return null;
          const ranking = host.ranking ?? t.remaining.slice(0, t.number);
          return {
            ranking,
            attempts: host.attempts ?? t.number,
            confidence: ranking.map((_, i) => (i ? 0.8 : 0.9)),
            thresholds: { first: 0.2, later: 0.7 },
            scores: body.words.map((_, i) => (ranking.includes(i) ? 0.01 : 0)),
          };
        }),
      });
    if (body.action === "analyze")
      return route.fulfill({ json: { blue: { suggestions: [] }, red: { suggestions: [] } } });
    expect(Object.keys(body).sort()).toEqual(["action", "clues", "words"]);
    return route.fulfill({ json: body.clues.map(() => body.words.map(() => 0.01)) });
  });
  return host;
}

test("new Core games select the human teammate by seat, preserve Local and keep the guide offline", async ({
  page,
}) => {
  const host = await setupHost(page);
  await page.goto("/");
  for (const [width, height] of [
    [320, 700],
    [360, 800],
    [390, 844],
    [768, 1024],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.locator(seat("blue:operative")).click();
    await expect(page.locator("#play-partner-role")).toContainText("Four");
    await page.locator(seat("red:spymaster")).click();
    await expect(page.locator("#play-partner-role")).toContainText("Combined + SWOW");
    await expect(page.locator(start)).toHaveAccessibleName("Start on server");
    await expect(page.locator(start)).toHaveAccessibleDescription(/private server/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const box = await page.locator(start).boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    if (width >= 360 && width <= 390) expect(box.y + box.height).toBeLessThanOrEqual(height);
  }
  await page.locator("#open-strategy-guide").click();
  await expect(page.locator("#guide-setup-panel")).toContainText("Combined + SWOW");
  await expect(page.locator("#guide-setup-panel")).toContainText("EmbeddingGemma 2");
  await page.goBack();
  await page.locator(".play-settings summary").click();
  await expect(page.locator(bank)).toHaveValue("partner");
  await page.locator('[data-play-word-set="extended"]').click();
  await expect(page.locator(bank)).toHaveValue("local");
  await expect(page.locator(bank + ' [value="partner"]')).toHaveJSProperty("disabled", true);
  await page.locator('[data-play-word-set="official"]').click();
  await expect(page.locator(bank)).toHaveValue("partner");
  await page.locator('[data-language-value="it"]').click();
  await expect(page.locator("#play-partner")).toBeHidden();
  await page.locator('[data-language-value="en"]').click();
  await expect(page.locator(bank)).toHaveValue("partner");
  await page.locator("#play-use-local").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(start)).toBeFocused();
  await expect(page.locator(bank)).toHaveValue("local");
  await page.locator("#play-bot-candidates").selectOption("3000");
  await page.locator(bank).selectOption("partner");
  await expect(page.locator("#play-bot-candidates")).toHaveValue("30000");
  await page.locator(bank).selectOption("server");
  await page.locator(bank).selectOption("local");
  await expect(page.locator("#play-bot-candidates")).toHaveValue("3000");
  await page.locator('[data-play-word-set="extended"]').click();
  await page.locator('[data-play-word-set="official"]').click();
  await expect(page.locator(bank)).toHaveValue("local");
  expect(host.calls).toEqual([]);
  expect(host.errors).toEqual([]);
});

test("Four retries without a BGE substitution, keeps the key hidden and survives developer archives", async ({
  page,
}) => {
  const host = await setupHost(page);
  host.fail = true;
  await page.goto("/");
  await page.locator(seat("blue:operative")).click();
  await page.locator(".play-settings summary").click();
  await page.locator("#play-developer-mode").check();
  await page.locator(start).click();
  await expect(page.locator(allow)).toHaveText("Retry server");
  host.fail = false;
  await page.locator(allow).click();
  await expect(page.locator("#pass-play-turn")).toBeVisible();
  expect(host.calls.slice(0, 2).map((c) => c.action)).toEqual(["four", "four"]);
  expect(host.calls[1]).toEqual(host.calls[0]);
  const game = await session(page);
  expect(game.currentTurn.clue.toLowerCase()).toBe("orbitality");
  expect(game.currentTurn.intendedLayoutIds).toHaveLength(2);
  expect(game.currentTurn.developerDiagnostics.spymasterDecision.selected.utility).toBe(0.9);
  const local = decodePlayGame(encodePlayGame(game, { includeDeveloperDiagnostics: true }));
  expect(local.currentTurn.developerDiagnostics.spymasterDecision.selected.vet).toBe(0);
  expect(decodePlayGame(encodePlayGame(game)).currentTurn.developerDiagnostics).toBeUndefined();
  await expect(page.locator(".play-card-marker.is-target")).toHaveCount(0);
  await expect(page.locator("#play-board-grid [data-operative-score]")).toHaveCount(0);
  expect(host.errors).toEqual([]);
});

test("a resumed human clue uses its original public mask, picks the second card and passes at the budget", async ({
  page,
}) => {
  const host = await setupHost(page);
  const game = gameFor("spymaster");
  const targets = game.cards.filter((c) => c.team === "friendly").slice(0, 2);
  host.ranking = targets.map((c) => game.cards.indexOf(c));
  const resumed = guessCard(
    giveClue(game, {
      actor: "human",
      clue: "ocean",
      number: 2,
      intendedLayoutIds: targets.map((c) => c.layoutId),
    }),
    { actor: "bot", layoutId: targets[0].layoutId },
  );
  await page.goto("/?mode=play&g=" + encodePlayGame(resumed));
  await expect(page.locator(allow)).toBeVisible();
  expect(host.calls).toEqual([]);
  await page.locator(allow).click();
  await expect.poll(async () => (await session(page)).turnNumber).toBe(2);
  const after = await session(page);
  expect(after.history.filter((e) => e.type === "card-guessed").map((e) => e.layoutId)).toEqual(
    targets.map((c) => c.layoutId),
  );
  expect(after.history.some((e) => e.type === "turn-passed")).toBe(true);
  expect(host.calls.filter((c) => c.action === "interpret")).toEqual([
    {
      action: "interpret",
      words: game.cards.map((c) => c.word),
      turns: [{ clue: resumed.currentTurn.clue, number: 2, remaining: game.cards.map((_, i) => i) }],
    },
  ]);
  expect(host.calls.map((c) => c.action)).toEqual(["interpret", "analyze"]);
  expect(host.errors).toEqual([]);
});

test("fallback requires a bank miss and consent stays tied to the provider and version", async ({
  page,
}) => {
  const host = await setupHost(page);
  host.id = CLOUD_MODELS.google;
  const game = giveClue(gameFor("spymaster", host.id), {
    actor: "human",
    clue: "zorbglimmer",
    number: 1,
  });
  const link = "/?mode=play&g=" + encodePlayGame(game);
  await page.goto(link);
  await expect(page.locator("#play-server-message")).toContainText("Google");
  expect(host.calls).toEqual([]);
  host.fail = true;
  await page.locator(allow).click();
  await expect(page.locator(allow)).toHaveText("Retry server");
  expect(host.calls.map((c) => c.action)).toEqual(["interpret"]);
  host.fail = false;
  await page.locator(allow).click();
  await expect.poll(() => host.calls.length).toBeGreaterThanOrEqual(3);
  expect(host.calls[2]).toEqual({
    action: "guess",
    clues: [game.currentTurn.clue],
    words: game.cards.map((c) => c.word),
  });
  host.id = CLOUD_MODELS.cloudflare;
  await page.goto(link);
  await expect(page.locator(allow)).toBeHidden();
  await expect(page.locator("#play-server-message")).toContainText("original inference server");
  host.id = CLOUD_MODELS.google;
  host.version = "unknown";
  await page.goto(link);
  await expect(page.locator(allow)).toBeHidden();
  await expect(page.locator("#play-server-message")).toContainText("original inference server");
  expect(host.calls.map((c) => c.action)).toEqual(["interpret", "interpret", "guess", "analyze"]);
  expect(host.errors).toEqual([]);
});

test("completed partner games label the weights in review and old games still use their original provider", async ({
  page,
}) => {
  const host = await setupHost(page);
  const play = (partner) => {
    const game = gameFor("spymaster", host.id, partner);
    return guessCard(giveClue(game, { actor: "human", clue: "ocean", number: 1 }), {
      actor: "bot",
      layoutId: game.cards.find((c) => c.team === "assassin").layoutId,
    });
  };
  for (const partner of [true, false]) {
    await page.goto("/?mode=play&g=" + encodePlayGame(play(partner)));
    await expect(page.locator(allow)).toBeVisible();
    host.calls.length = 0;
    await page.locator(allow).click();
    await page.locator("#play-history-list .play-history-turn-review").first().click();
    await expect(page.locator("#play-board-grid [data-operative-score]")).toHaveCount(25);
    expect(host.calls.map((c) => c.action)).toEqual([partner ? "interpret" : "guess"]);
    if (partner)
      await expect(page.locator("#play-post-game-analysis-status")).toContainText("Combined + SWOW");
  }
  expect(host.errors).toEqual([]);
});
