// Check the local report with the network disabled. No app, server or credentials.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const report = new URL("../../../docs/evaluations/language-study/italian-quality/comparison.html", import.meta.url);
const json = name => JSON.parse(readFileSync(new URL(name + ".json", report), "utf8"));
const blind = json("blind");
const names = ["same", "outside", "itbert", "use", "m3"];
const pct = n => (n * 100).toFixed(1) + "%";
const problems = [];
const browser = await chromium.launch({ headless: true });
try {
  for (const [width, colorScheme] of [[320, "light"], [390, "dark"], [728, "light"], [1180, "dark"]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme, offline: true });
    page.on("pageerror", e => problems.push(e.message));
    page.on("request", r => { if (!r.url().startsWith("file:")) problems.push(r.url()); });
    await page.goto(report.href);
    const select = (name, value) => page.locator('[data-control="' + name + '"]').selectOption(String(value));
    const tab = name => page.locator('[data-page="' + name + '"]').click();
    const check = async () => {
      assert.deepEqual(problems, []);
      assert.doesNotMatch(await page.locator("main").innerText(), /undefined|NaN|Infinity|<script/);
      const overflow = await page.evaluate(() => {
        const bad = Array.from(document.querySelectorAll(".bar,.track,.m-head,select,button,main"))
          .filter(n => n.getBoundingClientRect().right > innerWidth + 1 || n.getBoundingClientRect().left < -1);
        return bad.map(e => e.className || e.tagName);
      });
      assert.deepEqual(overflow, [], String(width));
      assert.equal(await page.locator("button[aria-pressed=true]").count(), 1);
    };
    for (const group of ["pooled", "astra", "sol"]) {
      await select("reader", group);
      const v = blind.means[group];
      assert.deepEqual(await page.locator(".revised b").allTextContents(), [
        pct(v.extra.revised.exact), v.natural.revised.correct.toFixed(2), pct(v.pair.revised.exact)
      ]);
      await check();
      await select("readset", "repeat");
      const extra = json("repeat").means[group];
      assert.deepEqual(await page.locator(".revised b").allTextContents(), [
        pct(extra.extra.revised.exact), extra.natural.revised.correct.toFixed(2)
      ]);
      await check();
      await select("readset", "first");
    }
    await select("readset", "matched");
    const matched = json("matched");
    for (const group of Object.keys(matched.panels)) {
      await select("reader", group);
      const stats = matched.panels[group];
      assert.deepEqual(await page.locator(".revised b").allTextContents(), [
        pct(stats.assigned.revised),pct(matched.revisedOffers / matched.assigned),pct(stats.bothOffered.revised)
      ]);
      assert.equal(await page.locator(".fallback b").innerText(), pct(stats.assigned.fallback));
      await check();
    }
    await select("readset", "first");
    await select("reader", "outside");
    const fixed = json("fixed-pairs").panels.outside.assigned;
    assert.equal(await page.locator(".revised b").last().innerText(), pct(fixed.revised));
    await page.locator("summary").click();
    await check();
    await tab("games");
    const supplementary = json("supplement");
    const first = { ...json("duels").comparisons, ...supplementary.duels.comparisons };
    const repeat = { ...json("replication").comparisons, ...supplementary.replication.comparisons };
    for (const [id, entry] of Object.entries(first)) {
      await select("match", id);
      for (const sample of (repeat[id] ? [1, 0] : [0])) {
        if (repeat[id]) await select("sample", sample);
        const data = sample ? repeat[id] : entry;
        assert.ok((await page.locator("#reasons").textContent()).startsWith(data.same.wins+" wins in "+data.same.games+" games."));
        assert.deepEqual(await page.locator(".forest strong").allTextContents(), names.map(k => pct(data[k].winRate.estimate)));
        await check();
      }
    }
    await select("game", "outside");
    await check();
    await tab("methods");
    await select("reader", "outside");
    const openings = json("openings").means.outside;
    for (let metric = 0; metric < 13; metric++) {
      await select("metric", metric);
      const rows = metric === 2 ? openings.extra : openings.natural;
      assert.equal(await page.locator(".bar").count(), new Set([...Object.keys(rows),...Object.keys(supplementary.sensitivity.scores.outside)]).size);
      await check();
    }
    await select("reader", "pooled");
    assert.equal(await page.locator("[data-control=metric]").inputValue(), "0");
    await tab("clues");
    await check();
    await page.close();
    console.log("Verified report", width, colorScheme);
  }
} finally {
  await browser.close();
}
