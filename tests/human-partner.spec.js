import { test, expect } from "@playwright/test";
import { BOARD_ORDER, createGeneratedBoardState } from "../src/board-share.js";
import {
  createPlayGame,
  giveClue,
  guessCard,
  markPlayGameAsDeveloper,
} from "../src/play/game-state.js";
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
    expect(url.pathname, "Hosted turns and hints must never request a paid explanation")
      .not.toBe("/api/explain-recommendations");
    if (url.pathname === "/api/play-auth") {
      const action = url.searchParams.get("action");
      if (action === "login") {
        expect(req.headers().referer).toBeUndefined();
        host.signedIn = true;
        // A navigation starts a fresh intercepted request. Playwright skips
        // route handlers on HTTP redirects, including the test host metadata.
        return route.fulfill({
          contentType: "text/html",
          body: '<script>location.replace("/?mode=play&login=success")</script>',
        });
      }
      if (action === "logout") {
        expect(req.method()).toBe("POST");
        expect(req.headers().origin).toBe(url.origin);
        host.signedIn = false;
        return route.fulfill({ status: 204 });
      }
      if (host.offline) return route.abort();
      expect(action).toBe("session");
      return route.fulfill({ json: { signedIn: Boolean(host.signedIn) } });
    }
    if (req.resourceType() === "document") {
      const response = await route.fetch();
      const meta =
        '<meta name="treats-inference" content="' +
        host.id +
        '"><meta name="treats-partner" content="' +
        host.version +
        '">' + (host.account ? '<meta name="treats-google" content="' + url.origin + '">' : "");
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
    if (host.account) {
      expect(req.headers().origin).toBe(url.origin);
      if (!host.signedIn) return route.fulfill({ status: 401 });
    }
    expect(req.headers().referer).toBeUndefined();
    expect(req.headers()["x-treats-model"]).toBe(partner ? partnerModel(host.id) : host.id);
    if (partner) expect(validPartnerRequest(body)).toBe(true);
    host.calls.push(body);
    if (host.limited && (!host.limitAction || host.limitAction === body.action)) return route.fulfill({
      status: 429, json: { code: "play_rate_limited", period: host.limited },
    });
    if (host.fail) return route.fulfill({ status: 503, json: {} });
    if (host.delay && body.action === "interpret") {
      await new Promise((resolve) => setTimeout(resolve, host.delay));
    }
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
    if (body.action === "analyze" && host.analysis) return route.fulfill({ json: await host.analysis(body) });
    if (body.action === "analyze")
      return route.fulfill({ json: { blue: { suggestions: [] }, red: { suggestions: [] } } });
    expect(Object.keys(body).sort()).toEqual(["action", "clues", "words"]);
    if (body.action === "bot-guess" && host.botRow)
      return route.fulfill({ json: body.clues.map(() => host.botRow) });
    return route.fulfill({ json: body.clues.map(() => body.words.map(() => 0.01)) });
  });
  return host;
}

test("Google sign-in unlocks both human seats and sign-out restores local play", async ({ page }) => {
  const host = await setupHost(page);
  host.account = true;
  host.id = CLOUD_MODELS.cloudflare;
  await page.goto("/");
  await expect(page.locator("#play-login")).toBeVisible();
  await expect(page.locator("#play-partner")).toBeHidden();
  await page.locator(".play-settings summary").click();
  await expect(page.locator(bank)).toBeHidden();
  await expect(page.locator(bank)).toHaveValue("local");
  await expect(page.locator("#play-logout")).toBeHidden();
  for (const [width, height] of [[320, 700], [360, 800], [390, 844], [768, 1024], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    const box = await page.locator("#play-login").boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    if (width <= 390) expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.locator(seat("blue:operative")).click();
  await page.locator("#play-login").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#play-partner-role")).toContainText("Four");
  await expect(page.locator("#play-logout")).toBeVisible();
  await expect(page.locator(bank)).toHaveValue("partner");
  await expect(page.locator("#play-partner-privacy")).toContainText("Cloudflare");
  await expect(page).not.toHaveURL(/login=/);
  await page.locator(seat("red:spymaster")).click();
  await expect(page.locator("#play-partner-role")).toContainText("Combined + SWOW");
  await page.locator('[data-language-value="it"]').click();
  await expect(page.locator("#play-partner")).toBeHidden();
  await expect(page.locator("#play-logout")).toHaveText("Esci");
  await page.locator('[data-language-value="en"]').click();
  await page.locator("#play-logout").click();
  await expect(page.locator("#play-login")).toBeFocused();
  await expect(page.locator("#play-partner")).toBeHidden();
  await expect(page.locator(bank)).toHaveValue("local");
  await expect(page.locator(start)).toHaveAccessibleName("Start new game");
  expect(host.calls).toEqual([]);
  expect(host.errors).toEqual([]);
});

test("a guest can sign in from a shared board without waiving consent, then reauthenticate", async ({ page }) => {
  const host = await setupHost(page);
  host.id = CLOUD_MODELS.cloudflare;
  host.account = true;
  const code = encodePlayGame(gameFor("operative", host.id));
  await page.goto("/?mode=play&g=" + code);
  await expect(page.locator("#play-server-access #play-login")).toBeVisible();
  await expect(page.locator(allow)).toBeHidden();
  await page.locator("#play-login").click();
  await expect(page.locator(allow)).toBeVisible();
  expect(new URL(page.url()).searchParams.get("g")).toBe(code);
  expect(host.calls).toEqual([]);
  host.signedIn = false;
  await page.locator(allow).click();
  await expect(page.locator("#play-server-access #play-login")).toBeVisible();
  await expect(page.locator(allow)).toBeHidden();
  await page.locator("#play-login").click();
  await page.locator(allow).click();
  await expect(page.locator("#pass-play-turn")).toBeVisible();
  expect(host.calls[0].action).toBe("four");
  const first = (await session(page)).currentTurn.intendedLayoutIds[0];
  const card = page.locator('.play-card[data-layout-id="' + first + '"]');
  await card.click();
  await expect(card).toHaveClass(/is-done/);
  host.signedIn = false;
  await page.evaluate(() => window.dispatchEvent(new Event("treats-session-ended")));
  await page.locator("#play-login").click();
  await expect(page.locator(allow)).toBeVisible();
  await expect(card).toHaveClass(/is-done/, { timeout: 2000 });
  expect((await session(page)).currentTurn.guesses).toHaveLength(1);
  expect(host.errors).toEqual([]);
});

test("Google sign-in preserves the chosen deck and custom local settings", async ({ page }) => {
  const host = await setupHost(page);
  host.id = CLOUD_MODELS.cloudflare;
  host.account = true;
  await page.goto("/");
  await page.locator(".play-settings summary").click();
  await page.locator('[data-play-word-set="extended"]').click();
  await page.locator("#play-bot-candidates").selectOption("3000");
  await page.locator("#play-login").click();
  await expect(page.locator("#play-logout")).toBeVisible();
  await expect(page.locator('[data-play-word-set="extended"]')).toHaveAttribute("aria-pressed", "true",
    { timeout: 2000 });
  await expect(page.locator(bank)).toHaveValue("local");
  await expect(page.locator("#play-bot-candidates")).toHaveValue("3000");
});

test("session checks fail locally and a cancelled login can be retried", async ({ page }) => {
  const host = await setupHost(page);
  host.account = true;
  host.id = CLOUD_MODELS.cloudflare;
  host.offline = true;
  await page.goto("/");
  await expect(page.locator("#play-account-status")).toContainText("Local play");
  await expect(page.locator(bank)).toHaveValue("local");
  host.offline = false;
  await page.goto("/?mode=play&login=failed");
  await expect(page.locator("#play-account-status")).toContainText("didn’t finish");
  await expect(page.locator("#play-login")).toBeVisible();
  await expect(page.locator(bank)).toHaveValue("local");
  expect(host.calls).toEqual([]);
});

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
  await page.reload();
  await expect(page.locator(bank)).toHaveValue("local");
  await page.locator(".play-settings summary").click();
  await page.locator("#play-bot-candidates").selectOption("3000");
  await page.locator(bank).selectOption("partner");
  await expect(page.locator("#play-bot-candidates")).toHaveValue("30000");
  await page.locator(bank).selectOption("server");
  await page.locator(bank).selectOption("local");
  await expect(page.locator("#play-bot-candidates")).toHaveValue("3000");
  await page.locator('[data-play-word-set="extended"]').click();
  await page.locator('[data-play-word-set="official"]').click();
  await expect(page.locator(bank)).toHaveValue("local");
  await page.locator(bank).selectOption("partner");
  await page.reload();
  await expect(page.locator(bank)).toHaveValue("partner");
  expect(host.calls).toEqual([]);
  expect(host.errors).toEqual([]);
});

test("hosted hints wait for a click and share one request across repeated opens", async ({ page }) => {
  const host = await setupHost(page);
  host.id = CLOUD_MODELS.cloudflare;
  host.account = host.signedIn = true;
  const pending = Promise.withResolvers();
  host.analysis = async ({ cards }) => {
    await pending.promise;
    const targets = cards.filter(c => c.team === "friendly").slice(0, 1);
    return { blue: { suggestions: [
      { clue: "orbitality", number: 1, targets, worth: 76, success: 0.9, risk: "safe" },
    ] } };
  };
  await page.goto("/");
  await expect(page.locator("#play-logout")).toBeVisible();
  await page.locator(seat("blue:spymaster")).click();
  await page.locator(start).click();
  const toggle = page.locator("#toggle-play-suggestions");
  const clue = page.locator("#play-clue-input");
  await clue.fill("ocean");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(host.calls).toEqual([]);
  await toggle.press("Enter");
  await expect.poll(() => host.calls.length).toBe(1);
  await expect(page.locator("#play-suggestion-list")).toContainText("Loading");
  await toggle.click();
  await toggle.click();
  pending.resolve();
  await expect(page.locator(".play-suggestion")).toBeVisible();
  await toggle.click();
  await toggle.click();
  await expect(clue).toHaveValue("ocean");
  await page.locator(".play-suggestion").click();
  await expect(clue).toHaveValue(/orbitality/i);
  expect(host.calls.map(c => [c.action, c.side])).toEqual([["analyze", "blue"]]);

  // Leave the panel open. Only the opponent should search until the next tap.
  host.attempts = 0;
  host.analysis = ({ cards, side }) => {
    const targets = cards.filter(c => !c.done && c.team === "enemy").slice(0, 1);
    const suggestions = side === "red" ? [{
      clue: "lunarity", number: 1, targets, worth: 80, success: 0.9, risk: "safe",
      expectedNet: 1, margin: 0.1,
    }] : [];
    return { [side]: { suggestions } };
  };
  await page.locator("#play-clue-form button[type=submit]").click();
  await expect.poll(async () => (await session(page)).turnNumber).toBe(3);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(host.calls.map(c => c.action)).toEqual(["analyze", "interpret", "analyze", "bot-guess"]);
  expect(host.calls[2].side).toBe("red");
  await toggle.click();
  await expect(page.locator("#play-suggestions")).toContainText("could not find a legal clue");
  expect(host.calls).toHaveLength(5);
  expect(host.calls[4].side).toBe("blue");
  expect(host.calls[4].blue.map(word => word.toLowerCase())).toEqual(["orbitality"]);
  expect(host.calls[4].red).toEqual([]);
  expect(host.errors).toEqual([]);
});

test("undoing a clue discards pending hints and waits for another explicit request", async ({ page }) => {
  const host = await setupHost(page);
  const pending = Promise.withResolvers();
  host.analysis = () => pending.promise;
  await page.addInitScript(() => { window.__codenamesPlayModeOptions = { botActionDelay: 5000 }; });
  await page.goto("/");
  await page.locator(seat("blue:spymaster")).click();
  await page.locator(start).click();
  const toggle = page.locator("#toggle-play-suggestions");
  await toggle.click();
  await expect.poll(() => host.calls.length).toBe(1);
  await page.locator("#play-clue-input").fill("orbitality");
  await page.locator("#play-clue-form button[type=submit]").click();
  await page.locator("#undo-play-action").click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  const response = page.waitForResponse("**/api/play-inference");
  pending.resolve({ blue: { suggestions: [] } });
  await response;
  await expect(page.locator("#play-suggestions")).toBeHidden();
  expect(host.calls).toHaveLength(1);
  await toggle.click();
  await expect.poll(() => host.calls.length).toBe(2);
  await expect(page.locator("#play-suggestions")).toContainText("could not find a legal clue");
  expect(host.errors).toEqual([]);
});

test("a typed clue goes straight to the guesser and only the opponent gets automatic clue scoring", async ({ page }) => {
  const host = await setupHost(page);
  host.attempts = 0;
  await page.goto("/");
  await page.locator(seat("blue:spymaster")).click();
  await page.locator(start).click();
  await page.locator("#play-clue-input").fill("orbitality");
  await page.locator("#play-clue-form button[type=submit]").click();
  await expect.poll(async () => (await session(page)).turnNumber).toBe(2);
  await expect.poll(() => host.calls.at(-1)?.action).toBe("analyze");
  expect(host.calls.map(c => c.action)).toEqual(["interpret", "analyze"]);
  expect(host.calls[1].side).toBe("red");
  expect(host.errors).toEqual([]);
});

test("local manual clues load only the manifest and the bot can guess without hints", async ({ page }) => {
  const game = gameFor("spymaster", "bge-small", false);
  const target = game.cards.find(c => c.team === "friendly");
  const files = [];
  // Keep the real local turn, centering and ranking paths. Only the embedding
  // extractor is synthetic, so no remote model or vocabulary is required.
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    expect(url.pathname, "Local guessing must never request a paid explanation")
      .not.toBe("/api/explain-recommendations");
    if (url.hostname !== "127.0.0.1") return route.abort();
    if (url.pathname.endsWith("/@huggingface_transformers.js")) {
      return route.fulfill({ contentType: "application/javascript", body: `
        export const pipeline = async () => async terms => ({
          tolist: () => terms.map(term =>
            terms.length === 1 || term.toLowerCase() === ${JSON.stringify(target.word.toLowerCase())}
              ? [1, 0] : [0, 1]),
        });
      ` });
    }
    if (!url.pathname.startsWith("/data/model-lab/")) return route.continue();
    files.push(url.pathname);
    return route.fulfill({ json: { language: "en", centering: { mean: [0, 0] } } });
  });
  await page.goto("/?mode=play&g=" + encodePlayGame(game));
  await page.locator("#play-clue-input").fill("orbitality");
  expect(files).toEqual([]);
  await page.locator("#play-clue-form button[type=submit]").click();
  await expect.poll(async () => (await session(page)).history
    .find(e => e.type === "card-guessed")?.layoutId, { timeout: 5000 }).toBe(target.layoutId);
  expect(files).toEqual(["/data/model-lab/bge-small/manifest.json"]);
});

test("an account limit pauses server play and a manual retry resumes the same board", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const host = await setupHost(page);
  host.id = CLOUD_MODELS.cloudflare;
  host.account = host.signedIn = true;
  host.limited = "day";
  await page.goto("/");
  await expect(page.locator("#play-logout")).toBeVisible();
  await page.locator(seat("blue:operative")).click();
  await page.locator(start).click();
  const message = page.locator("#play-server-message");
  await expect(message).toContainText("This Google account");
  await expect(message).toContainText("00:00 UTC");
  await expect(page.locator("#play-server-access #play-login")).toBeHidden();
  await expect(page.locator(allow)).toHaveText("Retry server");
  const before = await session(page);
  expect(host.calls).toHaveLength(1);
  for (const [period, copy] of [["minute", "Retry in a minute"], ["hour", "next UTC hour"], ["busy", "a few seconds"]]) {
    host.limited = period;
    await page.locator(allow).click();
    await expect(message).toContainText(copy);
    await expect(message).not.toContainText("00:00");
  }
  host.limited = false;
  await page.locator(allow).click();
  await expect(page.locator("#pass-play-turn")).toBeVisible();
  await expect(message).toBeHidden();
  expect(host.calls).toEqual(Array(5).fill(host.calls[0]));
  expect((await session(page)).seed).toBe(before.seed);
  expect(host.errors).toEqual([]);
});

test("a limited fallback retains the human clue without making a guess", async ({ page }) => {
  const host = await setupHost(page);
  host.id = CLOUD_MODELS.cloudflare;
  host.account = host.signedIn = true;
  host.limitAction = "guess";
  host.limited = "hour";
  const game = giveClue(gameFor("spymaster", host.id), {
    actor: "human", clue: "zorbglimmer", number: 1,
  });
  await page.goto("/?mode=play&g=" + encodePlayGame(game));
  await page.locator(allow).click();
  await expect(page.locator("#play-server-message")).toContainText("hourly bot limit");
  expect(host.calls.map(c => c.action)).toEqual(["interpret", "guess"]);
  const paused = await session(page);
  expect(paused.currentTurn.clue).toBe(game.currentTurn.clue);
  expect(paused.currentTurn.guesses).toEqual([]);
  host.limited = false;
  await page.locator(allow).click();
  await expect.poll(() => host.calls.length).toBeGreaterThanOrEqual(4);
  expect(host.calls.slice(2, 4)).toEqual(host.calls.slice(0, 2));
  await expect(page.locator("#play-server-access")).toBeHidden();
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

test("a conflicting plan on resume pauses and retries without losing the previous pick", async ({
  page,
}) => {
  const host = await setupHost(page);
  const game = markPlayGameAsDeveloper(gameFor("spymaster"));
  const targets = game.cards.filter((card) => card.team === "friendly").slice(0, 2);
  const ranking = targets.map((card) => game.cards.indexOf(card));
  const resumed = guessCard(giveClue(game, { actor: "human", clue: "ocean", number: 2 }), {
    actor: "bot",
    layoutId: targets[0].layoutId,
  });
  host.ranking = [...ranking].reverse();
  await page.goto("/?mode=play&g=" + encodePlayGame(resumed));
  await page.locator(allow).click();
  await expect(page.locator(allow)).toHaveText("Retry server", { timeout: 4000 });
  expect((await session(page)).currentTurn.guesses).toHaveLength(1);
  host.ranking = ranking;
  await page.locator(allow).click();
  await expect.poll(async () => (await session(page)).turnNumber).toBe(2);
  expect(host.calls.map((c) => c.action)).toEqual(["interpret", "interpret", "analyze"]);
  const picked = (await session(page)).history.filter((event) => event.type === "card-guessed");
  expect(picked.map((event) => event.layoutId)).toEqual(targets.map((target) => target.layoutId));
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

test("slow human clue analysis completes exactly one action while Developer mode is open", async ({
  page,
}) => {
  const host = await setupHost(page);
  host.delay = 1400;
  host.attempts = 0;
  await page.goto("/");
  await page.locator(seat("blue:spymaster")).click();
  await page.locator(".play-settings summary").click();
  await page.locator("#play-developer-mode").check();
  await page.locator(start).click();
  await page.locator("#play-live-diagnostics").check();
  await page.locator("#play-clue-input").fill("orbitality");
  await page.locator("#play-clue-form button[type=submit]").click();
  await expect.poll(async () => (await session(page)).turnNumber, { timeout: 5000 }).toBe(2);
  const current = await session(page);
  expect(current.history.filter((e) => e.type === "turn-passed")).toHaveLength(1);
  expect(current.history.some((e) => e.type === "card-guessed")).toBe(false);
  expect(host.calls.filter((c) => c.action === "interpret")).toHaveLength(1);
  expect(host.errors).toEqual([]);
});

test("a shared game on an incompatible host leaves the local setup and guide usable", async ({
  page,
}) => {
  const host = await setupHost(page);
  host.version = "unsupported";
  const game = gameFor("operative");
  await page.goto("/?mode=play&g=" + encodePlayGame(game));
  await expect(page.locator("#play-server-message")).toContainText("original inference server");
  await expect(page.locator(start)).toBeAttached();
  await expect(page.locator(bank)).toHaveValue("local");
  expect((await session(page)).botSettings.modelId).toBe(game.botSettings.modelId);
  await page.locator("#leave-play-game").click();
  await expect(page.locator(start)).toBeVisible();
  await page.locator("#open-strategy-guide").click();
  const setup = page.locator("#guide-setup-panel");
  await expect(setup).toContainText("On this device");
  await expect(setup).not.toContainText("Four");
  expect(host.calls).toEqual([]);
  expect(host.errors).toEqual([]);
});

test("saved Google fallback scores keep their label on the private host without a new request", async ({
  page,
}) => {
  const host = await setupHost(page);
  const game = markPlayGameAsDeveloper(gameFor("spymaster", CLOUD_MODELS.google));
  const opened = giveClue(game, {
    actor: "human",
    clue: "zorbglimmer",
    number: 1,
    developerDiagnostics: {
      diagnosticsVersion: 1,
      partnerSource: "fallback",
      operativeScores: game.cards.map(({ layoutId }) => ({ layoutId, similarity: 0.3 })),
    },
  });
  const done = guessCard(opened, {
    actor: "bot",
    layoutId: game.cards.find((c) => c.team === "assassin").layoutId,
  });
  await page.goto("/");
  await page.evaluate(
    (g) => localStorage.setItem("codenames-play-session-v1", JSON.stringify(g)),
    done,
  );
  await page.reload();
  await page.locator("#resume-play-session").click();
  await page.locator("#play-history-list .play-history-turn-review").first().click();
  await expect(page.locator("#play-board-grid [data-operative-score]")).toHaveCount(25);
  await expect(page.locator("#play-post-game-analysis-status")).toContainText("Gemini Embedding 2");
  await expect(page.locator(allow)).toBeHidden();
  expect(host.calls).toEqual([]);
  expect(host.errors).toEqual([]);
});

test("a bot finishing a developer game archives every opponent suggestion immediately", async ({
  page,
}) => {
  const host = await setupHost(page);
  host.analysis = ({ cards }) => {
    const targets = cards
      .filter((c) => c.team === "friendly")
      .slice(0, 3)
      .map((c) => ({ ...c, sim: 0.42 }));
    const hazard = cards.find((c) => c.team === "assassin");
    // Simulate a bad opening guess to exercise the terminal bot action.
    host.botRow = cards.map((c) => (c === hazard ? 0.99 : 0));
    const suggestions = Array.from({ length: 24 }, (_, i) => ({
      clue: "orbitality" + String.fromCharCode(97 + i),
      number: 3,
      targets,
      risk: "safe",
      success: 0.9,
      expectedNet: 2,
      worth: 90,
      margin: 0.2,
      closestDanger: { word: hazard.word, team: hazard.team, sim: 0.1, weighted: 0.12 },
    }));
    return { blue: { suggestions }, red: { suggestions: [] } };
  };
  await page.goto("/");
  await page.locator(seat("red:operative")).click();
  await page.locator(".play-settings summary").click();
  await page.locator("#play-developer-mode").check();
  await page.locator(start).click();
  await expect.poll(async () => (await session(page)).phase).toBe("complete");
  const [record] = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("codenames-play-completed-v1") ?? "[]"),
  );
  expect(record).toBeDefined();
  const archive = decodePlayGame(record.code, { maxLength: 262144 });
  const diagnostics = archive.history.find((e) => e.type === "clue-given").developerDiagnostics;
  expect(diagnostics.spymasterDecision.ranked).toHaveLength(24);
  expect(diagnostics.operativeScores).toHaveLength(25);
  expect(diagnostics.spymasterDecision.selected.closestDanger).toMatchObject({ team: "assassin" });
  const code = encodePlayGame(archive);
  expect(code.length).toBeLessThan(12000);
  expect(decodePlayGame(code).history.some((e) => e.developerDiagnostics)).toBe(false);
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
