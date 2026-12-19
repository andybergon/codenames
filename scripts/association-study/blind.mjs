// Two independent forms for a future tuning round. Never submit to live calibration.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const cache = ".cache/treats-study";
const folder = cache + "/blind";
mkdirSync(folder,{recursive:true});
const hash = data => createHash("sha256").update(data).digest("hex");
const forms = [[],[]];
const key = {role:"tuning",sources:{},answers:{}};
function load(model, offset) {
  const name = model+"-"+offset;
  const bytes = readFileSync(cache+"/"+name+".json");
  const report = JSON.parse(bytes);
  key.sources[name] = {sha256:hash(bytes), fingerprint:report.configurationFingerprint};
  return report.policies.hybrid.gameResults;
}
const pairs = [];
for (const offset of [20,44]) {
  const baseline = load("base",offset);
  const candidate = load("blend",offset);
  baseline.forEach((g,i)=>{
    const other = candidate[i];
    assert.equal(g.seed,other.seed);
    const turns = [g,other].map(game=>game.calibrationTurns[0]);
    assert.deepEqual(turns[0].words,turns[1].words);
    if (turns[0].clue !== turns[1].clue && turns[0].number === turns[1].number) {
      pairs.push({board:g.board,turns,order:hash("treats-20261219-"+g.seed)});
    }
  });
}
pairs.sort((a,b)=>a.order.localeCompare(b.order));
const count = Math.min(24,2*Math.floor(pairs.length/2));
assert.ok(count>0);
for (const [i,{board,turns}] of pairs.slice(0,count).entries()) {
  turns.forEach(({clue,number,words,intendedLayoutIds},j)=>{
    const id = hash(board+"-"+clue).slice(0,12);
    forms[(i+j)%2].push({id,clue,number,words:words.map(x=>x.word)});
    key.answers[id] = {board,owner:j?"blend":"base",roles:words.map(x=>x.team),
      targets:words.filter(w=>intendedLayoutIds.includes(w.layoutId)).map(w=>w.word)};
  });
}
assert.equal(Object.keys(key.answers).length,count*2);
for (const [i,form] of forms.entries()) {
  assert.equal(new Set(form.map(x=>key.answers[x.id].board)).size,count);
  assert.equal(form.filter(x=>key.answers[x.id].owner==="base").length,count/2);
  form.sort((a,b)=>a.id.localeCompare(b.id));
  writeFileSync(folder+"/form-"+(i?"B":"A")+".json",JSON.stringify(form,null,2));
}
writeFileSync(folder+"/answer-key.json",JSON.stringify(key,null,2));
console.log(pairs.length,"same-count disagreements,",count,"boards per form");
