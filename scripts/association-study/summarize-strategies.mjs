// Private simulator logs in, aggregate results only out. All intervals over whole boards.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { comparePairedGameResults, createPromotionAssessment, wilsonInterval } from "../benchmark-statistics.mjs";
import { stableFingerprint, validateCanonicalConfiguration } from "../benchmark-configuration.mjs";
import { scorePlayFun } from "../play-fun-score.mjs";

const cache = ".cache/strategy-study/";
const out = "docs/evaluations/association-study/";
const read = file => JSON.parse(readFileSync(file,"utf8"));
const protocol = read(out+"strategy-protocol.json");
const round = value => Number(value.toFixed(6));
const total = (list,key) => list.reduce((sum,g) => sum + g[key],0);
const names = readdirSync(cache).sort();
const [production, blend] = protocol.reference;
const [start,last] = protocol.ranges.confirmation;
const iterations = 10_000;
const seed = "treats-20261219-owners";
const boards = last-start+1;
const spec = board => {
  const b = Buffer.alloc(8);
  b.write("CODE");
  b.writeUInt32BE(board,4);
  return b.toString("base64url");
};

function get(owner, listener, offset, n, frozen, settings) {
  const {plan, mode} = settings;
  const dir = plan?.vocabulary ? "partner/tiers/"+plan.vocabulary+"/" :
    plan?.knownPartner ? "partner/games/" : "sensitivity/";
  const tag = plan ? dir+owner+"__"+listener+"+"+mode : owner+"__"+listener;
  const name = `${tag}__${offset}-${n}.json`;
  const r = read(cache+name);
  const c = r.configuration;
  assert.equal(stableFingerprint(c),r.configurationFingerprint,name);
  if (frozen) validateCanonicalConfiguration(c);
  assert.equal(c.evidence.split,"custom");
  assert.equal(c.evidence.boardCount,n);
  assert.equal(c.evidence.boardOffset,offset);
  assert.equal(c.board.generationSeed.firstBoardIndex,offset);
  assert.equal(c.board.generationSeed.lastBoardIndex,offset+n-1);
  assert.equal(c.operative.modelIndex.id,listener);
  assert.equal(c.spymaster.vocabularySize,plan?.vocabulary ?? 30000);
  assert.equal(c.spymaster.clueSelection,"tempo");
  assert.equal(c.spymaster.multiClueTolerance,plan && owner==="bge-zero" ? 0 : 10);
  if (plan) {
    assert.ok(frozen);
    assert.equal(c.operative.partnerPolicy.mode,mode);
    assert.equal(c.operative.partnerPolicy.adapter,plan.hashes.adapter);
    assert.equal(c.operative.modelIndex.manifestSha256,plan.indexes[listener]);
    assert.equal(c.operative.conceptBridges.resolved,listener==="same" ? "guarded-wordnet" : "direct");
    assert.equal(c.operative.guessVariation,mode==="noisy" ? "standard" : "none");
    assert.equal(c.implementation.files.find(x=>x.file==="src/model.js").sha256,plan.hashes.model);
  }
  const key = c.spymaster.clueReranker;
  if (key) {
    const side = key.side ?? "both";
    assert.equal(owner, key.selector+(side === "both" ? "" : "-"+side));
    if (frozen) {
      for (const k of Object.keys(protocol.hashes)) assert.equal(key[k],(plan??protocol).hashes[k]);
      if (plan) {
        assert.deepEqual(key.config,plan.candidates[key.selector]);
        if (key.config.packed) {
          assert.equal(key.pack,plan.hashes.pack);
          assert.equal(key.decoder,plan.hashes.decoder);
        }
      } else if (key.selector === protocol.main) assert.deepEqual(key.config,protocol.settings);
    }
  } else assert.equal(c.spymaster.modelIndex.id,plan && owner==="bge-zero" ? "bge-small" : owner);
  const data = r.policies.hybrid;
  assert.equal(data.completedGames,n);
  assert.equal(data.gameResults.length,n);
  if (mode==="compulsory") assert.equal(data.operativeGuessQuality.preDeclaredPasses,0);
  for (const [i,g] of data.gameResults.entries()) {
    assert.equal(g.board,offset+1+i);
    assert.equal(g.seed,spec(g.board));
    assert.equal(g.stalled,false);
    assert.equal(g.calibrationTurns.length,1);
    assert.equal(g.calibrationTurns[0].words.length,25);
    if (plan) {
      assert.equal(g.bonusGuesses,0);
      assert.equal(g.assassinHits,Number(g.endReason==="assassin"));
      if (mode==="compulsory") assert.equal(g.forcedProgressGuesses,0);
      if (g.duel) {
        for (const [field,total] of Object.entries({turns:"turns",correct:"correctGuesses",
          opponent:"wrongTeamHits",neutral:"neutralHits",vet:"assassinHits",fallbacks:"fallbackClues"})) {
          assert.equal(g.duel.blue[field]+g.duel.red[field],g[total]);
        }
      }
    }
    if (frozen && key) {
      const expected = g.duel ? g.duel[key.side].turns : g.turns;
      // Older games did not split fallbacks by side. They can only establish
      // the search-side count in duels with zero fallbacks across both teams.
      const fallbacks = g.duel ? g.duel[key.side].fallbacks ?? (g.fallbackClues===0 ? 0 : null) : g.fallbackClues;
      assert.notEqual(fallbacks,null,"Missing side-specific fallback evidence");
      assert.equal(g.listenerSearch.evaluated+fallbacks,expected);
      if (g.listenerSearch.rescues === 0) assert.ok(g.listenerSearch.worstVetMax <= .025);
    }
  }
  return {c,data};
}

function playQuality(games) {
  const distribution = {};
  for (const g of games) {
    for (const [n,count] of Object.entries(g.clues)) distribution[n] = (distribution[n]??0)+count;
  }
  const turns = total(games,"turns");
  assert.equal(Object.values(distribution).reduce((a,b)=>a+b,0),turns);
  const n = games.length;
  const prefix = games.flatMap(g=>g.firstHalfClueNumbers);
  const blue = games.filter(g=>g.winner==="blue").length;
  const fun = scorePlayFun({
    gameCount:n, wins:{blue,red:n-blue},
    firstHalfMeanClueNumber:round(prefix.reduce((a,b)=>a+b,0)/prefix.length),
    multiClueRate:round((turns-(distribution[1]??0))/turns),
    correctCardsPerTurn:round(total(games,"correctGuesses")/turns),
    closeFinishRate:round(games.filter(g=>g.losingAgentsRemaining<=2).length/n),
    meanTurnsPerGame:round(turns/n), assassinRate:round(total(games,"assassinHits")/n),
    wrongTeamHitsPerGame:round(total(games,"wrongTeamHits")/n),
    neutralHitsPerGame:round(total(games,"neutralHits")/n),
    fallbackClueRate:round(total(games,"fallbackClues")/turns),stallRate:0,
  });
  return {distribution,fun};
}

export function batch(owner, listener, range, frozen=true, settings={}) {
  const [first,end] = range;
  const games = [], parts = [], fingerprints = [];
  let common;
  const chunk = settings.plan?.chunk ?? 32;
  for (let offset=first-1; offset<end; offset+=chunk) {
    const {c,data} = get(owner,listener,offset,Math.min(chunk,end-offset),frozen,settings);
    if (frozen) assert.deepEqual(playQuality(data.gameResults).fun,data.fun);
    fingerprints.push(stableFingerprint(c));
    c.evidence = {...c.evidence, boardOffset:first-1, boardCount:end-first+1};
    Object.assign(c.board.generationSeed,{firstBoardIndex:first-1,lastBoardIndex:end-1});
    if (frozen && common) assert.deepEqual(c,common);
    common = c;
    games.push(...data.gameResults);
    parts.push(data.operativeGuessQuality);
  }
  const turns = total(games,"turns");
  const prefix = games.flatMap(g => g.firstHalfClueNumbers);
  const count = games.length;
  const profile = {
    games:count, turns, correct:total(games,"correctGuesses"),
    rate:round(total(games,"correctGuesses") / turns),
    wrong:total(games,"wrongTeamHits"), neutral:total(games,"neutralHits"),
    vet:total(games,"assassinHits"), meanTurns:round(turns/count),
    multi:round(1-games.reduce((a,g)=>a+(g.clues[1]??0),0)/turns),
    firstHalf:round(prefix.reduce((s,n)=>s+n,0)/prefix.length),
    earlyPass:round(total(parts,"preDeclaredPasses")/total(parts,"preDeclaredDecisions")),
    forced:total(games,"forcedProgressGuesses"), fallback:total(games,"fallbackClues"),
    stalled:total(games,"stalled"), input:stableFingerprint(fingerprints),
  };
  if (games.every(g=>g.listenerSearch)) {
    const search = games.map(g=>g.listenerSearch);
    Object.assign(profile,{rescues:total(search,"rescues"),
      meanWorstVet:round(total(search,"worstVetSum")/total(search,"evaluated")),
      maxWorstVet:round(Math.max(...search.map(d=>d.worstVetMax)))});
  }
  if (frozen) {
    Object.assign(profile,playQuality(games));
    profile.vetInterval = wilsonInterval(profile.vet,count);
    profile.behavior = stableFingerprint(common);
    profile.results = stableFingerprint(games);
  }
  return {games,profile,common};
}

export function check(a,b,swap=false) {
  const shared = data => {
    const fixed = structuredClone(data.common);
    delete fixed.spymaster.clueReranker;
    delete fixed.spymaster.resultsPerTargetSize;
    delete fixed.spymaster.clueScoring;
    // The historical blend necessarily changes Owner index and score calibration.
    if (swap === true) {
      delete fixed.spymaster.modelIndex;
      delete fixed.scoring.similarityCalibration;
    }
    if (swap === "tolerance") delete fixed.spymaster.multiClueTolerance;
    return fixed;
  };
  assert.deepEqual(shared(a),shared(b));
  for (const [i,x] of a.games.entries()) {
    const y = b.games[i];
    assert.equal(x.seed,y.seed);
    assert.deepEqual(x.calibrationTurns[0].words,y.calibrationTurns[0].words);
  }
}

function diagnosis(range) {
  const result = {};
  const suffix = `__${range[0]-1}-${Math.min(32,range[1]-range[0]+1)}.json`;
  for (const name of names.filter(n=>n.endsWith(suffix))) {
    const [owner,listener] = name.split("__");
    const {profile} = batch(owner,listener,range,false);
    (result[owner] ??= {})[listener] = profile;
  }
  return result;
}

export function contrast(a,b,swap) {
  check(a,b,swap);
  const comparison = comparePairedGameResults(a.games,b.games,{iterations,seed});
  const score = createPromotionAssessment(comparison,b.games);
  return {...comparison, thresholds:score.thresholds,
          safety:score.playSafetyPassed,
          gates:Object.fromEntries(Object.entries(score.gates).map(([k,v])=>[k,v.status]))};
}

export function contest(listener,settings={}) {
  const colors = ["blue","red"];
  const p = settings.plan ?? protocol;
  const matches = colors.map(color=>batch((settings.owner??p.main)+"-"+color,listener,p.ranges.duel,true,settings));
  check(...matches);
  const results = [[],[]];
  const endings = {agents:{won:0,lost:0},assassin:{won:0,lost:0}};
  const wins = matches.map(({games},k) => games.map(g=>{
    assert.ok(Object.hasOwn(endings,g.endReason) && colors.includes(g.winner));
    const won = g.winner===colors[k];
    if (g.endReason==="assassin") {
      assert.equal(g.duel[g.winner].vet,0);
      assert.equal(g.duel[colors[1-colors.indexOf(g.winner)]].vet,1);
    }
    endings[g.endReason][won?"won":"lost"]++;
    for (const j of [0,1]) results[j].push(g.duel[colors[j^k]]);
    return Number(won);
  }));
  const counts = [0,0,0];
  const pairs = wins[0].map((w,i)=>w+wins[1][i]);
  for (const n of pairs) counts[n]++;
  // One draw unit is one board, with both assignments present together.
  let state = 19122026;
  const samples = new Float64Array(iterations);
  for (let j=0; j<iterations; j++) {
    let count = 0;
    for (let i=0; i<pairs.length; i++) {
      state = (Math.imul(state,1664525)+1013904223)>>>0;
      count += pairs[Math.floor(state/4294967296*pairs.length)];
    }
    samples[j] = count/(2*pairs.length);
  }
  samples.sort();
  const summary = rows => Object.fromEntries(["turns","correct","opponent","neutral","vet"].map(k=>[k,total(rows,k)]));
  const totals = wins.map(row=>row.reduce((sum,v)=>sum+v,0));
  return {boards:pairs.length, winsBySide:{blue:totals[0],red:totals[1]},
    winRate:round((totals[0]+totals[1])/(pairs.length*2)),
    interval:[round(samples[249]),round(samples[9749])],
    boardResults:{lostBoth:counts[0],split:counts[1],wonBoth:counts[2]},endings,
    candidate:summary(results[0]), current:summary(results[1]),
    fingerprints:matches.map(m=>m.profile.input),
    rescues:matches.reduce((v,m)=>v+m.profile.rescues,0),
    fallbacks:matches.reduce((v,m)=>v+m.profile.fallback,0)};
}

if (import.meta.main) main();
function main() {
  if (process.argv.includes("--duel")) {
    for (const listener of [...protocol.primary,"same"]) console.log(listener,contest(listener));
  } else if (process.argv.includes("--screen")) {
    const stages = {matrix:diagnosis([5401,5416]),screen:diagnosis([5601,5632]),
                    development:diagnosis(protocol.ranges.development)};
    for (const [label,stage] of Object.entries(stages)) {
      const rows = Object.values(stage).flatMap(Object.values);
      console.log(label,Object.keys(stage).length,"policies",total(rows,"games"),"games");
    }
    writeFileSync(out+"strategy-screens.json",JSON.stringify(stages,null,2)+"\n");
  } else {
    assert.equal(boards,512);
    const primaryOnly = process.argv.includes("--primary-only");
    const report = {protocol:stableFingerprint(protocol),bootstrap:{iterations,seed,duelSeed:19122026},
      confirmation:{},duel:{}};
    for (const listener of [...protocol.primary,...protocol.stress]) {
      const nonInputDevelopmentPartner = protocol.primary.includes(listener);
      const cases = [production,protocol.main,...(nonInputDevelopmentPartner && !primaryOnly ? [blend,...protocol.extra] : [])];
      const records = Object.fromEntries(cases.map(owner=>[owner,batch(owner,listener,[start,last])]));
      const cells = Object.fromEntries(cases.map(o=>[o,records[o].profile]));
      const result = report.confirmation[listener] = {
        nonInputDevelopmentPartner, cells, vsCurrent:contrast(records[production],records[protocol.main],false),
      };
      if (nonInputDevelopmentPartner && !primaryOnly) {
        result.vsBlend = contrast(records[blend],records[protocol.main],true);
        report.duel[listener] = contest(listener);
      }
      if (listener==="same" && !primaryOnly) {
        report.duel[listener] = {...contest(listener),scope:"Post-review BGE stress test. Same paired duel boards."};
      }
      console.log(listener,cells[production].rate,cells[protocol.main].rate,
        result.vsCurrent.metrics.correctCardsPerTurn.delta,report.duel[listener]?.winRate);
    }
    writeFileSync(primaryOnly ? cache+"primary.json" : out+"strategy-games.json",JSON.stringify(report,null,2)+"\n");
  }
}
