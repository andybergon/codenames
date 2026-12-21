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
  const hints = page.locator("#toggle-play-suggestions");
  await expect(hints).toHaveAttribute("aria-expanded", "false");
  expect(calls).toHaveLength(0);
  await hints.click();
  await page.getByRole("button", { name: "Retry server" }).click();
  await expect.poll(() => calls.length).toBe(2);
  const session = await page.evaluate(() => JSON.parse(localStorage.getItem("codenames-play-session-v1")));
  const code = encodePlayGame(session);
  await page.goto("/?mode=play&g=" + code);
  await expect(page.locator("#play-server-allow")).toBeVisible();
  expect(calls).toHaveLength(2);
  await page.locator("#play-server-allow").click();
  await expect(hints).toHaveAttribute("aria-expanded", "false");
  expect(calls).toHaveLength(2);
  await hints.click();
  await expect.poll(() => calls.length).toBe(3);
  expect(calls[2]).toEqual(calls[0]);
  expect(modelRequests).toEqual([]);
});

test("cloud consent names the provider and cannot transfer between hosts", async ({ page }) => {
  let host = "bge-gemini-google-v1";
  const calls = [];
  await page.route("**/*", async route => {
    const request = route.request();
    if (request.resourceType() === "document") {
      const response = await route.fetch();
      const body = (await response.text()).replace("<head>",
        `<head><meta name="treats-inference" content="${host}">`);
      return route.fulfill({ response, body });
    }
    if (!request.url().endsWith("/api/play-inference")) return route.continue();
    calls.push(request.headers()["x-treats-model"]);
    return route.fulfill({ json: { blue: { suggestions: [] }, red: { suggestions: [] } } });
  });
  for (const width of [360, 768, 1366]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await page.locator('[data-play-seat="blue:spymaster"]').click();
    await page.locator(".play-settings summary").click();
    const mode = page.locator("#play-inference");
    await expect(mode).toHaveValue("local");
    await mode.selectOption("server");
    await expect(page.locator("#play-inference-note")).toContainText("Google");
    await expect(mode.locator("option:checked")).toContainText("Gemini");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 360) await page.locator("#play-inference").locator("xpath=ancestor::fieldset[1]").screenshot({ path: ".cache/cloud-eval/mobile.png" });
  }
  expect(calls).toEqual([]);
  await page.locator("#start-play-game").click();
  await expect(page.locator("#play-clue-form")).toBeVisible();
  expect(calls).toEqual([]);
  await page.locator("#toggle-play-suggestions").click();
  await expect.poll(() => calls).toEqual([host]);
  const code = encodePlayGame(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("codenames-play-session-v1"))));
  host = "bge-gemma-cloudflare-v1";
  await page.goto("/?mode=play&g=" + code);
  await expect(page.locator("#play-server-allow")).toBeHidden();
  await expect(page.getByText(/original inference server/)).toBeVisible();
  expect(calls).toHaveLength(1);
});
