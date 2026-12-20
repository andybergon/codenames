import { expect, test } from "@playwright/test";
import { BOARD_ORDER, createGeneratedBoardState } from "../src/board-share.js";
import { createPlayGame } from "../src/play/game-state.js";
import { encodePlayGame } from "../src/play/game-share.js";
import { LANGUAGE, WORD_SET } from "../src/word-data.js";
import { evaluateBotGuess } from "../src/play/bots.js";
import screen from "../docs/evaluations/association-study/clue-screen.json" with { type: "json" };
import human from "../docs/evaluations/association-study/extra-associations.json" with { type: "json" };
import plans from "../docs/evaluations/association-study/partner-games.json" with { type: "json" };
import sizes from "../docs/evaluations/association-study/vocabulary-games.json" with { type: "json" };

const role = (value) => '[data-play-seat="' + value + '"]';
const guide = "#guide-mode";
const storage = "codenames-play-session-v1";

function syntheticGame(number) {
  const b = Buffer.alloc(8);
  b.write("CODE");
  b.writeUInt32BE(number, 4);
  const seed = b.toString("base64url");
  const { cards } = createGeneratedBoardState(
    seed,
    BOARD_ORDER.RANDOM,
    WORD_SET.OFFICIAL,
    LANGUAGE.ENGLISH,
  );
  return createPlayGame({
    seed,
    cards,
    wordSet: WORD_SET.OFFICIAL,
    humanSeat: { side: "blue", role: "spymaster" },
  });
}

async function observe(page, model) {
  const blocked = [];
  await page.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (
      url.hostname !== "127.0.0.1" ||
      /^\/(api|data\/model-lab|\.cache)\//u.test(url.pathname) ||
      /\.(onnx|bin|wasm)$/u.test(url.pathname)
    ) {
      blocked.push(url.pathname);
      return route.abort();
    }
    if (model && req.resourceType() === "document") {
      const response = await route.fetch();
      const body = (await response.text()).replace(
        "<head>",
        '<head><meta name="treats-inference" content="' + model + '">',
      );
      return route.fulfill({ response, body });
    }
    return route.continue();
  });
  return blocked;
}

test("guide uses the current setup, isolates its URL and restores unsaved controls and focus", async ({
  page,
}) => {
  const blocked = await observe(page);
  await page.goto("/?mode=play&b=2sw7fIwN9dL7Yos");
  await page.locator(role("red:operative")).click();
  await page.locator(".play-settings summary").click();
  await page.locator('[data-play-word-set="extended"]').click();
  await page.locator("#play-bot-model").selectOption("minilm-l6");
  await page.locator("#play-bot-candidates").selectOption("3000");
  await page.locator("#play-clue-policy").selectOption("current");
  await page.locator("#play-multi-tolerance").selectOption("5");
  await page.locator("#play-operative-aggression").selectOption("conservative");
  const link = page.getByRole("link", { name: /How the bots play/ });
  await link.focus();
  await link.press("Enter");
  await expect(page).toHaveURL(/\/\?mode=guide$/);
  await expect(page.locator("#guide-title")).toBeFocused();
  await expect(page.locator("#play-mode")).toBeHidden();
  const setup = page.locator("#guide-setup-panel");
  await expect(setup.locator(".guide-strip dd")).toHaveText([
    "Dog",
    "Extended · 800",
    "3,000",
    "On this device",
  ]);
  for (const copy of ["MiniLM-L6", "5 points", "direct similarity", "conservative", "cautious pet"]) {
    await expect(setup).toContainText(copy, { ignoreCase: true });
  }
  await expect(setup.locator(".guide-badge")).toHaveText(["Bot", "You"]);
  await expect(setup.locator("article").nth(1)).toContainText("same role on the other team");
  await page.locator("#guide-setup").press("ArrowRight");
  await expect(page.locator("#guide-turn")).toBeFocused();
  await expect(page.locator("#guide-turn-panel")).toContainText("0.320");
  await page.goBack();
  await expect(link).toBeFocused();
  await expect(page.locator("#play-bot-model")).toHaveValue("minilm-l6");
  await expect(page.locator("#play-multi-tolerance")).toHaveValue("5");
  await expect(page.locator(role("red:operative"))).toHaveAttribute("aria-pressed", "true");
  await page.goForward();
  await expect(page.locator("#guide-turn")).toHaveAttribute("aria-selected", "true");
  await page.locator("#close-strategy-guide").click();
  await expect(link).toBeFocused();
  await expect(page.locator("#play-bot-candidates")).toHaveValue("3000");
  expect(blocked).toEqual([]);
});

test("returning through Train keeps the URL and active mode together", async ({ page }) => {
  await observe(page);
  await page.goto("/");
  await page.locator("#open-strategy-guide").click();
  await page.locator("#guide-turn").click();
  await page.locator('[data-app-mode="train"]').click();
  await expect(page).toHaveURL(/mode=train/);
  await expect(page).not.toHaveURL(/section=/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#play-setup")).toBeVisible();
  await page.goForward();
  await expect(page.locator('[data-app-mode="train"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(guide)).toBeHidden();
});

test("an unavailable guide does not trap the player or reset Play choices", async ({ page }) => {
  const blocked = await observe(page);
  await page.route(/\/src\/guide\/mode\.js(?:\?|$)/, (route) => route.abort());
  await page.goto("/");
  await page.locator(role("blue:operative")).click();
  await page.locator("#open-strategy-guide").click();
  await expect(page.locator("#guide-status")).toContainText("could not load");
  await expect(page.locator("#guide-tabs")).toBeHidden();
  await page.locator("#close-strategy-guide").click();
  await expect(page.locator(role("blue:operative"))).toHaveAttribute("aria-pressed", "true");
  expect(blocked).toEqual([]);
});

test("direct guide links ignore even a valid shared game and never sync a saved session", async ({
  page,
}) => {
  const blocked = await observe(page);
  const local = JSON.stringify(syntheticGame(101));
  await page.addInitScript(({ key, local }) => localStorage.setItem(key, local), {
    key: storage,
    local,
  });
  const code = encodePlayGame(syntheticGame(102));
  await page.goto("/?mode=guide&section=turn&g=" + code + "&b=2sw7fIwN9dL7Yos");
  await expect(page).toHaveURL(/\/\?mode=guide&section=turn$/);
  await expect(page.locator("#guide-turn-panel")).toBeVisible();
  expect(await page.evaluate((k) => localStorage.getItem(k), storage)).toBe(local);
  await expect(page.locator("#play-game")).toBeHidden();
  await expect(page.locator("#trainer-workspace")).toBeHidden();
  await expect(page.locator(".guide-word[data-card]")).toHaveCount(5);
  await page.getByRole("button", { name: "Pet’s view" }).click();
  await expect(page.locator(".guide-word[data-card]")).toHaveCount(0);
  await expect(page.locator(".guide-cards")).not.toContainText("Veterinarian");
  const input = page.locator("#guide-strength");
  await expect(page.locator(".guide-outcome")).toHaveAttribute("data-choice", "pass");
  await input.press("End");
  await expect(page.locator(".guide-outcome")).toContainText("Pick Tooth");
  for (const value of [0.25, 0.26, 0.27]) {
    const pick = evaluateBotGuess({
      aggression: "dynamic",
      guessesMade: 1,
      clueNumber: 2,
      ownRemaining: 6,
      opponentRemaining: 6,
      noise: "none",
      candidates: [value, 0.22, 0.06, 0.12].map((similarity, i) => ({ layoutId: i + 1, similarity })),
    });
    await input.fill(String(value));
    await expect(page.locator(".guide-outcome")).toHaveAttribute(
      "data-choice",
      pick.layoutId === null ? "pass" : "pick",
    );
  }
  await page.locator('[data-language-value="it"]').click();
  await expect(input).toHaveValue("0.27");
  await expect(page.locator(".guide-word[data-card]")).toHaveCount(0);
  await expect(page.locator(".guide-cards")).toContainText("Dente");
  expect(blocked).toEqual([]);
  expect(await page.evaluate((k) => localStorage.getItem(k), storage)).toBe(local);
});

for (const [id, label, model] of [
  ["bge-gemma-v1", "private server", "EmbeddingGemma 2"],
  ["bge-gemma-cloudflare-v1", "Cloudflare", "EmbeddingGemma 2"],
  ["bge-gemini-google-v1", "Google", "Gemini Embedding 2"],
]) {
  test(
    "guide explains " + label + " without triggering server consent or inference",
    async ({ page }) => {
      const blocked = await observe(page, id);
      await page.goto("/");
      await page.locator(".play-settings summary").click();
      await page.locator("#play-inference").selectOption("server");
      await page.locator("#open-strategy-guide").click();
      const setup = page.locator("#guide-setup-panel");
      await expect(setup.locator(".guide-strip")).toContainText("Server");
      await expect(setup.locator("article").nth(1).locator("dd").first()).toHaveText(model);
      await expect(setup.locator("article").nth(1).locator("dd").nth(1)).toHaveText("BGE-small");
      await setup.getByText("Where the models run").click();
      await expect(setup).toContainText(label);
      await page.locator("#close-strategy-guide").click();
      await expect(page.locator("#play-inference")).toHaveValue("server");
      expect(blocked).toEqual([]);
    },
  );
}

test("strategy comparisons match the recorded games and the separate human fixture", async ({
  page,
}) => {
  const blocked = await observe(page);
  await page.goto("/?mode=guide&section=strategies");
  const panel = page.locator("#guide-strategies-panel");
  await expect(panel).toBeVisible();
  await expect(page).toHaveTitle("How the bots play · Treats");
  await expect(panel).toContainText("Study results");
  for (const name of screen.diagnostic.names) {
    await panel.locator("select").selectOption(name);
    const profiles = screen.games[name].profiles;
    const change = screen.games[name].comparisons["hybrid-four"].deltas.correctCardsPerTurn;
    await expect(panel.locator(".guide-errors")).toContainText(change.estimate.toFixed(3));
    await expect(panel.locator(".guide-judgment")).toContainText(
      change.upper >= 0 ? "too close" : "beat Hybrid",
    );
    const rows = panel.locator(".guide-result tbody tr");
    for (const [i, key] of ["four", "hybrid", "standalone", "union"].entries()) {
      const x = profiles[key];
      await expect(rows.nth(i).locator("td")).toHaveText([
        x.rate.toFixed(3),
        (x.multi * 100).toFixed(1) + "%",
        x.meanTurns.toFixed(2),
        String(x.vet),
      ]);
    }
  }
  await expect(panel).toContainText(
    (100 * human.results.openings.means.mobileNorms.recall).toFixed(2) + "%",
  );
  await expect(panel).toContainText(plans.comparison.fresh.cells["plan-wide"].rate.toFixed(3));
  await panel.getByText("What do more clues buy?").click();
  for (const [size, { profiles }] of Object.entries(sizes.measured)) {
    const label = Number(size) / 1000 + "k";
    await expect(
      panel.locator(".guide-tiers tbody tr").filter({ hasText: label }).locator("td"),
    ).toHaveText(["bge-small", "plan-greedy", "plan-wide"].map((k) => profiles[k].rate.toFixed(3)));
  }
  await panel.getByText("What each strategy does").click();
  await expect(panel.getByText(/predicts guesses separately/)).toBeVisible();
  await page.locator("#close-strategy-guide").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#play-setup")).toBeVisible();
  expect(blocked).toEqual([]);
});

test("strategy tabs remain readable and within thumb reach in English and Italian", async ({ page }) => {
  await page.goto("/?mode=guide");
  for (const [width, height, lang, theme] of [
    [1440, 900, "en", "light"],
    [768, 1024, "it", "dark"],
    [390, 844, "en", "light"],
    [375, 812, "it", "light"],
    [360, 800, "it", "dark"],
    [320, 700, "it", "dark"],
  ]) {
    await page.setViewportSize({ width, height });
    await page.locator('[data-theme-value="' + theme + '"]').click();
    await page.locator('[data-language-value="' + lang + '"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    for (const tab of ["setup", "turn", "strategies"]) {
      await page.locator("#guide-" + tab).click();
      const panel = page.locator("#guide-" + tab + "-panel");
      await expect(panel).toBeVisible();
      await panel.locator("details").evaluateAll((items) =>
        items.forEach((d) => {
          d.open = true;
        }),
      );
      if (tab === "setup" && lang === "it") await expect(panel).toContainText("Multilingual E5 small");
      if (tab === "strategies" && lang === "it") await expect(panel).toContainText("75,14%");
      const layout = await page.locator(guide).evaluate((el) => {
        const mode = document.querySelector(".app-mode-switch").getBoundingClientRect();
        const controls = document.querySelector(".topbar-controls").getBoundingClientRect();
        const nav = el.querySelector("#guide-tabs").getBoundingClientRect();
        return {
          overlap:
            mode.right > controls.left && mode.top < controls.bottom && controls.top < mode.bottom,
          width: Math.max(
            document.documentElement.scrollWidth - document.documentElement.clientWidth,
            el.scrollWidth - el.clientWidth,
          ),
          overflow: [...el.querySelectorAll("td,th,dd,dt,button")]
            .filter((x) => x.offsetWidth && x.scrollWidth > x.clientWidth + 1)
            .map((x) => x.textContent),
          bottom: innerHeight - nav.bottom,
          targets: [...el.querySelectorAll("button, a, summary, select, input")]
            .filter((control) => control.offsetWidth)
            .map((control) => control.getBoundingClientRect().height),
        };
      });
      expect(layout.overlap, width + " header overlap").toBe(false);
      expect(layout.width, width + " viewport width").toBe(0);
      expect(layout.overflow, width + " clipped labels").toEqual([]);
      if (width <= 390) {
        expect(layout.bottom).toBeLessThan(80);
        expect(layout.bottom).toBeGreaterThanOrEqual(0);
        expect(Math.min(...layout.targets)).toBeGreaterThanOrEqual(44);
      }
    }
  }
});
