// Exercise the local, standalone report without a server or any network requests.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";

const url = new URL("../../../docs/evaluations/italian-precompute/index.html", import.meta.url);
const fixture = file => readFile(new URL(file + ".json", url), "utf8").then(JSON.parse);
const games = await fixture("games");
const transfer = await fixture("transfer");
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    const page = await b.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("request", r => {
      if (!r.url().startsWith("file:")) errors.push(r.url());
    });
    await page.goto(url.href);
    const count = await page.locator("#safety tbody tr").count();
    assert.equal(count, 4);
    assert.ok((await page.locator("#safety").textContent()).includes(transfer.results.average.human.vetLosses + " / 1024"));
    for (const width of [320,360,390,728,1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const colorScheme of ["dark","light"]) {
        await page.emulateMedia({ colorScheme });
        await page.evaluate(() => { for (const d of document.querySelectorAll("details")) d.open = true; });
        for (const stat of ["p95", "median"]) {
          await page.locator('#stat button[value="' + stat + '"]').click();
          const med = games.results.cached.perGame[stat].toFixed(1);
          assert.ok((await page.locator("#numbers").textContent()).includes(med + " ms"));
          for (const view of ["chromium","webkit","games"]) {
            await page.locator('#platform button[value="' + view + '"]').click();
            const failure = await page.evaluate(expected => {
              if (document.documentElement.scrollWidth > innerWidth + 1) return "Page overflow";
              if (/NaN|undefined|Infinity/.test(document.body.innerText)) return "Invalid measurement";
              if (document.querySelectorAll("button[aria-pressed=true]").length !== 2) return "Missing selection";
              if (document.querySelectorAll("#scoring .pair").length !== expected) return "Stage count";
              for (const bar of document.querySelectorAll(".bar")) {
                if (bar.getBoundingClientRect().width <= 0 ||
                    bar.getBoundingClientRect().width > bar.parentElement.clientWidth + 1) return "Bar size";
              }
              for (const x of document.querySelectorAll(".num,.label,.end")) {
                if (x.scrollWidth > x.clientWidth + 1) return "Clipped " + x.textContent;
              }
              return null;
            }, view === "games" ? 3 : 2);
            assert.equal(failure, null, [engine.name(), width, stat, view, failure].join(" "));
          }
        }
        await page.locator("#tradeoffs summary").focus();
        await page.keyboard.press("Escape");
        assert.ok(!await page.locator("#tradeoffs").evaluate(el => el.open));
      }
    }
    assert.deepEqual(errors, []);
    console.log(engine.name(), b.version(), "60 chart states verified");
  } finally { await b.close(); }
}
