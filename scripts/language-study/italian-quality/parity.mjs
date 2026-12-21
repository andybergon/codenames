// Compare full objects with the unmodified application and prior simulation.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { env } from "@huggingface/transformers";
import { analyzeEmbeddedBoard } from "../../../src/model.js";
import { buildConceptualGuessCandidates } from "../../../src/play/concept-ranking.js";
import { ITALIAN_MODEL_OPTION } from "../../../src/model-lab.js";
import { makeBoard, words } from "../italian-runtime.mjs";
import { owner, partners, rank } from "../italian-plus/engines.mjs";
import { getVectors, terms, folder, read, save } from "../italian-plus/frozen.mjs";
import { bindOwner, visible, guesses } from "./binding.mjs";
import { gameIndex, old, plan, root } from "./sparse.mjs";
import { play, opening } from "./simulate.mjs";

env.allowRemoteModels=false;
env.cacheDir=resolve(".cache/huggingface");
const [mode,tag="identity"]=process.argv.slice(2);
const pilot=["itbert","use"];
const [first,last]=plan.boards.developmentOpenings;
assert.deepEqual(terms.slice(0,800),words);

async function scores() {
  const idx=gameIndex(tag,30000);
  const {analyze}=await bindOwner({bank:tag,policy:old.policies.wide});
  let guessesChecked=0;
  for (let b=0;b<12;b++) {
    const {cards}=makeBoard(first+b);
    cards.slice(0,b).forEach(c=>{if(c.team!=="assassin") c.done=true;});
    const excludedClues=b?[terms[1200+b],terms[10000+b],terms[29999-b]]:[];
    const exact=analyzeEmbeddedBoard(cards,getVectors(cards),idx,{language:"it",limit:6,excludedClues});
    assert.deepEqual(analyze(cards,30000,excludedClues),exact);
    const active=cards.filter(c=>!c.done);
    const display=active.map(({layoutId,word})=>({layoutId,word}));
    const clue=terms[[554,9999,10000,19999,20000,29999][b%6]];
    const masked=cards.map(c=>({...c,team:"assassin",intended:true}));
    assert.deepEqual(visible(cards),visible(masked));
    assert.deepEqual(visible(cards),display.map(({word},layoutId)=>({word,layoutId})));
    for (const p of [...pilot,"same"]) {
      const expected=rank(display,clue,p);
      assert.deepEqual(guesses(cards,clue,p),expected);
      assert.deepEqual(guesses(masked,clue,p),expected);
      if (p==="same") {
        const live=await buildConceptualGuessCandidates({cards:display,
          boardVectors:getVectors(display),clue,clueNumber:2,italianLinks:idx.italianLinks,
          centeringMean:idx.centering.mean,embeddingOptions:ITALIAN_MODEL_OPTION});
        assert.deepEqual(live.map(({layoutId,similarity})=>({layoutId,similarity}))
          .sort((a,b)=>b.similarity-a.similarity),expected);
      }
      guessesChecked++;
    }
  }
  return {applicationBoards:12,guesserChecks:guessesChecked,liveGuesses:12};
}

async function legacy() {
  let games=0,openings=0;
  for (const arm of ["control","wide","fourWide"]) {
    const choose=owner(old.policies[arm]);
    const file=folder+"final/openings-"+arm+"-"+arm+"-open.json";
    for (const r of read(file).rows.slice(0,12)) {
      const {extra,...actual}=opening(r.board,choose,null,[...partners,"same"]);
      assert.deepEqual(actual,r);
      openings++;
    }
    for (const p of [...partners,"same"]) {
      const prior=read(folder+"final/games-"+arm+"-"+arm+"-"+p+".json").rows;
      for (const expected of prior.slice(0,4)) {
        const actual=play(expected.board,choose,choose,p,false);
        for (const key of Object.keys(expected)) assert.deepEqual(actual[key],expected[key],key);
        games++;
      }
    }
  }
  return {archivedGames:games,archivedOpenings:openings};
}

async function contrast(four) {
  const policy=four?old.policies.fourWide:old.policies.wide;
  const oldChoose=owner(policy);
  const fresh=(await bindOwner({bank:tag,policy})).choose;
  const restricted=four?null:(await bindOwner({bank:tag,policy},true)).choose;
  let changed=0,forced=0;
  for (let i=first;i<=last;i++) {
    const {cards}=makeBoard(i);
    const a=oldChoose(cards,[],[],true);
    const b=fresh(cards,[],[],true);
    assert.deepEqual(a,oldChoose(cards,[],[],true));
    if (four || tag==="identity") assert.deepEqual(b,a);
    if (a.clue!==b.clue||a.number!==b.number) changed++;
    if (restricted) {
      const result=restricted(cards,[],[],true);
      assert.ok(result.extra);
      if (result.pair) {
        assert.ok(result.pair.extra && result.pair.number===2);
        forced++;
      }
    }
  }
  if (!four && tag!=="identity") assert.ok(changed>0);
  return {boards:last-first+1,changed,forced};
}

async function guided(withHuman) {
  const policy={...old.policies[withHuman?"all":"fourWide"],meaning:.4,check:.5};
  const baseline=await bindOwner({bank:"original",policy});
  const trial=await bindOwner({bank:tag,policy});
  const ref=baseline.readings(policy.depth,policy);
  const next=trial.readings(policy.depth,policy);
  const protectedRows=trial.readings(policy.depth,{...policy,danger:true});
  let lower=0,higher=0,checked=0;
  for (let m=0;m<ref.length;m++) {
    for (let j=0;j<800;j++) {
      const old=ref[m][j],fresh=next[m][j],safe=protectedRows[m][j];
      for (let i=0;i<30000;i++) {
        if (safe[i]!==Math.max(fresh[i],old[i])) assert.fail("Guided Four hazard changed");
        if (i<10000 && fresh[i]!==old[i]) assert.fail("Guided Four prefix changed");
        lower+=+(fresh[i]<old[i]);
        higher+=+(fresh[i]>old[i]);
        checked++;
      }
    }
  }
  assert.equal(checked,96000000);
  if (tag==="identity") assert.equal(lower+higher,0);
  else assert.ok(lower>0 && higher>0);
  let changed=0;
  for (let i=first;i<first+16;i++) {
    const {cards}=makeBoard(i);
    const x=baseline.choose(cards);
    const y=trial.choose(cards);
    assert.deepEqual(baseline.choose(cards),x);
    assert.deepEqual(trial.choose(cards),y);
    if (tag==="identity") assert.deepEqual(x,y);
    changed+=+(x.clue!==y.clue||x.number!==y.number);
  }
  return {checked,lower,higher,hazardViolations:0,changed};
}

const result=mode==="legacy"?await legacy():mode==="scores"?await scores():
  ["four","mixed"].includes(mode)?await contrast(mode==="four"):
  ["guided","padova"].includes(mode)?await guided(mode==="padova"):null;
assert.ok(result);
console.log(mode,tag,result);
save(root+"parity-"+mode+"-"+tag+".json",JSON.stringify(result)+"\n");
