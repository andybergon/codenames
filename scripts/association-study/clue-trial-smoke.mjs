// End-to-end local trial checks. Synthetic responses are not participant data.
import assert from "node:assert/strict";
import { readFileSync,writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync,spawnSync } from "node:child_process";
import { chromium,webkit } from "playwright";
import { createClueTrial } from "./clue-trial.mjs";
import "./clue-trial-state-smoke.mjs";

const trial=createClueTrial();
const folder=".cache/strategy-study/clue-trial/";
const program="scripts/association-study/build-clue-trial.mjs";
const url=pathToFileURL(resolve(folder+"compare.html")).href;
const read=file=>JSON.parse(readFileSync(file,"utf8"));
const meta=read(folder+"manifest.json");
for(const engine of [chromium,webkit]){
  const browser=await engine.launch();
  try{
    for(const [width,height] of [[320,568],[360,800],[390,844],[768,1024],[1280,820]]){
      const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<450,
        colorScheme:width===360||width===768?"dark":"light",acceptDownloads:true});
      const p=await ctx.newPage(),errors=[];
      p.setDefaultTimeout(5000);
      p.on("pageerror",error=>errors.push(String(error)));
      p.on("request",r=>{if(/^https?:/u.test(r.url()))errors.push(r.url());});
      await ctx.route(/^https?:/u,route=>route.abort());
      await p.goto(url);
      await ctx.setOffline(true);
      // Playwright's WebKit offline flag blocks even file:// navigation.
      // Keep the HTTP(S) abort route, request check and CSP throughout.
      const reload=async()=>{
        if(engine===webkit) await ctx.setOffline(false);
        try{await p.reload();}
        finally{if(engine===webkit) await ctx.setOffline(true);}
      };
      const get=id=>p.locator("#"+id);
      const press=async target=>width<450?target.tap():target.click();
      const tap=async id=>press(get(id));
      const cards=p.locator("#grid button"),cue=get("cue");
      const fits=async()=>{
        const fails=await p.evaluate(()=>{
          const out=[];
          for(const el of document.querySelectorAll("button,input,summary,th,td,#grid")){
            if(!el.getClientRects().length) continue;
            const r=el.getBoundingClientRect();
            const interactive=el.matches("button,input,summary");
            if(r.left<0 || r.right>innerWidth || el.scrollWidth>el.clientWidth+1 ||
              (interactive&&(r.height<44||r.width<44))) out.push([el.id||el.textContent,r.width,r.height]);
          }
          if(document.documentElement.scrollWidth>innerWidth) out.push("page");
          return out;
        });
        assert.deepEqual(fails,[],engine.name()+" width "+width+" "+JSON.stringify(fails));
      };
      const save=async tag=>p.screenshot({path:folder+tag+"-"+engine.name()+"-"+width+".png",fullPage:true});
      await fits();
      assert.equal(await cards.count(),9);
      if(width===360 || width===390){
        const box=await get("next").boundingBox();
        assert.ok(box.y>height/2 && box.y+box.height<=height,"Primary action in lower half of phone screen");
      }
      assert.ok(await get("results").isHidden());
      assert.ok(await get("next").isDisabled());
      if(width===390||width===360||width===1280)await save("start");
      await cards.first().focus();
      await p.keyboard.press("Space");
      assert.equal(await cards.first().getAttribute("aria-pressed"),"true");
      assert.equal(await get("number").innerText(),"1");
      await cue.fill("two words");
      await tap("next");
      assert.match(await get("error").innerText(),/single English/u);
      await cue.fill(await cards.first().innerText());
      await tap("score");
      assert.match(await get("error").innerText(),/overlaps/u);
      await cue.fill("zzoutsideword");
      await tap("next");
      assert.match(await get("error").innerText(),/Outside/u);
      await tap("score");
      assert.ok(await get("results").isHidden());
      await tap("score");
      assert.match(await get("subhead").innerText(),/0 scored · 1 outside/u);
      assert.ok(await get("stats").isHidden());
      await tap("resetStart"); await tap("cancel");
      assert.ok(await get("reset").isHidden());
      await tap("resetStart"); await tap("restart");
      await press(cards.nth(1));
      await cue.fill("night");
      await tap("score");
      assert.ok(await get("stats").isVisible());
      await fits();
      assert.match(await get("counter").innerText(),/1 of 12/u);
      await tap("resetStart");await tap("restart");
      const responses=[];
      for(let i=0;i<12;i++){
        await fits();
        assert.equal(await get("counter").innerText(),"Board "+(i+1)+" of 12");
        const selected=[];
        if(i===2){
          await press(cards.last());await cue.fill("rose");await tap("back");
          assert.equal(await get("number").innerText(),"2");
          await tap("next");
          assert.equal(await cue.inputValue(),"rose");
          assert.equal(await get("number").innerText(),"1");
          await tap("skip");
          assert.equal(await get("number").innerText(),"0");
        }
        if(i===9){ responses.push(null);await tap("skip");continue; }
        const n=i%9+1;
        for(let j=0;j<n;j++){
          selected.push(await cards.nth(j).innerText());
          await press(cards.nth(j));
        }
        const clue=i===10?"zzoutsideword":await p.evaluate(i=>{
          const examples=["parcel","magic","beach","ice","mountain","garden","metal","king","winter","shop","stone","bird"];
          return examples.slice(i).concat(examples).find(c=>index.has(c)&&!illegal(i,c));
        },i);
        responses.push({targets:selected,clue});
        await cue.fill(clue.toUpperCase());
        assert.ok(await get("results").isHidden());
        if(i===1 && width===390) await save("selected");
        await tap("next");
        if(i===10)await tap("next");
        if(i===4 && (await get("privacy").innerText()).startsWith("Saved"))await reload();
      }
      assert.ok(await get("results").isVisible());
      await fits();
      assert.equal(await get("subhead").innerText(),"10 scored · 1 outside the bank · 1 skipped");
      assert.equal(await p.locator("#recap section").count(),12);
      const context=p.locator("#recap details").first();
      await press(context.locator("summary"));
      assert.equal(await context.locator("p").count(),4);
      assert.ok((await context.locator("p").first().innerText()).includes(responses[0].targets[0]));
      await fits();
      await press(context.locator("summary"));
      if((await get("privacy").innerText()).startsWith("Saved")){
        await reload();assert.ok(await get("results").isVisible());
      }
      const download=p.waitForEvent("download");
      await tap("download");
      const file=folder+"synthetic-"+engine.name()+"-"+width+".json";
      await (await download).saveAs(file);
      assert.deepEqual(read(file),{version:meta.version,answers:responses});
      const report=JSON.parse(execFileSync(process.execPath,[program,"--score",file]));
      assert.equal(report.covered,10);
      assert.equal(report.submitted,responses.length);
      for(const [col,method] of trial.policies.entries()){
        const a=report[method];
        const shown=await p.locator("#measures td:nth-child("+(col+2)+")").allTextContents();
        assert.deepEqual(shown,[a.found+" / "+report.targets,...[a.friendly,a.enemy,a.neutral,a.assassin,a.pass].map(String),
          (a.recall*100).toFixed(1)+"%"]);
      }
      if(width===390 || width===360 || width===1280)await save("results");
      if(width===320&&engine===chromium) {
        const invalid=folder+"synthetic-invalid.json";
        for(const payload of [{version:"old",answers:responses},
          {version:meta.version,answers:[{targets:["NONEXISTENT"],clue:"parcel"}]},
          {version:meta.version,answers:[{targets:responses[0].targets,clue:responses[0].targets[0].toLowerCase()}]},
          {version:meta.version,answers:responses.concat(null)}]){
          writeFileSync(invalid,JSON.stringify(payload),{mode:0o600});
          assert.notEqual(spawnSync(process.execPath,[program,"--score",invalid]).status,0);
        }
      }
      assert.deepEqual(errors,[]);
      console.log(engine.name(),width,"paired scores, offline, storage, early finish and export passed");
      await ctx.close();
    }
  }finally{await browser.close();}
}
