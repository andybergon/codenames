// Test only the private file. The two tables stay on this machine.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { chromium, webkit } from "playwright";
import { createMobileReader } from "./mobile-reader.mjs";

const dir = ".cache/strategy-study/mobile/";
const index = JSON.parse(readFileSync(dir+"lookup.json"));
const pageUrl = pathToFileURL(resolve(dir+"compare.html")).href;
const privateRows = ["direct","mobile"].map(key=>{
  const table = readFileSync(dir+key+".bin");
  return createMobileReader(index,i=>table.subarray(450*i,450*i+450));
});
for (const engine of [chromium,webkit]) {
  const browser = await engine.launch({headless:true});
  try {
    for (const [width,height] of [[320,568],[360,800],[390,844],[768,1024],[1280,820]]) {
      const touch=width<400;
      const ctx=await browser.newContext({hasTouch:touch,viewport:{width,height},
        colorScheme:width===360?"dark":"light"});
      const page=await ctx.newPage();
      const errors=[];
      page.on("pageerror",e=>errors.push(String(e)));
      page.on("request",r=>{if (/^https?:/u.test(r.url())) errors.push(r.url());});
      const tap=target=>touch?page.locator(target).tap():page.locator(target).click();
      const fits=async()=>{
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        const tapped = await page.evaluate(()=>Array.from(document.querySelectorAll("button,input,select")).every(x=>
          x.getBoundingClientRect().height>=44 && x.getBoundingClientRect().width>=44));
        assert.ok(tapped);
      };
      const verify = async()=>{
        const fields=await page.evaluate(()=>({clue:document.querySelector("#cue").value,
          words:document.querySelector("#words").value.split(/[,\n]+/).map(x=>x.trim()).filter(Boolean),
          n:Number(document.querySelector("#count").value),
          lists:["directList","mobileList"].map(id=>[...document.getElementById(id).children].map(li=>li.lastChild.textContent))}));
        for (const [i,rank] of privateRows.entries()) {
          const order = rank({clue:fields.clue,words:fields.words});
          assert.deepEqual(fields.lists[i],order.slice(0,fields.n).map(j=>fields.words[j].toUpperCase()));
        }
        assert.equal(await page.locator("#error").textContent(),"");
        assert.ok(await page.locator("#result").isVisible());
        await fits();
      };
      await page.goto(pageUrl);
      await page.waitForSelector("#mobileList li",{timeout:5000});
      await verify();
      if (engine===webkit && (width===390 || width===360)) {
        await page.screenshot({path:dir+"demo-"+width+".png",fullPage:true});
      }
      for (const name of ["orbit","bat","royal"]) {await tap("[data-sample="+name+"]");await verify();}
      await tap("#shuffle");
      await page.selectOption("#count","9");
      await tap("#compare");
      await verify();
      const cases = [
        ["apple","LOCH NESS, SCUBA DIVER, ICE CREAM, NEW YORK",null],
        ["no_such_word","DOG, BERRY",/bank/u],
        ["apple","APPLENOTACARD, KIWI",/Core/u],
        ["apple","PIE, pie",/duplicate/u],
        ["apple","",/at least/u],
        ["apple",index.cards.slice(0,26).join(", "),/25/u],
      ];
      await page.selectOption("#count","2");
      for (const [clue,board,pattern] of cases) {
        await page.fill("#cue",clue);
        await page.fill("#words",board);
        assert.equal(await page.locator("#result").isVisible(),false);
        await tap("#compare");
        if (pattern) {
          assert.match(await page.locator("#error").textContent(),pattern);
          assert.equal(await page.locator("#result").isVisible(),false);
        } else await verify();
        await fits();
      }
      await tap("[data-sample=apple]");
      await page.fill("#cue","orbit");
      await page.press("#cue","Enter");
      await verify();
      await page.keyboard.press("Tab");
      assert.ok(await page.evaluate(()=>document.activeElement.matches(":focus-visible")));
      await tap("summary");
      await fits();
      assert.deepEqual(errors,[]);
      console.log(engine.name(),width,height,"pass");
      await ctx.close();
    }
  } finally { await browser.close(); }
}
