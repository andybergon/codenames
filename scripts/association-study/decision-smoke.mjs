// The browser uses base64 pages. Check alignment for all three possible byte
// offsets, the short final page, long words and both pass and pick branches.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium,webkit } from "playwright";
import { createDecisionReader } from "./decision-reader.mjs";

const dir=".cache/strategy-study/mobile/"+(process.argv.includes("--norms")?"norms/":"");
const read=name=>JSON.parse(readFileSync(dir+name+".json"));
const dictionary=read("lookup");
const bank=readFileSync(dir+"decision.bin");
const reference=createDecisionReader(dictionary,
  i=>bank.subarray(i*400,(i+1)*400),read("decision").thresholds);
const url=pathToFileURL(resolve(dir+"decide.html")).href;
const inputs=[0,1,2,94,95,96,97,29997,29998,29999].map((id,j)=>({
  clue:dictionary.clues[id],number:j%3+1,words:dictionary.cards.slice(j*15,j*15+25)}));
for(const n of [0,1,2]){
  const words=dictionary.cards.slice(0,25);
  const clue=dictionary.clues.find(c=>reference({clue:c,number:2,words}).attempts===n);
  assert.ok(clue);
  inputs.push({clue,words,number:2});
}
for(const engine of [chromium,webkit]){
  const browser=await engine.launch({headless:true});
  try {
    for(const [width,height] of [[390,844],[320,568],[360,800],[768,1024],[1280,820]]){
      const touch=width<400;
      const ctx=await browser.newContext({hasTouch:touch,viewport:{width,height},
        colorScheme:width===360?"dark":"light"});
      await ctx.route(/^https?:/u,r=>r.abort());
      const p=await ctx.newPage(),errors=[];
      p.on("pageerror",e=>errors.push(String(e)));
      p.on("request",r=>{if(/^https?:/u.test(r.url()))errors.push(r.url());});
      const tap=q=>touch?p.locator(q).tap():p.locator(q).click();
      const fits=async()=>{
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
          [...document.querySelectorAll("button,input,textarea,select,summary")].every(e=>{
            const {left,right,height,width}=e.getBoundingClientRect();
            return !width||left>=0 && right<=innerWidth && height>=44 && width>=44;
          })),engine.name()+" width "+width);
      };
      const verify=async()=>{
        const state=await p.evaluate(()=>({
          clue:document.getElementById("cue").value,number:Number(document.getElementById("count").value),
          words:document.getElementById("words").value.split(/[,\n]+/u).map(w=>w.trim().toUpperCase())}));
        const {ranking,attempts}=reference(state);
        assert.equal(await p.textContent("#error"),"");
        assert.ok(await p.locator("#result").isVisible());
        assert.deepEqual(await p.locator("#plan strong").allTextContents(),ranking.map(i=>state.words[i]));
        assert.equal(await p.locator("#plan li:not(.hold)").count(),attempts);
        assert.equal(await p.textContent("#action"),attempts?"Start with "+state.words[ranking[0]]:"Pass this turn");
        await fits();
      };
      await p.goto(url);
      await ctx.setOffline(true);
      await verify();
      if(engine===webkit&&touch) await p.screenshot({path:dir+"decision-"+width+".png",fullPage:true});
      for (const trial of ["orbit","bat","royal"]){
        await tap("[data-sample="+trial+"]");
        await verify();
      }
      await tap("#shuffle");
      await verify();
      await p.selectOption("#count","9");
      await tap("#compare");
      await verify();
      for(const row of width===390?inputs:inputs.slice(-3)) {
        await p.fill("#cue",row.clue);
        await p.fill("#words",row.words.join(", "));
        await p.selectOption("#count",String(row.number));
        assert.equal(await p.locator("#result").isVisible(),false);
        await p.press("#cue","Enter");
        await verify();
      }
      await tap("#tips summary");
      await tap("#notes summary");
      await fits();
      for(const [clue,words,pattern] of [
        ["apple","DOG, dog",/duplicate/u], ["missing-clue","PIE, KIWI",/bank/u],
        ["apple","NASA123, DOG",/Core/u], ["apple","PIE",/count/u],
        ["apple",dictionary.cards.slice(0,26).join(","),/25/u]]){
        await p.fill("#cue",clue);
        await p.fill("#words",words);
        await tap("#compare");
        assert.match(await p.textContent("#error"),pattern);
        assert.ok(await p.locator("#result").isHidden());
      }
      assert.deepEqual(errors,[]);
      console.log(engine.name(),width,"public inputs, planned picks, pass, validation and offline checks passed");
      await ctx.close();
    }
  } finally {await browser.close();}
}
