// Optional, paired Italian calibration. The public layout IDs must not encode team roles.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { BOARD_ORDER, createGeneratedBoardState } from "../../src/board-share.js";
import { normalizeCalibrationRound } from "../../src/calibration/store.js";
import { isForbiddenClue } from "../../src/model.js";

const start = 28001;
const count = 100;
// Freeze the public questions and the separate keys. A changed clue or
// intended card requires a new round ID even on machines without source rows.
const frozen = [
  ["99875c0161d238c2605af1d69a5564e6b08475d74c3fd87fe2996539d7016664",
   "6ee93162ab959fa342b791e528d24a415c9a8661a4b327645c81a705ca63e4e6"],
  ["1bde7cf669d3d8b9d3cca96db3a18b86e5423c06a57ca541048df0ad346750ba",
   "81263146ad3526ca1b9a4d5ed62c87abc7e92108aa2dfc9c7eaf8da27e209d82"],
];
const root = ".cache/treats-language/it/";
const read = file => JSON.parse(readFileSync(file));
const digest = value => createHash("sha256").update(value).digest("hex");
const study = "docs/evaluations/language-study/";
const result = read(study+"meaning-confirmation.json");
const selection = read(study+"meaning-selection.json");
assert.ok(result.accepted && result.candidate === selection.name);
assert.equal(result.selection, digest(readFileSync(study+"meaning-selection.json")));
const arms = [
  ["e5", "it-e5-10k", "95db40dfef2be303186aa7f5431a2217849cd18e97e3869c2949c80feb9e6164"],
  [selection.name, "it-meaning-10k", "10c27ffd2c7518c2270a199db56f2e7778928855865432fd9ee632e93c6ed6b1"],
];

function order(items, salt) {
  return items.map(value => [digest(salt+":"+value), value])
    .sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([,value]) => value);
}

// Both forms have identical board order. Every ten tasks contain five per version.
const sequence = order(Array.from({length:count}, (_,i) => start+i), "it-v1-boards");
const assignments = Array.from({length:count/10}, (_,i) =>
  order([0,1,2,3,4,5,6,7,8,9], "it-v1-arm-"+i).map(n => Number(n >= 5))).flat();

function position(board) {
  const b = Buffer.alloc(8);
  b.write("CODE");
  b.writeUInt32BE(board,4);
  const {cards} = createGeneratedBoardState(b.toString("base64url"),BOARD_ORDER.RANDOM,"extended","it");
  const byId = new Map(cards.map(c => [c.layoutId,c]));
  const ids = order([...byId.keys()], "it-v1-card-"+board);
  return {
    ids,
    words:ids.map((id,layoutId) => ({layoutId,word:byId.get(id).word.toLocaleUpperCase("it")})),
    teams:ids.map((id,layoutId) => ({layoutId,team:byId.get(id).team})),
  };
}

function checkOrWrite(file, object, build, expected) {
  const bytes = JSON.stringify(object) + "\n";
  assert.equal(digest(bytes),expected,"Unexpected content in "+file);
  if (build && !existsSync(file)) writeFileSync(file,bytes,{flag:"wx"});
  assert.equal(digest(readFileSync(file)),expected,"Versioned round mismatch in "+file);
}

function openings([name,,hash]) {
  const file = root + [name,10000,start,count].join("-") + ".json";
  assert.equal(digest(readFileSync(file)),hash);
  return read(file);
}

function form(index, rows) {
  const letter = index ? "B" : "A";
  const roundId = "italian-"+letter.toLowerCase()+"-v1";
  const file = "public/data/calibration/"+roundId+".json";
  const answerKey = "scripts/generated/calibration-answer-keys/"+roundId+".json";
  const round = {schemaVersion:1, roundId, title:"Indizi italiani · "+letter,
    description:"Scegli le parole nell’ordine in cui proveresti a indovinarle.",
    createdAt:"2026-12-21T17:16:20.000Z", tasks:[]};
  const key = {schemaVersion:1,roundId,tasks:[]};
  const existing = rows ? null : read(file);
  const hidden = rows ? null : read(answerKey);
  const seen = new Set();
  for (const [i,board] of sequence.entries()) {
    const arm = assignments[i] ^ index;
    const {words,teams,ids} = position(board);
    const taskId = roundId+"-"+digest(roundId+"-position-"+i).slice(0,16);
    const data = rows ? rows[arm][board-start] : existing.tasks[i];
    if (rows) {
      assert.equal(data.board,board);
      for (const {layoutId,word,team} of data.cards) {
        const j = ids.indexOf(layoutId);
        assert.equal(words[j].word,word.toLocaleUpperCase("it"));
        assert.equal(teams[j].team, team);
      }
    }
    const clue = data.clue;
    const number = data.number;
    const intendedLayoutIds = rows ? data.intended.map(id => ids.indexOf(id))
                                  : hidden.tasks[i].intendedLayoutIds;
    assert.equal(new Set(intendedLayoutIds).size,number);
    assert.equal(intendedLayoutIds.length,number);
    assert.ok(intendedLayoutIds.every(id => teams[id].team === "friendly"));
    assert.equal(new Set(words.map(w => w.word)).size,25);
    assert.ok(!isForbiddenClue(clue,words.map(w => w.word),{language:"it"}));
    seen.add(words.map(w => w.word).sort().join("|"));
    round.tasks.push({taskId,clue,number,activeSide:"blue",words});
    key.tasks.push({taskId,intendedLayoutIds,teams,source:{modelId:arms[arm][1],board,turn:1}});
  }
  assert.equal(seen.size,count);
  assert.equal(normalizeCalibrationRound(round).tasks.length,count);
  for (let i=0; i<count; i+=10) {
    assert.equal(key.tasks.slice(i,i+10).filter(t => t.source.modelId === arms[0][1]).length,5);
  }
  checkOrWrite(file,round,Boolean(rows),frozen[index][0]);
  checkOrWrite(answerKey,key,Boolean(rows),frozen[index][1]);
  return {round,key};
}

const build = process.argv.includes("--build");
const inputs = build ? arms.map(openings) : null;
const a = form(0,inputs);
const b = form(1,inputs);
for (let i=0; i<count; i++) {
  assert.deepEqual(a.round.tasks[i].words,b.round.tasks[i].words);
  assert.notEqual(a.key.tasks[i].source.modelId,b.key.tasks[i].source.modelId);
  assert.notEqual(a.round.tasks[i].taskId,b.round.tasks[i].taskId);
}
console.log("Verified 100 paired Italian boards with 50 clues per version per form.");
