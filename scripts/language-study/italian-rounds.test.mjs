// Deliberate synthetic picks. No player files, inference or stored answers.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { paired } from "./score-italian-rounds.mjs";
import { italianTrial } from "../../src/calibration/italian-trial.js";

function fixture(letter, count = 100) {
  const name = "italian-" + letter + "-v1.json";
  const round = JSON.parse(readFileSync("public/data/calibration/" + name));
  const keys = JSON.parse(readFileSync("scripts/generated/calibration-answer-keys/" + name));
  const answers = {};
  for (const t of keys.tasks.slice(0,count)) {
    answers[t.taskId] = {
      guessedLayoutIds:t.source.modelId === "it-e5-10k" ? [] : [...t.intendedLayoutIds],
      judgment:null, note:"", updatedAt:"2026-12-21T17:00:00Z",
    };
  }
  return {schemaVersion:1, rounds:[{round,answers,deletions:{}}]};
}

test("complete forms compare both versions on all 100 boards", () => {
  const scores = paired(fixture("a"),fixture("b"));
  assert.equal(scores.paired,100);
  assert.equal(scores.aSawFilter,50);
  assert.equal(scores.bSawFilter,50);
  assert.equal(scores.e5.passes,100);
  assert.equal(scores.meaning.targetRecall,1);
  assert.equal(scores.meaning.exactSets,100);
  assert.equal(scores.meaning.correctPerOpening,2.18);
  assert.equal(scores.correctGain,2.18);
});

test("incomplete and deleted tasks are excluded, explicit passes remain", () => {
  const a = fixture("a",30);
  const b = fixture("b",20);
  const [first,second] = Object.keys(a.rounds[0].answers);
  a.rounds[0].deletions[first] = "2026-12-21T18:00:00Z";
  delete a.rounds[0].answers[second];
  const scores = paired(a,b);
  assert.equal(scores.paired,18);
  assert.equal(scores.answeredA,28);
  assert.equal(scores.answeredB,20);
  assert.equal(scores.e5.passes,18);
  assert.throws(() => paired(a,fixture("b",1)),/No shared/);
});

test("the first miss ends the turn even when later choices are targets", () => {
  const a = fixture("a",1);
  const b = fixture("b",1);
  for (const [letter, form] of [["a",a],["b",b]]) {
    const {tasks:[first]} = JSON.parse(readFileSync(
      "scripts/generated/calibration-answer-keys/italian-"+letter+"-v1.json"));
    const vet = first.teams.find(t=>t.team==="assassin").layoutId;
    form.rounds[0].answers[first.taskId].guessedLayoutIds =
      [vet,...first.intendedLayoutIds.slice(1)];
  }
  const scores = paired(a,b);
  for (const s of [scores.e5,scores.meaning]) {
    assert.equal(s.correctPerOpening,0);
    assert.equal(s.vet,1);
    assert.ok(s.targetRecall>0);
  }
});

test("deny foreign forms, invalid picks and modified clue definitions", () => {
  assert.equal(italianTrial("?mode=calibrate&round=../anything"),null);
  assert.equal(italianTrial("?mode=play&round=italian-b-v1"),null);
  assert.throws(() => paired(fixture("a"),fixture("a")),/Unrelated/);
  const a = fixture("a",1);
  const b = fixture("b",1);
  for (const value of [[0,0],[25],[-1],[0,1,2],null,{}]) {
    Object.values(a.rounds[0].answers)[0].guessedLayoutIds = value;
    assert.throws(() => paired(a,b),/Invalid Italian/);
  }
  b.rounds[0].round.tasks[0].clue = "modified";
  assert.throws(() => paired(fixture("a"),b),/Unrelated/);
});
