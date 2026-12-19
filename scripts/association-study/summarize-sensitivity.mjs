// All raw game histories remain private. Report one paired effect per control.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { stableFingerprint } from "../benchmark-configuration.mjs";
import { batch, check, contrast, contest } from "./summarize-strategies.mjs";

const out = "docs/evaluations/association-study/";
const read = file=>JSON.parse(readFileSync(file,"utf8"));
const save = (name,data)=>writeFileSync(out+name+".json",JSON.stringify(data,null,2)+"\n");
const plan = read(out+"sensitivity-protocol.json");
const fingerprint = stableFingerprint(plan);
const prefix = {protocol:fingerprint, iterations:10000, seed:"treats-20261219-owners",duelSeed:19122026};
const round = value=>Number(value.toFixed(6));
const pairs = (keys,cb)=>Object.fromEntries(keys.map(k=>[k,cb(k)]));
const records = (owners,listener,stage,mode="native")=>pairs(owners,
  owner=>batch(owner,listener,plan.ranges[stage],true,{plan,mode}));
const toProfiles = data=>pairs(Object.keys(data),owner=>data[owner].profile);

function screen() {
  const panel = plan.listeners.filter(k=>k!==plan.primary);
  const runs = pairs(panel,l=>records(plan.arms.pace,l,"pace"));
  const scores = pairs(plan.arms.pace,owner=>{
    const cells = pairs(panel,listener=>{
      const control = runs[listener][plan.main];
      const current = runs[listener][owner];
      check(control,current);
      const p = current.profile;
      const errors = (p.wrong+p.neutral+p.vet)/p.turns;
      return {...p, errorsPerTurn:round(errors), qualified:p.multi>.53 && errors<.06 &&
        p.vet<=control.profile.vet+1};
    });
    const row = Object.values(cells);
    return {qualified:row.every(c=>c.qualified),meanRate:round(row.reduce((n,c)=>n+c.rate,0)/row.length), cells};
  });
  const eligible = Object.keys(scores).filter(k=>scores[k].qualified);
  const choice = eligible.sort((a,b)=>scores[b].meanRate-scores[a].meanRate)[0] ?? plan.main;
  save("pace-screen",{protocol:fingerprint,range:plan.ranges.pace,choice,scores});
  console.log("Pace selection",choice);
}

function paired(a,b,swap) {
  const analysis = contrast(a,b,swap);
  const openingMatches = a.games.reduce((n,g,i)=>{
    const x = g.calibrationTurns[0], y = b.games[i].calibrationTurns[0];
    return n+Number(x.clue===y.clue && x.number===y.number &&
      stableFingerprint(x.intendedLayoutIds)===stableFingerprint(y.intendedLayoutIds));
  },0);
  return {openingMatches, safety:analysis.safety, gates:analysis.gates,
    effects:pairs(Object.keys(analysis.metrics),k=>analysis.metrics[k].delta)};
}

function preflight() {
  const live = read(".cache/strategy-study/parity-live.json").policies.hybrid;
  const fixed = read(".cache/strategy-study/sensitivity/bge-small__mpnet-base+native__7600-8.json").policies.hybrid;
  assert.deepEqual(live.gameResults,fixed.gameResults);
  assert.deepEqual(live.operativeGuessQuality,fixed.operativeGuessQuality);
  const tests = [["four-byte",plan.primary,"matched"],["four",plan.primary,"compulsory"],
    ["four-blue",plan.primary,"native"],["four-red",plan.primary,"native"],
    ["four-legal","voyage-4-large","native"],["bge-small","mpnet-base","native"]];
  for (const [owner,listener,mode] of tests) batch(owner,listener,plan.ranges.preflight,true,{plan,mode});
  return {games:fixed.completedGames,turns:fixed.gameResults.reduce((n,g)=>n+g.turns,0),
    gameResults:stableFingerprint(fixed.gameResults),guessQuality:stableFingerprint(fixed.operativeGuessQuality)};
}

function transfer() {
  const baseline = "bge-small";
  const arms = plan.arms;
  const panel = pairs(plan.listeners,listener=>pairs(plan.modes,mode=>{
    const native = mode==="native";
    const runs = records(native ? arms.native : arms.other,listener,"transfer",mode);
    const current = runs[baseline], candidate = runs[plan.main];
    const policy = current.common.operative.partnerPolicy;
    const comparison = paired(current,candidate);
    const result = {policy,cells:toProfiles(runs),comparison};
    console.log(listener,mode,current.profile.rate,candidate.profile.rate,comparison.effects.correctCardsPerTurn,comparison.safety);
    if (native) {
      result.control = paired(runs["bge-zero"], candidate, "tolerance");
      result.changes = pairs(["four-byte","four-legal","local-gemma"],owner=>paired(candidate,runs[owner]));
      const compact = result.changes["four-byte"];
      result.compactRetained = compact.safety && compact.effects.correctCardsPerTurn.lower > -.02;
    }
    return result;
  }));
  const main = panel[plan.primary].matched.comparison;
  save("sensitivity-games",{...prefix,range:plan.ranges.transfer,preflight:preflight(),
    primaryPassed:main.safety && main.effects.correctCardsPerTurn.lower>0,panel});
}

function duel() {
  const competition = pairs(["native","matched"],mode=>contest(plan.primary,{plan,mode}));
  for (const [mode,r] of Object.entries(competition)) console.log(plan.primary,mode,r.winRate,r.interval);
  save("cohere-duels",{...prefix,range:plan.ranges.duel,competition});
}

function confirmation() {
  const dev = read(out+"pace-screen.json");
  assert.equal(dev.protocol,fingerprint);
  assert.ok(dev.scores[dev.choice].qualified);
  const panel = pairs(plan.listeners,listener=>{
    const runs = records([plan.main,dev.choice],listener,"paceConfirmation");
    return {cells:toProfiles(runs),comparison:paired(runs[plan.main],runs[dev.choice])};
  });
  save("pace-confirmation",{...prefix,choice:dev.choice,range:plan.ranges.paceConfirmation,panel});
}

const actions = {preflight,screen,transfer,duel,confirmation};
for (const stage of process.argv.slice(2)) {
  assert.ok(Object.hasOwn(actions,stage));
  actions[stage]();
}
