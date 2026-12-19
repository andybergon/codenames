// Compare a specialist only to paired controls and report routing failures.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { stableFingerprint } from "../benchmark-configuration.mjs";
import { batch, check, contrast, contest } from "./summarize-strategies.mjs";

const out = "docs/evaluations/association-study/";
const read = file=>JSON.parse(readFileSync(out+file+".json","utf8"));
const save = (name,data)=>writeFileSync(out+name+".json",JSON.stringify(data,null,2)+"\n");
const plan = read("partner-protocol");
const fingerprint = stableFingerprint(plan);
const pairs = (keys,cb)=>Object.fromEntries(keys.map(k=>[k,cb(k)]));
const baseline="bge-small";
function game(stage,owner,mode,listener="same") {
  const b = batch(owner,listener,plan.ranges[stage],true,{plan,mode});
  if (owner!==baseline) {
    const key=b.common.spymaster.clueReranker;
    assert.equal(key.search,"known-partner-prefix-v1");
    assert.equal(b.profile.rescues,0);
    // Exact deterministic forecasts are not calibrated Vet probabilities.
    delete b.profile.meanWorstVet;
    delete b.profile.maxWorstVet;
  }
  return b;
}
function screen() {
  const keys = [baseline,...Object.keys(plan.candidates)];
  const arms = pairs(plan.modes,m=>pairs(keys,o=>game("screen",o,m)));
  const scores = pairs(keys,owner=>{
    const cells = pairs(plan.modes,mode=>{
      const current = arms[mode][owner];
      check(arms[mode][baseline],current);
      return current.profile;
    });
    const data = Object.values(cells);
    const ok = data.every(c=>!c.stalled && !c.fallback && c.vet<=1 &&
      c.neutral+c.wrong<=5 && c.multi>=.65);
    const turns = data.reduce((sum,c)=>sum+c.turns,0);
    const rate = data.reduce((sum,c)=>sum+c.rate,0);
    return {qualified:ok,turns,rate,cells};
  });
  const eligible = Object.keys(plan.candidates).filter(k=>scores[k].qualified);
  const choice = eligible.sort((a,b)=>scores[a].turns-scores[b].turns ||
     scores[b].rate-scores[a].rate || a.localeCompare(b))[0] ?? null;
  save("partner-screen",{protocol:fingerprint,range:plan.ranges.screen,choice,scores});
  console.log("Selected",choice);
}

function delta(a,b) {
  const diff = contrast(a,b);
  return {effects:pairs(Object.keys(diff.metrics),k=>diff.metrics[k].delta),
    safety:diff.safety,gates:diff.gates};
}

function final() {
  const screen = read("partner-screen");
  assert.equal(screen.protocol,fingerprint);
  const owner=screen.choice;
  assert.ok(screen.scores[owner].qualified);
  const catalog = [...new Set([baseline,owner,"plan-greedy","plan-cover"])];
  const comparison = pairs(plan.modes,mode=>{
    const candidates = pairs(catalog,o=>game("confirmation",o,mode));
    return {cells:pairs(catalog,k=>candidates[k].profile),selected:delta(candidates[baseline],candidates[owner]),
      coverVsGreedy:delta(candidates["plan-greedy"],candidates["plan-cover"])};
  });
  const stress = pairs(["noisy","matched"],mode=>{
    const listener = mode==="noisy" ? "same" : "cohere-v4";
    const a=game("stress",baseline,mode,listener),b=game("stress",owner,mode,listener);
    return {listener,baseline:a.profile,selected:b.profile,comparison:delta(a,b)};
  });
  const duel = contest("same",{plan,mode:"fresh",owner});
  const primary = comparison.fresh.selected;
  const passed = primary.safety && primary.effects.correctCardsPerTurn.lower>0 &&
                 primary.effects.meanTurnsPerGame.upper<0;
  save("partner-games",{protocol:fingerprint,owner,passed,ranges:plan.ranges,
    bootstrap:{iterations:10000,seed:"treats-20261219-owners",duelSeed:19122026},
    comparison,duel,stress});
  console.log(owner,passed,primary.effects.correctCardsPerTurn,primary.effects.meanTurnsPerGame,duel.winRate);
}
if (process.argv[2]==="screen") screen();
else if (process.argv[2]==="final") final();
else throw Error("Choose screen or final");
