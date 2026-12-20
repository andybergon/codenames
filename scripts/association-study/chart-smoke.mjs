// Validate the local aggregate report without a server or any private study inputs.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { chromium, webkit } from "playwright";

const directory = new URL("../../docs/evaluations/association-study/", import.meta.url);
const file = new URL("strategy-results.html",directory);
const { measured } = JSON.parse(readFileSync(new URL("vocabulary-games.json",directory)));
const screen = JSON.parse(readFileSync(new URL("clue-screen.json",directory)));
for (const engine of [chromium,webkit]) {
  const b = await engine.launch();
  try {
    for (const width of [320,360,390,728,1024]) {
      const touch=width<400;
      const ctx = await b.newContext({hasTouch:touch, viewport:{width,height:900},
        colorScheme:width===360||width===1024?"dark":"light"});
      const p=await ctx.newPage(), errors=[];
      p.on("pageerror",e=>errors.push(String(e)));
      p.on("request",r=>{if (/^https?:/u.test(r.url())) errors.push(r.url());});
      await ctx.route(/^https?:/u,r=>r.abort());
      await p.goto(file.href);
      await ctx.setOffline(true);
      const fits=async()=>{
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
          [...document.querySelectorAll("button,select")].filter(e=>e.getClientRects().length).every(e=>{
            const {left,right,height,width}=e.getBoundingClientRect();
            return left>=0 && right<=innerWidth && height>=44 && width>=44;
          })),engine.name()+" width "+width);
      };
      for (const metric of ["rate","fun","multi","meanTurns","medianMs","p95Ms","opening"]) {
        await p.selectOption("#metric",metric);
        await fits();
        const all=p.locator("#tiers button");
        assert.equal(await all.count(),metric==="opening"?4:5);
        for (let i=0;i<await all.count();i++) {
          const key=Object.keys(measured)[i];
          const target=all.nth(i);
          if(touch) await target.tap(); else await target.click();
          assert.equal(await target.getAttribute("aria-pressed"),"true");
          assert.equal(await p.locator("#active").innerText(),Number(key)/1000+"k clues");
          if(metric==="rate"){
            const cells=await p.locator("#values strong").allTextContents();
            assert.deepEqual(cells,["bge-small","plan-greedy","plan-wide"].map(k=>
              measured[key].profiles[k].rate.toFixed(3)));
          }
        }
      }
      await p.locator("#clues summary").first().click();
      await p.locator("#clues summary").last().click();
      const modes = ["four", "hybrid", "standalone", "union"];
      for (const name of screen.diagnostic.names) {
        await p.selectOption("#cluePartner", name);
        const { profiles, comparisons } = screen.games[name];
        for (const metric of ["multi", "early", "meanTurns", "rate"]) {
          await p.selectOption("#clueMetric", metric);
          await fits();
          const format = x => ["multi","early"].includes(metric)
            ? (x*100).toFixed(1)+"%" : x.toFixed(metric === "rate" ? 3 : 2);
          assert.deepEqual(await p.locator("#clueResults b").allTextContents(),
            modes.map(key=>format(profiles[key][metric])));
          assert.deepEqual(await p.locator("#clueResults strong").allTextContents(),
            modes.map(key=>String(profiles[key].vet)));
        }
        const diff = comparisons["hybrid-four"].deltas.correctCardsPerTurn;
        const cell = p.locator("#clueDiffs tr").nth(1).locator("td").first();
        assert.equal(await cell.innerText(),diff.estimate.toFixed(4).replace("-","−"));
        assert.equal(await p.locator("#clueDiffs tr").count(),4);
      }
      for (const metric of ["firstAgreement","multi","avoid","recall"]) {
        await p.selectOption("#peopleMetric",metric);
        await fits();
        assert.equal(await p.locator("#people .row").count(),8);
      }
      assert.equal(await p.locator("#people .row b").last().innerText(),"75.14%");
      for (const [metric,value] of Object.entries({goals:"0.858",neutral:"13.22%",black:"2.91%",planned:"1.024"})) {
        await p.selectOption("#stopMetric",metric);
        await fits();
        assert.equal(await p.locator("#stops .row b").nth(2).innerText(),value);
      }
      assert.equal(await p.locator("#fallback").innerText(),"74.82%");
      const toggle=p.locator("#decisions .trial summary");
      await toggle.click();
      for (const [clue,answer] of Object.entries({apple:"PIE",orbit:"SATELLITE",bat:"PITCH",royal:"CROWN"})) {
        await p.selectOption("#trialClue",clue);
        assert.equal(await p.locator("#trialResponse div").count(),0);
        const cards=p.locator("#trialWords button");
        if(touch) await cards.last().tap(); else await cards.first().click();
        await fits();
        assert.equal(await p.locator("#trialWords [aria-pressed=true]").count(),1);
        assert.equal(await p.locator("#trialResponse span").last().innerText(),answer+" → pass");
      }
      await toggle.click();
      assert.equal(await p.locator("#transfer tr").count(),3);
      assert.deepEqual(await p.locator("#transfer tr").nth(1).locator("td").allTextContents(),["63.6%","65.6%","67.6%"]);
      assert.equal(await p.locator("#duels .row").count(),5);
      await p.selectOption("#role","guess");
      await fits();
      assert.deepEqual(await p.locator("#duels b").allTextContents(),["47.27%","32.23%"]);
      await p.selectOption("#role","owner");
      assert.equal(await p.locator("#duels .row").count(),5);
      assert.deepEqual(errors,[]);
      console.log(engine.name(),width,"7 metrics, all tiers, 3 clue partners, 4 human and 4 decision measures OK");
      await ctx.close();
    }
  } finally {await b.close();}
}
