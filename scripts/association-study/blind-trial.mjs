// Standalone tuning forms. This experiment never reads or writes production calibration.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { BOARD_ORDER, createGeneratedBoardState } from "../../src/board-share.js";
import { LANGUAGE, WORD_SET } from "../../src/word-data.js";
import { isForbiddenClue } from "../../src/model.js";

const dir = ".cache/strategy-study/";
const folder = dir+"blind/";
const read = f=>JSON.parse(readFileSync(f,"utf8"));
const sha = data=>createHash("sha256").update(data).digest("hex");
const protocol = read("docs/evaluations/association-study/strategy-protocol.json");
const owners = [protocol.reference[0],protocol.main];
const labels = ["A","B"];
async function prepare() {
  const {baseline,choose,search} = await import("./opening-owners.mjs");
  const items = [[],[]];
  const answers = {};
  // This range is separate from simulator selection and comparison boards.
  // Match cards and order across forms. Do not select on either algorithm's clue.
  for (let i=0; i<16; i++) {
    const board = 9001+i;
    const seed = Buffer.alloc(8);
    seed.write("CODE");
    seed.writeUInt32BE(board,4);
    const game = createGeneratedBoardState(seed.toString("base64url"),BOARD_ORDER.RANDOM,
      WORD_SET.OFFICIAL,LANGUAGE.ENGLISH);
    const order = game.randomLayoutOrder;
    const quotas = i<8 ? [9,8,7] : i<12 ? [5,5,5] : [2,2,3];
    const [friendly,enemy,neutral] = quotas;
    const remaining = {friendly,enemy,neutral,assassin:1};
    const cards = game.cards.slice().sort((a,b)=>order.indexOf(a.layoutId)-order.indexOf(b.layoutId))
      .filter(c=>remaining[c.team]-- > 0);
    const words = cards.map(c=>c.word);
    assert.equal(words.length,1+friendly+enemy+neutral);
    const turns = [baseline(cards),choose(search.analyze(cards,[]))];
    for (const [j,t] of turns.entries()) {
      const id = sha("pilot-v2|"+board+"|"+j+"|"+t.clue).slice(0,16);
      const targets = t.targets.map(c=>c.word);
      assert.ok(!isForbiddenClue(t.clue,words));
      assert.ok(targets.length===t.number && targets.every(w=>cards.some(c=>w===c.word && c.team==="friendly")));
      items[(i+j)%2].push({id,clue:t.clue,number:t.number,words,order:sha("order|"+board)});
      answers[id] = {board,owner:owners[j],n:t.number,targets,
        roles:Object.fromEntries(cards.map(w=>[w.word,w.team]))};
    }
  }
  for (const rows of items) {
    rows.sort((a,b)=>a.order.localeCompare(b.order));
    for (const row of rows) delete row.order;
  }
  assert.deepEqual(items[0].map(t=>t.words),items[1].map(t=>t.words));
  const version = sha(JSON.stringify(items));
  const key = {version,role:"tuning",answers,forms:{}};
  const template = readFileSync(new URL("blind-template.html",import.meta.url),"utf8");
  mkdirSync(folder,{recursive:true});
  for (const [i,form] of labels.entries()) {
    const rows = items[i];
    key.forms[form] = rows.map(t=>t.id);
    assert.equal(new Set(rows.map(t=>key.answers[t.id].board)).size,16);
    for (const id of owners) assert.equal(rows.filter(t=>key.answers[t.id].owner===id).length,8);
    const payload = JSON.stringify({version,form,items:rows}).replaceAll("<","\\u003c");
    const html = template.replace("__FORM_DATA__",payload);
    assert.ok(!html.includes("__FORM_DATA__"));
    writeFileSync(folder+"form-"+form+".html",html);
  }
  assert.equal(Object.keys(key.answers).length,32);
  writeFileSync(folder+"answer-key.json",JSON.stringify(key,null,2)+"\n");
  console.log("Prepared two forms with 16 shared boards, natural clue numbers and a separate scoring key.");
}

function score(file) {
  const {version,form,answers} = read(file);
  const key = read(folder+"answer-key.json");
  assert.ok(version===key.version && labels.includes(form));
  assert.deepEqual(answers.map(x=>x.id),key.forms[form]);
  const counts = Object.fromEntries(owners.map(name=>[name,
    {boards:0,correct:0,intended:0,enemy:0,neutral:0,assassin:0,earlyStop:0}]));
  for (const {id,picks} of answers) {
    const t = key.answers[id];
    const c = counts[t.owner];
    assert.ok(Array.isArray(picks) && picks.length<=t.n && new Set(picks).size===picks.length);
    assert.ok(picks.every(w=>typeof w==="string" && Object.hasOwn(t.roles,w)));
    c.boards++;
    let ended = false;
    for (const word of picks) {
      const role = t.roles[word];
      if (role!=="friendly") { c[role]++; ended=true; break; }
      c.correct++;
      c.intended+=Number(t.targets.includes(word));
    }
    if (!ended && picks.length<t.n) c.earlyStop++;
  }
  console.log(JSON.stringify({version,form,role:"exploratory, one form per player",counts},null,2));
}
if (process.argv.length===2) await prepare();
else for (const file of process.argv.slice(2)) score(file);
