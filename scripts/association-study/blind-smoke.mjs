// Local headless test. The browser has no access to the answer key or to any app data.
import { chromium, webkit } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import assert from "node:assert/strict";
const folder = ".cache/strategy-study/blind/";
const program = "scripts/association-study/blind-trial.mjs";
const verify = (v,m)=>assert.ok(v,m);
for (const engine of [chromium,webkit]) {
  const browser = await engine.launch({headless:true});
  try {
    for (const [width,height,form] of [[320,568,"A"],[360,800,"B"],[390,844,"A"],[768,1024,"B"],[1280,820,"B"]]) {
      const touch = width<=390;
      const ctx = await browser.newContext({viewport:{width,height},hasTouch:touch,acceptDownloads:true,
        colorScheme:width===360?"dark":"light"});
      const p = await ctx.newPage();
      const errors = [];
      p.on("pageerror",error=>errors.push(String(error)));
      p.on("request",r=>{if (/^https?:/u.test(r.url())) errors.push(r.url());});
      await p.goto(pathToFileURL(resolve(folder+"form-"+form+".html")).href);
      const data = JSON.parse(await p.locator("#data").textContent());
      for (const item of data.items) {
        assert.deepEqual(Object.keys(item).sort(),["clue","id","number","words"]);
        assert.ok([8,16,25].includes(item.words.length) && new Set(item.words).size===item.words.length);
      }
      const buttons = p.locator("#grid button");
      const tap = async l=> touch ? l.tap() : l.click();
      const press = async id=>tap(p.locator("#"+id));
      const checkSize = async ()=>{
        const bad = await p.evaluate(()=>Array.from(document.querySelectorAll("button"))
          .filter(b=>b.offsetWidth && (b.scrollWidth>b.clientWidth+1 || b.scrollHeight>b.clientHeight+1 ||
            b.getBoundingClientRect().height<44 || b.getBoundingClientRect().right>innerWidth)).map(b=>b.id||b.textContent));
        assert.deepEqual(bad,[]);
        verify(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
        if (touch) {
          const box = await p.locator("#next").boundingBox();
          verify(box.y+box.height<=height && box.y>=0,"phone action outside viewport");
        }
      };
      await checkSize();
      assert.equal(await buttons.count(),data.items[0].words.length);
      assert.ok(await p.locator("#next").isDisabled());
      // WebKit's default Mac profile traverses buttons with Option+Tab.
      await p.keyboard.press(engine===webkit ? "Alt+Tab" : "Tab");
      verify(await buttons.first().evaluate(b=>b===document.activeElement),"keyboard focus");
      await p.keyboard.press("Space");
      assert.equal(await buttons.first().getAttribute("aria-pressed"),"true");
      await tap(buttons.first());
      assert.equal(await buttons.first().getAttribute("aria-pressed"),"false");
      await press("pass");
      await press("back");
      for (const [i,t] of data.items.entries()) {
        await checkSize();
        if (width===390 && engine===webkit && i===1) await p.screenshot({path:folder+"phone.png"});
        if (width===360 && engine===chromium && i===3) await p.screenshot({path:folder+"dark.png"});
        const n = i===1 ? 0 : i===3 ? 1 : t.number;
        if (t.words.length===25 && i===1) {
          await buttons.last().evaluate(b=>b.scrollIntoView({block:"center"}));
          await tap(buttons.last());
          await tap(buttons.last());
        }
        for (let j=0; j<n; j++) await tap(buttons.nth(j));
        if (n===t.number) {
          verify(await p.locator("#pass").isDisabled(),"ends at clue count");
          verify(await buttons.last().isDisabled(),"maximum picks");
        }
        await press(n===t.number?"next":"pass");
        if (i===0) {
          await press("back");
          assert.equal(await p.locator("[aria-pressed=true]").count(),n);
          await press("next");
        }
        if (i===3 && (await p.locator("#local").textContent()).startsWith("Saved")) {
          await p.reload();
          assert.match(await p.locator("#counter").textContent(),/Clue 5 of/u);
        }
      }
      verify(await p.locator("#complete").isVisible(),"completion");
      await press("review");
      await press("next");
      const downloaded = p.waitForEvent("download");
      await press("export");
      const file = folder+"simulated-"+engine.name()+"-"+width+".json";
      await (await downloaded).saveAs(file);
      const scored = JSON.parse(execFileSync(process.execPath,[program,file]));
      assert.deepEqual(Object.values(scored.counts).map(c=>c.boards),[8,8]);
      const invalid = JSON.parse(readFileSync(file));
      for (const [i,row] of invalid.answers.entries()) {
        const t = data.items[i];
        assert.deepEqual(row.picks,t.words.slice(0,i===1 ? 0 : i===3 ? 1 : t.number));
      }
      invalid.answers[0].picks = ["INVALID"];
      writeFileSync(folder+"invalid-fixture.json",JSON.stringify(invalid));
      assert.notEqual(spawnSync(process.execPath,[program,folder+"invalid-fixture.json"]).status,0);
      assert.deepEqual(errors,[]);
      console.log(engine.name(),width,height,form,"passed");
      await ctx.close();
    }
  } finally { await browser.close(); }
}
// Use a synthetic response with the Vet first. A later intended choice must
// never contribute to the score once that first mistake ends the turn.
const key = JSON.parse(readFileSync(folder+"answer-key.json"));
const file = folder+"stop-fixture.json";
const answers = key.forms.A.map(id=>{
  const t = key.answers[id];
  const vet = Object.keys(t.roles).find(w=>t.roles[w]==="assassin");
  return {id,picks:[vet,...t.targets].slice(0,t.n)};
});
writeFileSync(file,JSON.stringify({form:"A",version:key.version,answers}));
const result = JSON.parse(execFileSync(process.execPath,[program,file]));
for (const c of Object.values(result.counts)) {
  assert.equal(c.assassin,8);
  assert.equal(c.correct+c.intended+c.earlyStop,0);
}
