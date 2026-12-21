// Score the shared boards from two local exports. Never echo player data.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { italianTrial } from "../../src/calibration/italian-trial.js";
import { normalizeCalibrationRound, normalizeCalibrationState } from "../../src/calibration/store.js";

const read = file => JSON.parse(readFileSync(file, "utf8"));

function observations(raw, letter) {
  const id = "italian-" + letter + "-v1";
  const round = normalizeCalibrationRound(read("public/data/calibration/" + id + ".json"));
  const state = normalizeCalibrationState(raw);
  italianTrial("?mode=calibrate&round="+id).validateImport(raw, state, round);
  const keys = read("scripts/generated/calibration-answer-keys/" + id + ".json");
  assert.equal(keys.roundId, id);
  const rows = new Map();
  for (const [i, task] of round.tasks.entries()) {
    const key = keys.tasks[i];
    assert.equal(key.taskId, task.taskId);
    const answer = state.rounds[0].answers[task.taskId];
    if (!answer) continue;
    const picks = answer.guessedLayoutIds;
    const firstMiss = picks.findIndex(j => key.teams[j].team !== "friendly");
    const error = firstMiss < 0 ? null : key.teams[picks[firstMiss]].team;
    const recalled = picks.filter(j => key.intendedLayoutIds.includes(j)).length;
    assert.ok(!rows.has(key.source.board));
    rows.set(key.source.board, {
      model:key.source.modelId,
      correct:firstMiss < 0 ? picks.length : firstMiss,
      recall:recalled / task.number,
      exact:Number(recalled === task.number),
      passes:Number(picks.length === 0),
      wrong:Number(error === "enemy"),
      neutral:Number(error === "neutral"),
      vet:Number(error === "assassin"),
    });
  }
  return rows;
}

function summarize(rows) {
  const sum = key => rows.reduce((total,row) => total + row[key],0);
  return {
    correctPerOpening:sum("correct")/rows.length,
    targetRecall:sum("recall")/rows.length,
    exactSets:sum("exact"), passes:sum("passes"),
    opponent:sum("wrong"), neutral:sum("neutral"), vet:sum("vet"),
  };
}

export function paired(a,b) {
  const first = observations(a,"a");
  const second = observations(b,"b");
  const baseline = [], filter = [];
  let aSawFilter = 0;
  for (const [board,left] of first) {
    const right = second.get(board);
    if (!right) continue;
    assert.notEqual(left.model,right.model);
    aSawFilter += Number(left.model === "it-meaning-10k");
    for (const row of [left,right]) {
      assert.ok(["it-e5-10k","it-meaning-10k"].includes(row.model));
      (row.model === "it-e5-10k" ? baseline : filter).push(row);
    }
  }
  assert.ok(baseline.length > 0, "No shared answered boards.");
  const e5 = summarize(baseline);
  const meaning = summarize(filter);
  return {
    method:"Matched openings only. Count correct cards until the first miss. Recall uses all declared picks. Passes score zero.",
    scope:"Descriptive for these two forms. This cannot establish a human population win rate.",
    answeredA:first.size, answeredB:second.size, paired:baseline.length,
    aSawFilter, bSawFilter:baseline.length-aSawFilter,
    e5, meaning, correctGain:meaning.correctPerOpening-e5.correctPerOpening,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.equal(process.argv.length,4,"Supply two exports in A, B order.");
  console.log(JSON.stringify(paired(read(process.argv[2]), read(process.argv[3])),null,2));
}
