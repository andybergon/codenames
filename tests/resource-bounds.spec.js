import { test, expect } from "@playwright/test";
import { createSampleBoardState, encodeBoardParam } from "../src/board-share.js";
import { createPlayGame } from "../src/play/game-state.js";
import { encodePlayGame, completedGameIdentity } from "../src/play/game-share.js";

const sample = createSampleBoardState();
const cards = sample.cards.map((card, index) => ({ ...card, team: index < 23 ? "friendly" : index === 23 ? "enemy" : "assassin" }));
const code = encodeBoardParam({ ...sample, cards, source: { type: "explicit" } });

for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
  test(`oversized Train board is editable without loading a model at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const modelRequests = [];
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname !== "127.0.0.1" || /\/data\/model-lab\//.test(url.pathname)) {
        modelRequests.push(url.pathname);
        await route.abort();
      } else await route.continue();
    });
    await page.goto(`/?mode=train&b=${code}`);
    await expect(page.locator("#analysis-status")).toContainText("at most nine");
    expect(modelRequests).toEqual([]);
    const word = page.locator(".word-card input").first();
    await expect(word).toBeEditable();
    const neutral = page.locator('.role-button[data-team="neutral"]').first();
    await neutral.focus();
    await expect(neutral).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#analysis-status")).toContainText("at most nine");
    expect(modelRequests).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test("oversized active Play link is not persisted", async ({ page }) => {
  const game = createPlayGame({ cards: sample.cards, humanSeat: { side: "blue", role: "operative" }, seed: "bounded", wordSet: sample.wordSet });
  const payload = JSON.parse(Buffer.from(encodePlayGame(game), "base64url").toString());
  payload[4] = code;
  payload[3] = completedGameIdentity(game, code);
  const activeCode = Buffer.from(JSON.stringify(payload)).toString("base64url");
  await page.route("**/*", async (route) => {
    if (new URL(route.request().url()).hostname !== "127.0.0.1") await route.abort();
    else await route.continue();
  });
  await page.goto(`/?g=${activeCode}`);
  await expect(page).not.toHaveURL(/\?g=/);
  expect(await page.evaluate(() => localStorage.getItem("codenames-play-session-v1"))).toBeNull();
});

test("semantic capacity rejection retains the explicit Retry action", async ({ page }) => {
  let requests = 0;
  await page.route("**/api/explain-recommendations", async (route) => {
    requests += 1;
    const body = route.request().postDataJSON();
    await route.fulfill({
      status: requests === 1 ? 429 : 200,
      contentType: "application/json",
      headers: { "Retry-After": "60" },
      body: JSON.stringify(requests === 1 ? { code: "rate_limited" } : {
        explanations: body.recommendations.map(({ id, clue }) => ({ id, explanation: `${clue} connects the selected words.` })),
      }),
    });
  });
  await page.goto("/tests/fixtures/recommendations.html");
  const button = page.getByRole("button", { name: /^Explain why/ });
  await button.click();
  await expect(button).toHaveText("Retry");
  await expect(button).toBeEnabled();
  await expect(page.locator(".explanation-targets")).toContainText("Try again");
  expect(requests).toBe(1);
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".explanation-targets")).toContainText("connects the selected words");
  expect(requests).toBe(2);
});
