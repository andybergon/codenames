import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { comparePairedGameResults } from "../benchmark-statistics.mjs";
const dir = ".cache/treats-study/";
const read = id => JSON.parse(readFileSync(dir+id+".json"));
const rows = {};
const smoke = {
  base:["gemma2-same","blend-gemma2-same","blend-minilm-l12-same","review-same"],
  transfer:["gemma2-minilm-l6","blend-gemma2-minilm-l6","blend-minilm-l12-minilm-l6","review-minilm-l6","conservative","bold"],
  "bge-small-mpnet":["gemma2-mpnet","blend-minilm-l12-mpnet","review-mpnet-base"]
};
for (const [baseline, candidates] of Object.entries(smoke)) {
  const output = "paired-"+baseline;
  execFileSync(process.execPath, ["scripts/compare-play-benchmarks.mjs","--baseline",dir+baseline+".json",
    ...candidates.flatMap(id=>["--candidate",id+"="+dir+id+".json"]),"--output",dir+output+".json"]);
  for (const id of [baseline,...candidates]) {
    const {configurationFingerprint,policies:{hybrid:p}} = read(id);
    assert.equal(p.completedGames,20);
    assert.deepEqual(p.gameResults.map(g=>g.seed),read(baseline).policies.hybrid.gameResults.map(g=>g.seed));
    const comparison = read(output).candidates.find(c=>c.id===id);
    const {gameCount,correctCardsPerTurn,wrongTeamHits,neutralHits,assassinHits,meanTurnsPerGame,
      fallbackClues,forcedProgressGuesses,firstHalfMeanClueNumber,multiClueRate} = p;
    rows[id] = {baseline,configurationFingerprint,gameCount,correctCardsPerTurn,wrongTeamHits,
      neutralHits,assassinHits,meanTurnsPerGame,fallbackClues,forcedProgressGuesses,
      firstHalfMeanClueNumber,multiClueRate,fun:p.fun.score,
      verdict:comparison?.verdict?.status ?? null, paired:comparison?.comparison.metrics ?? null};
  }
}
function extension(name) {
  const reports = [20,44].map(offset=>read(name+"-"+offset));
  const games = reports.flatMap(r=>r.policies.hybrid.gameResults);
  assert.equal(games.length,48);
  for (const [i,game] of games.entries()) {
    assert.equal(game.board,21+i);
    assert.equal(Buffer.from(game.seed,"base64url").readUInt32BE(4),game.board);
    assert.equal(game.stalled,false);
  }
  return games;
}
const calibration = {};
if (!process.argv.includes("--smoke-only")) {
  for (const id of ["base","review","blend","base-mpnet-base","blend-mpnet-base","base-same","blend-same"]) {
    const games = extension(id);
    const ref = id.replace(/^(blend|review)/,"base");
    const paired = comparePairedGameResults(extension(ref),games,{iterations:10000, seed:"treats-48"});
    const totals = Object.fromEntries(["turns","correctGuesses","wrongTeamHits","neutralHits","assassinHits","forcedProgressGuesses","fallbackClues"]
      .map(k=>[k,games.reduce((sum,g)=>sum+g[k],0)]));
    calibration[id] = {fingerprints:[20,44].map(i=>read(id+"-"+i).configurationFingerprint),totals, ...paired};
  }
}
const scales = Object.fromEntries(["gemma2","blend-gemma2","blend-minilm-l12"].map(id=>[id,read(id+"-scale").transform]));
const result = {smoke:rows,calibration,scales};
writeFileSync(process.argv.includes("--smoke-only") ? dir+"smoke.json" : "docs/evaluations/association-study/games.json", JSON.stringify(result,null,2)+"\n");
