// A known, deterministic BGE guessing partner allows a different optimization.
// The guesser still ranks public words only. The Owner finds friendly prefixes
// and keeps groups of cards together when that can save a future turn.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { normalizeTerm } from "../../src/model.js";
import { operativeGuessThresholds } from "../../src/play/bots.js";
import { CONCEPT_ACTIVATION_CEILING } from "../../src/play/concept-ranking.js";

const sha = value=>createHash("sha256").update(value).digest("hex");
const basic = { models:["bge"], shortlist:126, maxCount:4, plan:true, slack:.015, separation:.02 };
export const PLANS = {
  "plan-greedy": {...basic,plan:false},
  "plan-cover": {...basic},
  "plan-room": {...basic,slack:.035,separation:.055},
  "plan-wide": {...basic,maxCount:6},
  "plan-loose": {...basic,slack:.002,separation:.009},
};

// Costs hold the hazards fixed, never count a shared card twice and allow
// separate last-turn choices. We replan after each turn. The estimate ignores
// newly legal clues, missed guesses and changes from the other team's turn.
export function remainingTurns(size, regular, finishing) {
  const count = 1<<size;
  const best = new Float64Array(count);
  for (let mask=1; mask<count; mask++) {
    // At worst budget a single for each unpaired card.
    let turns = best[mask&(mask-1)]+1;
    if (finishing[mask]) turns = 1;
    else for (let part=mask; part; part=(part-1)&mask) {
      if (regular[part]) turns = Math.min(turns,1+best[mask^part]);
    }
    best[mask] = turns;
  }
  return best;
}

function thresholds(number, own, opponent, slack) {
  return Array.from({length:number},(_,i)=>{
    const t = operativeGuessThresholds({aggression:"dynamic",clueNumber:number,
      guessesMade:i,ownRemaining:own-i,opponentRemaining:opponent});
    // Keep multi-card clues out of the region in which the concept bridge
    // can change the order of the remaining guesses.
    return {minimum:Math.max(t.minimumSimilarity,number>1 ? CONCEPT_ACTIVATION_CEILING : 0)+slack,
      gap:t.minimumGap};
  });
}

function qualifies(values,n,hazard,limits,slack) {
  for (let k=0;k<n;k++) {
    if (values[k]<limits[k].minimum) return false;
    const next = Math.max(hazard,values[k+1]);
    // Close ordering between two friendly targets is harmless unless the
    // player's gap test would stop the turn.
    if (limits[k].gap>0 && values[k]-next<limits[k].gap+slack*.3) return false;
  }
  return true;
}

export function search(input, excluded, clues, lookup, config) {
  const active = input.filter(card=>!card.done);
  const own = active.filter(c=>c.team==="friendly");
  const others = active.filter(c=>c.team!=="friendly");
  const n = own.length, opponent = others.filter(c=>c.team==="enemy").length;
  if (!n || !opponent || n>9 || active.length>25 || !others.some(c=>c.team==="assassin")) {
    throw new Error("Expected an active English Core board");
  }
  const sources = [...own,...others].map(c=>lookup.get(c.word));
  if (sources.some(x=>!x)) throw new Error("Unsupported card");
  const {slack,separation} = config;
  const stop = Math.min(config.maxCount,n);
  const limits = Array.from({length:stop+1},(_,k)=>({
    current:thresholds(k,n,opponent,slack),final:thresholds(k,k,opponent,slack),
    normal:thresholds(k,k+1,opponent,slack),
  }));
  const skip = new Uint8Array(clues.length);
  for (const row of sources) for (const i of row.conflicts) skip[i] = 1;
  const rows = sources.map(x=>x.values);
  const repeats = new Set(excluded.map(normalizeTerm));
  const maskCount = 1<<n;
  const regular = new Uint8Array(maskCount);
  const finishing = new Uint8Array(maskCount);
  const groups = new Map();
  const values = new Float64Array(n+1), order = new Uint8Array(n);
  values[n] = -Infinity;
  for (let j=0;j<clues.length;j++) {
    if (skip[j] || repeats.has(clues[j])) continue;
    let hazard=-Infinity,vet=-Infinity;
    for (let i=0;i<others.length;i++) {
      const value = rows[n+i][j];
      if (others[i].team==="assassin") vet = value;
      hazard = Math.max(hazard,value);
    }
    let peak=-Infinity;
    for (let i=0;i<n;i++) peak=Math.max(peak,rows[i][j]);
    if (peak<Math.max(.07+slack,hazard+separation,vet+.08)) continue;
    for (let i=0;i<n;i++) {
      const v = rows[i][j];
      let at = i;
      while (at>0 && v>values[at-1]) {
        values[at]=values[at-1];
        order[at]=order[at-1];
        at--;
      }
      values[at]=v;
      order[at]=i;
    }
    let mask=0, sum=0;
    for (let k=1;k<=stop;k++) {
      const weak=values[k-1], margin=weak-hazard;
      if (margin<separation || weak<vet+.08) break;
      mask |= 1<<order[k-1];
      sum += weak;
      const t=limits[k];
      if (config.plan) {
        if (qualifies(values,k,hazard,t.final,slack)) finishing[mask] = 1;
        if (qualifies(values,k,hazard,t.normal,slack)) regular[mask] = 1;
      }
      if (!qualifies(values,k,hazard,t.current,slack)) continue;
      const quality = .45*weak+.2*sum/k+.35*margin;
      if (quality<=(groups.get(mask)?.quality ?? -Infinity)) continue;
      groups.set(mask,{clue:clues[j],number:k,margin,quality,targets:Array.from(order.subarray(0,k),
        i=>({word:own[i].word,layoutId:own[i].layoutId}))});
    }
  }
  const costs = config.plan ? remainingTurns(n,regular,finishing) : null;
  const suggestions = [];
  for (const [mask,pick] of groups) {
    const left = costs ? costs[(maskCount-1)^mask] : 0;
    // Prefer a lower turn count, then clear the longer group first. Keep
    // the same 10-point tolerance and previous-target policy as the control.
    const utility = -10*left + pick.number + .25*pick.quality;
    suggestions.push({...pick,expectedNet:pick.number,utility,success:1,vet:0});
  }
  return {suggestions};
}

export async function loadSearch(root, name, clues) {
  if (!Object.hasOwn(PLANS,name)) throw Error("Unknown known-partner plan");
  const size=clues.length;
  if (![3000,10000,20000,30000,100000].includes(size)) throw Error("Unexpected clue bank size");
  const dir=resolve(root,".cache/strategy-study/partner",size===30000 ? "." : String(size));
  const bytes=await readFile(resolve(dir,"manifest.json"));
  const info=JSON.parse(bytes);
  const file=await readFile(resolve(dir,"similarity.f32"));
  if (sha(JSON.stringify(clues))!==info.clues ||
      info.words.length!==400 || new Set(info.words).size!==400 ||
      file.length!==400*size*4 || sha(file)!==info.table) {
    throw Error("Unexpected known-partner table");
  }
  const table=new Float32Array(file.buffer,file.byteOffset,file.length/4);
  if (!table.every(Number.isFinite)) throw Error("Invalid BGE score");
  const lookup=new Map(info.words.map((word,i)=>[word,{
    conflicts:info.conflicts[i],values:table.subarray(i*size,(i+1)*size)}]));
  const config=PLANS[name];
  const identity={selector:name,transport:"local",search:"known-partner-prefix-v1",config,
    manifest:sha(bytes),implementation:sha(await readFile(new URL(import.meta.url)))};
  return {identity,analyze:(cards,excluded)=>search(cards,excluded,clues,lookup,config),close(){}};
}
