// Real browser E5 with pinned local bytes. No external traffic or bot mocks.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { resolve, basename } from "node:path";
import { createHash } from "node:crypto";
import { chromium } from "playwright";
import { BOARD_ORDER, createGeneratedBoardState } from "../../src/board-share.js";
import { ITALIAN_MODEL_OPTION } from "../../src/model-lab.js";
import { ITALIAN_CHECKS } from "../../src/italian-associations.js";
import { ITALIAN_DOTS } from "../../src/generated/italian-dots.js";
import { createPlayGame } from "../../src/play/game-state.js";
import { encodePlayGame } from "../../src/play/game-share.js";

const origin = new URL(process.argv[2] ?? "http://127.0.0.1:3535");
assert.ok(["localhost", "127.0.0.1"].includes(origin.hostname));
const model = ITALIAN_MODEL_OPTION;
const files = resolve(".cache/huggingface",model.model,model.revision);
const output = resolve(".cache/treats-language/browser");
await mkdir(output,{recursive:true});
const manifest = JSON.parse(await readFile("public/data/model-lab/it/multilingual-e5-small/manifest.json"));
const hash = data => createHash("sha256").update(data).digest("hex");
const modelData=await readFile(resolve(files,"onnx/model_quantized.onnx"));
assert.equal(hash(modelData),manifest.modelSha256);
const modelUrl="https://huggingface.co/"+model.model+"/resolve/"+model.revision+"/onnx/model_quantized.onnx";

// Chromium's DevTools pipe rejects a single fulfillment over 100 MiB. Fill
// the same Cache API entry Transformers.js reads using smaller binary parts.
async function seedModelCache(page) {
  const size=8*1024*1024;
  await page.route(origin.href+"__model/*",route=>{
    const part=basename(route.request().url());
    if(part==="blank") return route.fulfill({contentType:"text/html",body:"<!doctype html>"});
    const offset=Number(part)*size;
    return route.fulfill({body:modelData.subarray(offset,offset+size),contentType:"application/octet-stream"});
  });
  await page.goto(origin.href+"__model/blank");
  await page.evaluate(async ({parts,modelUrl})=>{
    const blobs=[];
    for(let i=0;i<parts;i++) blobs.push(await (await fetch("/__model/"+i)).blob());
    const cache=await caches.open("transformers-cache");
    const modelBlob=new Blob(blobs,{type:"application/octet-stream"});
    await cache.put(modelUrl,new Response(modelBlob,{headers:{"content-length":String(modelBlob.size)}}));
  },{parts:Math.ceil(modelData.length/size),modelUrl});
}

function fixedGame(mode) {
  const botOwner = mode==="owner" || mode==="pair";
  const data=Buffer.alloc(8);
  data.write("CODE");
  data.writeUInt32BE(botOwner ? 50501 : 26101,4);
  const seed=data.toString("base64url");
  const {cards,randomLayoutOrder:order}=createGeneratedBoardState(seed,BOARD_ORDER.RANDOM,"extended","it");
  if (botOwner) {
    cards.sort((a,b)=>order.indexOf(a.layoutId)-order.indexOf(b.layoutId));
  } else {
    // A deliberately constructed diagnostic. E5 alone favors SPIAGGIA.
    cards.find(card=>card.team==="friendly").word="OMBRELLO";
    cards.find(card=>card.team==="enemy").word="SPIAGGIA";
  }
  return encodePlayGame(createPlayGame({
    language:"it",seed,cards,wordSet:"extended",
    humanSeat:{side:mode==="pair"?"red":"blue",role:botOwner?"operative":"spymaster"},
    botSettings:mode==="legacy"?{candidateCount:3000}:undefined,
  }));
}

async function localOnly(page, requests, errors) {
  page.setDefaultTimeout(45000);
  page.on("pageerror",error=>errors.push(error.message));
  page.on("crash",()=>errors.push("Chromium page crashed"));
  page.on("console",message=>{
    if(message.type()==="error") console.error(message.text().slice(0,240));
  });
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url());
    const path=decodeURIComponent(url.pathname);
    if(url.origin===origin.origin) {
      if(path.includes("/model-lab/it/")) requests.push(basename(path));
      if(path.includes("/api/")) {
        assert.doesNotMatch(path,/play-(partner|inference)|explain-recommendations/);
        return route.fulfill({status:404,body:""});
      }
      return route.continue();
    }
    const headers={"access-control-allow-origin":"*","cross-origin-resource-policy":"cross-origin"};
    if(url.hostname==="huggingface.co" && path.startsWith("/"+model.model+"/resolve/"+model.revision+"/")) {
      const file=path.split(model.revision+"/")[1];
      if(file.endsWith(".onnx")) {
        errors.push("Expected E5 in Cache API");
        return route.abort();
      }
      assert.ok(["config.json","tokenizer.json","tokenizer_config.json"].includes(file));
      requests.push(basename(file));
      return route.fulfill({path:resolve(files,file),headers});
    }
    if(url.hostname==="cdn.jsdelivr.net" && /^ort-wasm-[-.a-z0-9]+\.(mjs|wasm)$/.test(basename(path))) {
      return route.fulfill({path:resolve("node_modules/onnxruntime-web/dist",basename(path)),headers,
        contentType:path.endsWith(".wasm")?"application/wasm":"text/javascript"});
    }
    if(path.endsWith(".wasm") || path.endsWith(".onnx")) errors.push("Unknown inference asset "+path);
    return route.abort("blockedbyclient");
  });
}

const browser=await chromium.launch({headless:true});
const sessionKey="codenames-play-session-v1";
async function exercise(mode,width,height) {
  const page=await browser.newPage({viewport:{width,height},locale:"it-IT",serviceWorkers:"block"});
  const requests=[], errors=[];
  let observed;
  await localOnly(page, requests, errors);
  // Merely downloading checks cannot prove the accelerated scorer ran.
  // Count successful construction of this exact module, leaving the actual
  // browser constructor, model, scoring and responses intact.
  await page.addInitScript(encoded => {
    const bytes=Uint8Array.from(atob(encoded), c=>c.charCodeAt(0));
    const modules = new WeakSet();
    window.italianInstances=0;
    WebAssembly.Module=new Proxy(WebAssembly.Module,{
      construct(target,args) {
        const module=Reflect.construct(target,args);
        const data=args[0];
        if(data.length===bytes.length && bytes.every((v,i)=>v===data[i])) modules.add(module);
        return module;
      },
    });
    WebAssembly.Instance=new Proxy(WebAssembly.Instance,{
      construct(target,args) {
        const instance=Reflect.construct(target,args);
        if(modules.has(args[0])) window.italianInstances++;
        return instance;
      },
    });
  }, ITALIAN_DOTS);
  const click=selector=>page.locator(selector).click();
  const screenshot=async suffix=>page.screenshot({path:resolve(output,mode+"-"+suffix+".png"),fullPage:true});
  try {
    await seedModelCache(page);
    if(mode==="train") {
      await page.goto(new URL("/?mode=train",origin).href);
      await click('[data-language-value="it"]');
      await page.locator(".suggestion-table .explain-recommendation-button").first().waitFor();
      observed=await page.locator("#analysis-status").innerText();
      const suggestions=page.locator(".suggestion-table tbody");
      const before=await suggestions.allTextContents();
      assert.ok(before.length > 0);
      await page.locator('#board-grid .word-card[data-team="friendly"] .complete-card').first().click();
      await page.locator(".suggestion-table .explain-recommendation-button").first().waitFor();
      await click("#board-grid .restore-card");
      await page.locator(".suggestion-table .explain-recommendation-button").first().waitFor();
      assert.deepEqual(await suggestions.allTextContents(),before);
      assert.equal(requests.filter(name=>name.startsWith("clues-")).length,3);
    } else {
      const code=fixedGame(mode);
      await page.goto(new URL("/?mode=play&g="+encodeURIComponent(code),origin).href);
      await page.locator("#play-board-grid .play-card").first().waitFor();
      if(mode==="owner" || mode==="pair") {
        await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.history
          .some(event=>event.type==="clue-given"),sessionKey);
        const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),sessionKey);
        const opening=saved.history.find(e=>e.type==="clue-given");
        observed=[opening.clue, opening.number, opening.intendedLayoutIds];
        assert.deepEqual(observed,mode==="owner"?["MERCANTILE",2,[7,5]]:["PAGLIACCIO",3,[3,4,2]]);
        assert.equal(requests.filter(name=>name.startsWith("clues-")).length,3);
      } else {
        await page.locator("#play-clue-form").waitFor();
        assert.deepEqual(requests,[],"No inference before a human asks for it");
        if(mode==="hints" || mode==="legacy") {
          await click("#toggle-play-suggestions");
          await page.locator(".play-suggestion").first().waitFor();
          await click("#toggle-play-suggestions");
          await click("#toggle-play-suggestions");
          observed=await page.locator(".play-suggestion strong").allTextContents();
          assert.ok(await page.locator(".play-suggestion").count()>0);
          assert.equal(requests.filter(name=>name.startsWith("clues-")).length,mode==="legacy"?1:3);
        } else {
          await page.locator("#play-clue-input").fill("pioggia");
          await page.locator("#play-clue-number").selectOption("1");
          assert.deepEqual(requests,[]);
          await click('#play-clue-form button[type="submit"]');
          await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.cards?.some(card=>card.done),sessionKey);
          const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),sessionKey);
          observed=saved.cards.find(c=>c.done)?.word;
          assert.equal(observed,"OMBRELLO");
          assert.equal(requests.filter(name=>name.startsWith("clues-")).length,0);
        }
      }
    }
    assert.equal(await page.locator("html").getAttribute("lang"),"it");
    assert.equal(requests.filter(n=>n===manifest.associations.file).length,1);
    assert.equal(requests.filter(n=>n===manifest.owners.file).length,["typed","legacy"].includes(mode)?0:1);
    assert.equal(requests.filter(n=>n===ITALIAN_CHECKS.file).length,["typed","legacy"].includes(mode)?0:1);
    assert.equal(await page.evaluate(()=>window.italianInstances),["typed","legacy"].includes(mode)?0:1);
    assert.ok(requests.includes("tokenizer.json"));
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
    assert.ok(overflow<=1,"page overflow "+overflow);
    assert.deepEqual(errors,[]);
    await screenshot(String(width));
    if (mode === "typed") {
      const history = page.locator("#play-history-list");
      assert.match(await history.innerText(), /PIOGGIA[\s\S]*OMBRELLO/i);
      await history.screenshot({path:resolve(output,"typed-history.png")});
    }
    console.log(JSON.stringify({mode,width,observed,requests,overflow}));
  } catch (e) {
    console.error({mode,requests,errors});
    if(!page.isClosed()) await screenshot("error").catch(()=>{});
    throw e;
  } finally { if(browser.isConnected()) await page.context().close(); }
}
try {
  if (process.argv[3] === "timing") {
    const { measure } = await import("./precompute/hints.mjs");
    await measure({ browser, origin, localOnly, seedModelCache });
  }
  for(const [name,w,h] of [["typed",390,844],["hints",1440,900],["legacy",768,1024],
    ["owner",360,800],["pair",390,844],["train",1280,900]]) {
    if (!process.argv[3] || name===process.argv[3]) await exercise(name,w,h);
  }
} finally { await browser.close(); }
