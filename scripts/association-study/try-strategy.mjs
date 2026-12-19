// Run from the repository root with locally prepared private files. No provider calls.
import { readFileSync } from "node:fs";
import { compactGuesser, planGuesses } from "./compact-guesser.mjs";
import { loadSearch } from "./listener-search.mjs";
import { isForbiddenClue } from "../../src/model.js";
import assert from "node:assert/strict";

const input = JSON.parse(readFileSync(0,"utf8"));
const read = name=>JSON.parse(readFileSync(name,"utf8"));
const upper = name=>name.trim().toUpperCase();
if (process.argv[2] === "guess") {
  assert.deepEqual(Object.keys(input).sort(),["clue","number","words"]);
  const words = input.words.map(upper);
  assert.ok(words.length>0 && words.length<=25 && new Set(words).size===words.length);
  const ranking = compactGuesser().rankCards(words,input.clue.trim());
  const picks = planGuesses(ranking,input.number,0);
  const top = field=>ranking.slice().sort((a,b)=>b[field]-a[field]).slice(0,input.number).map(x=>x.word);
  console.log(JSON.stringify({direct:top("direct"),links:top("linked"),rank16:top("corrected"),
    picks:picks.map(i=>words[i]),pass:picks.length<input.number},null,2));
} else if (process.argv[2] === "give") {
  assert.deepEqual(Object.keys(input).sort(),["enemy","friendly","neutral","vet"]);
  const cards = [];
  for (const [team,limit] of [["friendly",9],["enemy",9],["neutral",7],["assassin",1]]) {
    const words = team==="assassin" ? [input.vet] : input[team];
    assert.ok(Array.isArray(words) && words.length<=limit);
    for (const word of words) cards.push({layoutId:cards.length,word:upper(word),team});
  }
  const words = cards.map(x=>x.word);
  assert.ok(cards.length<=25 && new Set(words).size === cards.length);
  assert.ok(input.friendly.length && input.enemy.length);
  const {clueCorpus} = read(".cache/embedding-experiments/gemma2/terms.json");
  const strategy = await loadSearch(".","four",clueCorpus);
  const {suggestions} = strategy.analyze(cards,[]);
  if (!suggestions.length) throw Error("No legal suggestion");
  const [best] = suggestions.sort((a,b)=>b.utility-a.utility);
  const multi = suggestions.find(c=>c.number>1 && c.utility*100 >= best.utility*100-10);
  const chosen = multi ?? best;
  assert.ok(!isForbiddenClue(chosen.clue,words));
  console.log(JSON.stringify({clue:chosen.clue, number:chosen.number,
    intended:chosen.targets.map(x=>x.word), riskOverride:chosen.rescued ?? false},null,2));
} else throw Error("Select guess or give, then pass the research example to standard input");
