import { expect, test } from "@playwright/test";
import { encodePlayGame } from "../src/play/game-share.js";

test("private server is opt-in and shared games require fresh consent", async ({ page }) => {
  const calls = [];
  const modelRequests = [];
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname !== "127.0.0.1" || url.pathname.startsWith("/data/model-lab/")) {
      modelRequests.push(url.pathname);
      return route.abort();
    }
    if (request.resourceType() === "document") {
      const response = await route.fetch();
      const body = (await response.text()).replace(
        "<head>", '<head><meta name="treats-inference" content="bge-gemma-v1">',
      );
      return route.fulfill({ response, body });
    }
    if (url.pathname !== "/api/play-inference") return route.continue();
    calls.push(request.postDataJSON());
    if (calls.length === 1) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: { blue: { suggestions: [] }, red: { suggestions: [] } } });
  });
  await page.goto("/");
  await page.locator('[data-play-seat="blue:spymaster"]').click();
  await page.locator(".play-settings summary").click();
  await expect(page.locator('[data-play-word-set="official"] span').first()).toBeVisible();
  const mode = page.locator("#play-inference");
  await expect(mode).toHaveValue("local");
  await page.locator("#play-bot-candidates").selectOption("3000");
  await mode.selectOption("server");
  await expect(page.locator("#play-bot-candidates")).toHaveValue("30000");
  await expect(page.locator("#play-bot-candidates")).toBeDisabled();
  await mode.selectOption("local");
  await expect(page.locator("#play-bot-candidates")).toHaveValue("3000");
  await mode.selectOption("server");
  expect(calls).toHaveLength(0);
  await page.locator("#start-play-game").click();
  await page.getByRole("button", { name: "Retry server" }).click();
  await expect.poll(() => calls.length).toBe(2);
  const session = await page.evaluate(() => JSON.parse(localStorage.getItem("codenames-play-session-v1")));
  const code = encodePlayGame(session);
  await page.goto("/?mode=play&g=" + code);
  await expect(page.locator("#play-server-allow")).toBeVisible();
  expect(calls).toHaveLength(2);
  await page.locator("#play-server-allow").click();
  await expect.poll(() => calls.length).toBe(3);
  expect(calls[2]).toEqual(calls[0]);
  expect(modelRequests).toEqual([]);
});
