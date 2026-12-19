// Test future groups and a separately trained human-clue opinion on top of
// the four-model shortlist. Neither can restore an option rejected by it.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { BOARD_ORDER, createGeneratedBoardState } from "../../src/board-share.js";
import { LANGUAGE, WORD_SET } from "../../src/word-data.js";
import { isForbiddenClue } from "../../src/model.js";
import { choiceWeights, loadSearch, outcomes } from "./listener-search.mjs";
import { choose, index } from "./opening-owners.mjs";

const hash=x=>createHash("sha256").update(x).digest("hex");
const read=f=>JSON.parse(readFileSync(f,"utf8"));
const home=".cache/strategy-study/mobile/norms/";
const out="docs/evaluations/association-study/";
const protocol=read(out+"portable-protocol.json");
const bank=readFileSync(home+"decision.bin");
const lookup=read(home+"lookup.json");
const header=read(home+"decision.json");
assert.equal(header.model,"mobileNorms");
assert.equal(bank.length,12000000);
assert.equal(hash(bank),header.hash);
assert.equal(header.hash,read(out+"portable-decisions.json").files.bank);
assert.equal(hash(readFileSync(home+"lookup.json")),header.lookup);
assert.deepEqual(lookup.clues,index.clues);
const cues=new Map(lookup.clues.map((c,i)=>[c,i]));
const columns=new Map(lookup.cards.map((w,i)=>[w.toUpperCase(),i]));

// Given a public clue and public cards, forecast guess weights without a key.
function forecast(clue,words){
  const start=400*cues.get(clue);
  const x=words.map(w=>(bank[start+columns.get(w)]-80)/16);
  assert.ok(x.every(Number.isFinite));
  return x;
}

function extraOpinion(list,cards){
  const words=cards.map(c=>c.word);
  const roles=cards.map(c=>c.team);
  const vet=roles.indexOf("assassin");
  const eligible=[];
  for(const item of list) {
    const z=forecast(item.clue,words);
    const floor=Math.min(...item.targets.map(t=>z[words.indexOf(t.word)]));
    const risk=outcomes(choiceWeights(z,1.65),roles,item.number);
    if(z[vet]>=floor-.7 || risk.vet>.025) continue;
    const gap=floor-Math.max(...z.filter((v,i)=>roles[i]!=="friendly"));
    const extra=risk.expected-1.35*risk.wrong-.5*risk.neutral-5.5*risk.vet
      +.04*Math.min(2,gap)+.04*Math.min(floor,6);
    // The extra signals include existing encoders. Limit the fifth opinion
    // to one vote and retain the other four models' hard vetoes.
    eligible.push({...item,utility:.8*item.utility+.2*extra,success:.8*item.success+.2*risk.success});
  }
  return eligible.length?eligible:list.filter(c=>c.number===1).slice().sort((x,y)=>x.vet-y.vet).slice(0,1);
}

// Best future discount for disjoint groups. Compress candidates with the
// same targets to one value. A single never saves an entire later turn.
function future(list,cards){
  const own=cards.filter(c=>c.team==="friendly");
  const bits=new Map(own.map((w,i)=>[w.word,1<<i]));
  const full=(1<<own.length)-1;
  const groups=new Float64Array(full+1);
  const masks=list.map(item=>{
    const mask=item.targets.reduce((v,t)=>v|bits.get(t.word),0);
    const credit=Math.min(item.number-1,Math.max(0,
      .7*(item.utility-1.25)+.3*(item.number-1)*item.success));
    groups[mask]=Math.max(groups[mask],credit);
    return mask;
  });
  const best=new Float64Array(full+1);
  for(let m=1;m<=full;m++) {
    best[m]=best[m&(m-1)];
    for(let sub=m;sub;sub=(sub-1)&m) {
      if(groups[sub]) best[m]=Math.max(best[m],groups[sub]+best[m^sub]);
    }
  }
  return list.map((item,j)=>({...item,
    utility:item.utility+.65*(best[full^masks[j]]-best[full])}));
}

const search=await loadSearch(".","four-legal",index.clues);
const prior=read(out+"sensitivity-protocol.json");
assert.deepEqual(search.identity.config,prior.candidates["four-legal"]);
assert.equal(search.identity.implementation,prior.hashes.implementation);
assert.equal(search.identity.manifest,prior.hashes.manifest);
const setup=(id)=>{
  const seed=Buffer.alloc(8);
  seed.write("CODE");
  seed.writeUInt32BE(id,4);
  const {cards,randomLayoutOrder}=createGeneratedBoardState(
    seed.toString("base64url"),BOARD_ORDER.RANDOM,WORD_SET.OFFICIAL,LANGUAGE.ENGLISH);
  return cards.slice().sort((x,y)=>randomLayoutOrder.indexOf(x.layoutId)-randomLayoutOrder.indexOf(y.layoutId));
};
// Check the seed conversion against an existing game before reading fresh positions.
const previous=read(".cache/strategy-study/partner/games/bge-small__same+fresh__10400-128.json");
const old=previous.policies.hybrid.gameResults[0].calibrationTurns[0].words;
const compact=cards=>cards.map(({word,team,layoutId})=>({word,team,layoutId}));
assert.deepEqual(compact(setup(10401)),compact(old));
const synthetic=["A","B","C","D"].map(word=>({word,team:"friendly"}));
const trial=(letters,utility)=>({targets:Array.from(letters,word=>({word})),number:letters.length,success:1,utility});
const demo=future([trial("BC",2.01),trial("AB",2),trial("CD",2)],synthetic);
assert.ok(demo[1].utility>demo[0].utility && demo[1].utility===demo[2].utility);
const rows=[];
for(let id=protocol.range[0];id<=protocol.range[1];id++){
  const cards=setup(id);
  const list=search.analyze(cards,[]).suggestions;
  const augmented=extraOpinion(list,cards);
  assert.ok(list.length && augmented.length);
  const methods={four:list,groups:future(list,cards),opinion:augmented,both:future(augmented,cards)};
  const options={};
  for(const [name,items] of Object.entries(methods)){
    const s=choose({suggestions:items.slice()});
    const targets=s.targets.map(t=>t.layoutId);
    assert.ok(!isForbiddenClue(s.clue,cards.map(w=>w.word)));
    assert.ok(targets.length===s.number && new Set(targets).size===s.number);
    assert.ok(targets.every(t=>cards.some(w=>w.layoutId===t && w.team==="friendly")));
    assert.ok(list.some(t=>t.clue===s.clue && t.number===s.number));
    options[name]={clue:s.clue,number:s.number,targets};
  }
  rows.push({id,words:compact(cards),options});
  if(rows.length%128===0) console.log(rows.length);
}
assert.equal(rows.length,512);
const record={selector:search.identity,bank:header.hash,protocol:hash(readFileSync(out+"portable-protocol.json")),
  source:hash(readFileSync(new URL(import.meta.url))),rows};
writeFileSync(home+"openings.json",JSON.stringify(record),{mode:0o600});
