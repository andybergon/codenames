import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { CALIBRATION_STORAGE_KEY } from "../src/calibration/store.js";

const trialUrl = letter => "/?mode=calibrate&round=italian-" + letter + "-v1";
const storageKey = letter => CALIBRATION_STORAGE_KEY + ":italian-" + letter + "-v1";
const answers = (page, letter) => page.evaluate(
  key => JSON.parse(localStorage.getItem(key))?.rounds[0].answers, storageKey(letter),
);
const jsonInput = (page, value) => page.locator("#calibration-import-input").setInputFiles({
  name: "answers.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(value)),
});

async function downloadAnswers(page) {
  const ready = page.waitForEvent("download");
  await page.locator("#calibration-export").click();
  const file = await ready;
  const path = await file.path();
  return { path, data: JSON.parse(await readFile(path, "utf8")) };
}

test("Italian calibration blinds both forms and keeps answers on this device", async ({page}, testInfo) => {
  execFileSync(process.execPath, ["scripts/language-study/italian-rounds.mjs"]);
  const requests = [];
  page.on("request", r => {
    const path = new URL(r.url()).pathname;
    if (/calibration|answer-keys|\/api\/|model-lab/.test(path) && !path.endsWith(".js")) requests.push(path);
  });
  const progress = page.locator("#calibration-progress");
  await page.goto(trialUrl("a"));
  await expect(progress).toHaveText("Risposte · 0/100");
  await expect(page.locator("#calibration-sync-key")).toHaveCount(0);
  await expect(page.locator("#calibration-export")).toBeDisabled();
  const words = page.locator(".calibration-word");
  await expect(words).toHaveCount(25);
  const first = await words.allTextContents();
  const count = Number(await page.locator("#calibration-number").innerText());
  for (let i=0; i<count; i++) await words.nth(i).click();
  await words.nth(count).click();
  await expect(page.locator("#calibration-status")).toContainText("raggiunto");
  await expect(page.locator("#calibration-save-next")).toBeDisabled();
  const picks = Object.values(await answers(page,"a"))[0].guessedLayoutIds;
  expect(picks).toEqual(Array.from({length:count}, (_,i) => i));
  await page.locator("#calibration-next").click();
  await page.locator("#calibration-save-next").click();
  await expect(progress).toHaveText("Risposte · 2/100");
  await page.reload();
  await expect(page.locator(".trial-position")).toHaveText("Indizi italiani · A · 3");
  const {path, data} = await downloadAnswers(page);
  expect(data.rounds).toHaveLength(1);
  expect(data.rounds[0].round.roundId).toBe("italian-a-v1");
  for (const task of data.rounds[0].round.tasks) {
    expect(task.source).toEqual({modelId:"", board:null, turn:null});
    expect(task.intendedLayoutIds).toEqual([]);
    expect(task.words.every((w,i) => w.team === null && w.layoutId === i)).toBe(true);
  }

  // The ordinary offline scorer receives the key. It is never a page asset.
  const out = testInfo.outputPath("scored.json");
  execFileSync(process.execPath, ["scripts/evaluate-human-calibration.mjs",
    "--input",path,"--answer-key","scripts/generated/calibration-answer-keys/italian-a-v1.json",
    "--output",out]);
  const report = JSON.parse(await readFile(out,"utf8"));
  expect(report.rounds[0].answeredTasks).toBe(2);
  expect(Object.values(report.models).reduce((n,m) => n + m.passes,0)).toBe(1);

  await page.goto(trialUrl("b"));
  await expect(progress).toHaveText("Risposte · 0/100");
  expect(await words.allTextContents()).toEqual(first);
  await jsonInput(page,data);
  await expect(page.locator("#calibration-status")).toContainText("stessa serie");
  expect(await answers(page,"b")).toEqual({});
  await words.nth(5).click();
  await page.goto(trialUrl("a"));
  await expect(progress).toHaveText("Risposte · 2/100");
  expect(Object.keys(await answers(page,"b"))).toHaveLength(1);
  expect(await page.evaluate(key => localStorage.getItem(key), CALIBRATION_STORAGE_KEY)).toBeNull();
  expect([...new Set(requests)].sort()).toEqual([
    "/data/calibration/italian-a-v1.json", "/data/calibration/italian-b-v1.json",
  ]);

  await page.evaluate(key => localStorage.removeItem(key), storageKey("a"));
  await page.reload();
  await expect(progress).toHaveText("Risposte · 0/100");
  await jsonInput(page,data);
  await expect(progress).toHaveText("Risposte · 2/100");
  await page.locator("#calibration-previous").click();
  await expect(page.locator("#calibration-guess-order")).toHaveText("Hai scelto di passare.");
  await page.locator("#calibration-clear").click();
  await expect(progress).toHaveText("Risposte · 1/100");
  await jsonInput(page,data);
  await expect(page.locator("#calibration-status")).toHaveText("Risposte importate.");
  await expect(progress).toHaveText("Risposte · 1/100");
});

test("Italian trial handles phone widths, saved work and an unavailable connection", async ({page}) => {
  await page.goto(trialUrl("b"));
  await expect(page.locator("#calibration-progress")).toHaveText("Risposte · 0/100");
  await page.getByText("Vai a un indizio", {exact:true}).click();
  for (const width of [320,360,390,430,768,1280]) {
    await page.setViewportSize({width,height:844});
    const overflow = await page.evaluate(() => ({
      page:document.documentElement.scrollWidth > innerWidth+1,
      words:[...document.querySelectorAll(".calibration-word")].some(b=>b.scrollWidth>b.clientWidth+1),
    }));
    expect(overflow).toEqual({page:false,words:false});
  }
  await page.getByRole("button",{name:"Apri indizio 100, senza risposta",exact:true}).click();
  await page.locator(".calibration-word").first().click();
  await page.route("**/data/calibration/italian-b-v1.json", route=>route.abort());
  await page.reload();
  await expect(page.locator("#calibration-status")).toContainText("copia salvata");
  await expect(page.locator("#calibration-progress")).toHaveText("Risposte · 1/100");
  const {data} = await downloadAnswers(page);
  expect(Object.keys(data.rounds[0].answers)).toEqual([data.rounds[0].round.tasks[99].taskId]);
});

test("Italian trial warns before leaving when local storage is full", async ({page}) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key.endsWith(":italian-a-v1")) throw new DOMException("Full","QuotaExceededError");
      return write.call(this,key,value);
    };
  });
  await page.goto(trialUrl("a"));
  await page.locator(".calibration-word").first().click();
  await expect(page.locator("#calibration-status")).toContainText("Esporta le risposte");
  const {data} = await downloadAnswers(page);
  expect(Object.keys(data.rounds[0].answers)).toHaveLength(1);
});
