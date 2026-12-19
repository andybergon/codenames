// Run file-only checks against Chromium and WebKit. Simulated viewports.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { chromium, webkit } from "playwright";

const dir=".cache/strategy-study/partner/";
const url=pathToFileURL(resolve(dir+"compare.html")).href;
const {known}=JSON.parse(readFileSync(dir+"practice-expected.json","utf8"));
for (const engine of [chromium,webkit]) {
  const browser=await engine.launch({headless:true});
  try {
    for (const [width,height] of [[390,844],[320,568],[360,800],[768,1024],[1280,820]]) {
      const touch=width<400;
      const ctx=await browser.newContext({hasTouch:touch,viewport:{width,height},
        colorScheme:width===360?"dark":"light",offline:engine===chromium});
      // WebKit's simulated airplane mode prevents even file:// navigation.
      // Prevent and report every remote request, including during startup.
      await ctx.route(/^https?:/u,r=>r.abort());
      const page=await ctx.newPage();
      const errors=[];
      page.on("pageerror",e=>errors.push(String(e)));
      page.on("console",m=>{if (m.type()==="error") errors.push(m.text().slice(0,200));});
      page.on("request",r=>{if (/^https?:/u.test(r.url())) errors.push(r.url());});
      const tap=q=>touch?page.locator(q).tap():page.locator(q).click();
      const fits=async()=>{
        const facts=await page.evaluate(()=>({
          fits:document.documentElement.scrollWidth<=innerWidth,
          targets:Array.from(document.querySelectorAll("button,input,textarea,select,summary"))
            .filter(x=>x.offsetWidth>0).every(x=>x.offsetHeight>=44&&x.offsetWidth>=44),
        }));
        assert.deepEqual(facts,{fits:true,targets:true});
      };
      const ready=async()=>{
        await page.waitForFunction(()=>!document.querySelector("#result").hidden||
          document.querySelector("#error").textContent.length>0,null,{timeout:20000});
        assert.equal(await page.textContent("#error"),"");
        assert.deepEqual(errors,[]);
        await fits();
      };
      const verify=async index=>{
        await ready();
        const choices=await page.locator("#output section").evaluateAll(nodes=>nodes.map(el=>({
          clue:el.querySelector(".pick").firstChild.nodeValue.trim(),
          number:Number(el.querySelector(".pick span").textContent),
          targets:el.querySelector(".cards").textContent.split(" · "),
        })));
        const expected=known[index];
        assert.deepEqual(choices,[expected.current,expected.greedy.turns[0],expected.plan.turns[0]]);
        await tap("#explain summary");
        await fits();
        assert.deepEqual(await page.locator("#routes ol").evaluateAll(els=>els.map(e=>e.childElementCount)),
          [expected.greedy.turns.length,expected.plan.turns.length]);
        await tap("#explain summary");
      };
      try {
        await page.goto(url);
        await ctx.setOffline(true);
        await verify(0);
        if (engine===chromium) {
          await page.evaluate(()=>window.scrollTo(0,0));
          await page.screenshot({path:dir+"practice-"+width+".png",fullPage:true});
        }
        await tap("[data-hand='1']");
        await verify(1);
        await page.selectOption("#bank","3000");
        await ready();
        if (width===390||width===1280) {
          for (const n of ["10000","20000","30000"]) {
            await page.selectOption("#bank",n);
            await ready();
          }
        }
        await tap("[data-hand=random]");
        await ready();
        await tap("#edit summary");
        await fits();
        for(const [role,value] of [["friendly","Moon, Satellite"],["enemy","Ship, Ring"],
                                  ["neutral","Mouse, Star"],["assassin","Moon"]])
          await page.fill("#"+role,value);
        await tap("#run");
        await page.locator("#error").waitFor({state:"visible"});
        assert.match(await page.textContent("#error"),/duplicate/u);
        await page.fill("#assassin","NOT A CARD");
        await tap("#run");
        await page.locator("#error").waitFor({state:"visible"});
        assert.match(await page.textContent("#error"),/Outside/u);
        await page.fill("#assassin","Spider");
        await page.locator("#run").focus();
        await page.keyboard.press("Enter");
        await ready();
        assert.equal(await page.textContent("#hand"),"MOON · SATELLITE");
        await tap("#method summary");
        await fits();
        assert.deepEqual(errors,[]);
        console.log(engine.name(),width,"openings, continuations, edits, size and offline checks passed");
      } catch (e) {
        console.error(engine.name(),width,errors,await page.locator("#status").allTextContents().catch(()=>[]));
        throw e;
      } finally {await ctx.close();}
    }
  } finally {await browser.close();}
}
