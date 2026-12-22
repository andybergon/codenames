// Exercise a saved self-contained report, without a server or any network requests.
import { chromium, webkit } from "playwright";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdir, readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const root = resolve(process.argv[2] || "docs/evaluations/session-review");
const output = resolve(process.argv[3] || ".cache/treats-session-review/proof");
await mkdir(output, { recursive: true });
const src = pathToFileURL(join(root, "index.html")).href;
const snapshots = {};
for (const [kind, browserType, checks] of [
  ["chromium", chromium, [728, 360, 320, 1024]],
  ["webkit", webkit, [390, 768]],
]) {
  const b = await browserType.launch({ headless: true });
  try {
    for (const width of checks) {
      const key = kind + "-" + width;
      const page = await b.newPage({
        viewport: { width, height: 953 },
        colorScheme: width === 360 ? "dark" : "light",
      });
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (req) => {
        if (/^https?:/.test(req.url())) errors.push("external request");
      });
      const snap = async (label) => {
        if ([360, 728, 390].includes(width))
          await page.screenshot({ path: join(output, key + "-" + label + ".png"), fullPage: true });
      };
      const layout = async (label) => {
        const measurement = await page.evaluate(() => {
          const far = [
            ...document.querySelectorAll("main,nav,article,.tile,button,select,.timer,.flow,svg,.story"),
          ]
            .filter((el) => el.getBoundingClientRect().right > innerWidth + 2)
            .map((el) => el.nodeName + " " + el.id + " " + el.getAttribute("class"));
          return [
            document.documentElement.scrollWidth - window.innerWidth,
            far,
            document.querySelectorAll("#replay .tile").length,
          ];
        });
        if (measurement[0] > 2 || measurement[1].length) errors.push([label, measurement]);
      };
      await page.goto(src);
      await page.waitForSelector("#teaser1 svg");
      assert.equal(await page.locator("#start .pt").count(), 10);
      await layout("overview");
      await snap("home");
      await page.locator('article button[data-chart="1a1"]').click();
      assert.equal(await page.locator("#panel").inputValue(), "1a1");
      await snap("speed");
      await page.locator("#group").selectOption("0");
      await page.locator("#search").fill("zzzgibberish");
      assert.ok(await page.locator("#noresult").isVisible());
      await page.locator("#reset").click();
      const total = await page.locator("#panel option").count();
      assert.ok(total >= 400);
      const dataset = await page.locator("#payload").evaluate((e) => {
        const d = JSON.parse(e.textContent);
        return {
          views: d.plots.length,
          count: d.plots.reduce((t, p) => t + p.rows.length, 0),
          cases: d.cases.length,
          effects: d.contrasts.length,
          sources: Object.keys(d.sources).length,
        };
      });
      assert.equal(total, dataset.views);
      for (const [name, n] of [
        ["results", dataset.count],
        ["gains", dataset.effects],
        ["sources", dataset.sources],
      ]) {
        const lines = (await readFile(join(root, name + ".csv"), "utf8")).trimEnd().split("\n");
        assert.equal(lines.length, n + 1);
      }
      for (const el of await page.locator("nav button").all()) assert.ok(await el.isVisible());
      const res = await page.evaluate(
        (all) => {
          let count = 0,
            axis = 0;
          const failures = [],
            badLabels = [];
          const chart = document.querySelector("#panel");
          const data = JSON.parse(document.querySelector("#payload").textContent);
          const change = (x, v) => {
            x.value = v;
            x.dispatchEvent(new Event("change", { bubbles: true }));
          };
          for (const id of [...chart.options].map((x) => x.value)) {
            if (
              !all &&
              ![
                "1a1",
                "2a1",
                "2e1",
                "2v",
                "3a1a",
                "3a2a",
                "3c2a",
                "3e1",
                "5c1",
                "5f",
                "6b1",
                "6c",
                "6d",
                "3m5",
                "4a1",
              ].includes(id)
            )
              continue;
            try {
              change(chart, id);
              const txt = document.querySelector("#selection").innerText;
              if (
                !document.querySelector("#figTitle").textContent.includes(id) ||
                /undefined|NaN|Infinity|\[object Object\]/.test(txt)
              )
                failures.push(id + " text");
              if (document.documentElement.scrollWidth > innerWidth + 2) failures.push(id + " overflow");
              const svg = document.querySelector("#chart svg");
              if (svg) {
                const box = svg.getBoundingClientRect();
                const labels = [...svg.querySelectorAll("text")].map((t) => [t.getBBox(), t.textContent]);
                let isBad = false;
                for (const [a, s] of labels) {
                  if (
                    a.x < -3 ||
                    a.x + a.width > box.width + 3 ||
                    a.y < -4 ||
                    a.y + a.height > box.height + 4
                  )
                    isBad = true;
                }
                if (isBad) badLabels.push(id);
              }
              const items = document.querySelectorAll("#selection .metricrow");
              const expected = data.plots.find((x) => x.key === id).rows.length;
              const seen = [...items].filter((el) => el.getBoundingClientRect().width > 0).length;
              if (!seen || seen !== expected) failures.push(id + " rows " + seen + "/" + expected);
              const x = document.querySelector("#xaxis"),
                y = document.querySelector("#yaxis");
              if (
                ["2a1", "3a1a", "1a1", "5a1", "5f", "6b1", "4a1", "2e1", "2v", "3m5", "6d"].includes(id) ||
                (all && innerWidth === 728)
              ) {
                for (const yk of [...y.options].map((o) => o.value)) {
                  change(y, yk);
                  for (const xk of [...x.options].map((o) => o.value)) {
                    change(x, xk);
                    axis++;
                    if (
                      !document.querySelector("#chart .pt, #chart .metricrow") ||
                      /NaN|undefined|Infinity/.test(document.querySelector("#chart").innerHTML)
                    )
                      failures.push(id + " axes " + xk + " " + yk);
                  }
                }
              }
              count++;
            } catch (e) {
              failures.push(id + " " + e.message);
            }
          }
          return { count, axis, failures, badLabels };
        },
        width === 728 || width === 390 || width === 320,
      );
      await page.locator("#reset").click();
      for (const s of ["1c1b", "2a1", "5f", "3c2a", "5c1", "2e1"]) {
        await page.locator("#panel").selectOption(s);
        await layout(s);
        if (["2a1", "5f", "5c1"].includes(s)) await snap(s);
      }
      await page.locator("#panel").selectOption("3a1a");
      await page.locator(".metricrow:visible").first().click();
      await page.locator("#xaxis").selectOption("vocab");
      if (width === 728) {
        const fetchCsv = page.waitForEvent("download");
        await page.locator("#save").click();
        const csv = await fetchCsv;
        const data = await readFile(await csv.path(), "utf8");
        assert.ok(data.includes("Revised 30k") && data.includes("Previous 30k"));
      }
      await page.locator('nav [data-nav="partners"]').click();
      const mc = await page.evaluate(() => {
        let cells = 0,
          columns = 0;
        const invalid = [];
        const choose = (id, s) => {
          let e = document.getElementById(id);
          e.value = s;
          e.dispatchEvent(new Event("change"));
        };
        for (const o of Array.from(document.querySelector("#matrix").options)) {
          choose("matrix", o.value);
          for (const mo of Array.from(document.querySelector("#matrixY").options)) {
            choose("matrixY", mo.value);
            const td = document.querySelectorAll("#match td button");
            if (td.length < 6) invalid.push(o.value + " " + mo.value);
            for (const t of td) {
              if (
                t.scrollWidth > t.clientWidth + 1 ||
                !t.textContent ||
                /NaN|undefined|n\/a/.test(t.textContent)
              )
                invalid.push(o.value + " " + mo.value + " " + t.textContent);
            }
            cells += td.length;
            columns++;
          }
        }
        return { cells, columns, invalid };
      });
      if (mc.invalid.length)
        errors.push("matrix " + mc.invalid.length + " " + mc.invalid.slice(0, 5).join(", "));
      for (const id of ["7", "1", "0"]) {
        await page.locator("#matrix").selectOption(id);
        await layout("matrix " + id);
        await snap("matrix-" + id);
      }
      await page.locator('#match td button[data-chart="1a1"][data-model="Four"]').click();
      assert.equal(await page.locator("#panel").inputValue(), "1a1");
      assert.equal(await page.locator("#active h3").innerText(), "Four");
      await page.locator('nav [data-nav="effects"]').click();
      let effectRows = 0;
      for (let i = 0; i < 5; i++) {
        await page.locator("#changeKind").selectOption(String(i));
        const valid = await page.locator(".effectRow").evaluateAll((rows) =>
          rows.every((r) => {
            const ci = r.querySelector(".ci").getBoundingClientRect(),
              line = r.querySelector(".line").getBoundingClientRect();
            return (
              ci.left <= line.left + 1 &&
              ci.right >= line.right - 1 &&
              line.width > 0 &&
              !/NaN|undefined/.test(r.innerText)
            );
          }),
        );
        assert.ok(valid);
        effectRows += await page.locator(".effectRow").count();
        await layout("gains " + i);
        if (i === 2) await snap("gains");
      }
      assert.equal(effectRows, dataset.effects);
      await page.locator(".effectRow").last().click();
      assert.equal(await page.locator("#panel").inputValue(), "5e1");
      await page.locator("#reset").click();
      await page.locator("#panel").selectOption("2v");
      await layout("selective GPT");
      await snap("selective");
      await page.locator('nav [data-nav="cost"]').click();
      for (const k of ["give", "read", "trial", "it"]) {
        await page.locator('[data-route="' + k + '"]').click();
        await layout(k);
      }
      await page.locator("#price summary").click();
      await page.locator("#calls").fill("30");
      assert.match(await page.locator("#costs").textContent(), /per game/);
      await snap("cost");
      await page.locator('nav [data-nav="boards"]').click();
      assert.equal(await page.locator("#example option").count(), dataset.cases);
      for (const id of await page.locator("#example option").evaluateAll((o) => o.map((v) => v.value))) {
        await page.locator("#example").selectOption(id);
        assert.equal(await page.locator(".tile").count(), 25);
        for (const k of await page.locator(".tabcase").evaluateAll((o) => o.map((v) => v.dataset.version))) {
          await page.locator('[data-version="' + k + '"]').click();
          if (!(await page.locator(".tile.chosen,.tile.mistake").count()))
            errors.push("no pick " + id + " " + k);
          await layout("board " + id);
          if (
            !(await page.locator(".cardword").evaluateAll((words) =>
              words.every((w) => {
                const text = w.getBoundingClientRect(),
                  tile = w.parentElement.getBoundingClientRect();
                return text.left >= tile.left && text.right <= tile.right && text.height < 18;
              }),
            ))
          )
            errors.push("word clipped on board " + id);
        }
        if (await page.locator("#showKey").count()) await page.locator("#showKey").check();
        if (["21005", "50501", "pioggia"].includes(id)) await snap(id);
      }
      await page.locator('nav [data-nav="start"]').click();
      await page.locator("#itStory button").nth(1).click();
      assert.equal(await page.locator("#panel").inputValue(), "3a2a");
      snapshots[key] = { errors, ...res };
      console.log(
        key,
        "views",
        res.count,
        "matrix cells",
        mc.cells,
        "axis permutations",
        res.axis,
        "labels outside",
        res.badLabels.length,
        res.badLabels.slice(0, 6),
        "issues",
        errors.length,
        res.failures.length,
        JSON.stringify([...errors, ...res.failures].slice(0, 3)).slice(0, 370),
      );
      await page.close();
    }
  } finally {
    await b.close();
  }
}
for (const v of Object.values(snapshots)) {
  assert.equal(v.errors.length + v.failures.length + v.badLabels.length, 0);
}
