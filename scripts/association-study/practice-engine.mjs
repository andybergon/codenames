// Portable, offline opening comparison. The input is an Owner's private
// board. No online guesser, user ID, training rows or learned responses.
import { analyzeEmbeddedBoard } from "../../src/model.js";
import { evaluateBotClue, PLAY_CLUE_POLICY } from "../../src/play/bots.js";
import { PLANS, search } from "./partner-plan.mjs";

export function createPracticeEngine({clues,frequencies,dimensions,quantization,words,conflicts},weights,bank) {
  if (![30000,100000].includes(clues.length) || words.length!==400 || new Set(words).size!==400 ||
      weights.length!==dimensions*clues.length || bank.length!==dimensions*400 ||
      dimensions!==384 || quantization.scale!==127 || conflicts.length!==words.length) {
    throw Error("Unexpected practice data");
  }
  const places = new Map(words.map((w,i)=>[w,i]));
  const vectors = new Map(words.map((w,i)=>[w,bank.subarray(i*dimensions,(i+1)*dimensions)]));
  const rows = new Map();
  const next = new Float32Array(256);
  for (let i=-128;i<=127;i++) next[i+128]=i/quantization.scale;
  function prepare(all,n) {
    // Group rows by the prefix already present. Smaller banks and re-used
    // cards cost nothing. A growing bank only needs the additional columns.
    const groups = new Map();
    for (const w of all) {
      const old = rows.get(w);
      const start = old?.values.length ?? 0;
      if (start>=n) continue;
      const values = new Float32Array(n);
      if (old) values.set(old.values);
      rows.set(w,{conflicts:conflicts[places.get(w)],values});
      if (!groups.has(start)) groups.set(start,[]);
      groups.get(start).push({x:vectors.get(w),values});
    }
    if (!groups.size) return;
    // Load each quantized weight once per eight cards. Use the same order
    // and float32-rounded codebook as the frozen planner's reference table.
    const block = new Float32Array(8*dimensions);
    const scores = new Float64Array(8);
    for (const [start,group] of groups) {
      for (let i=0;i<group.length;i+=8) {
        const width=Math.min(8,group.length-i);
        for (let j=0;j<width;j++) {
          const x=group[i+j].x;
          for (let d=0;d<dimensions;d++) block[d*8+j]=x[d];
        }
        for (let j=start;j<n;j++) {
          const offset=j*dimensions;
          let a=0,b=0,c=0,d=0,e=0,f=0,g=0,h=0;
          for (let k=0,v=0;k<dimensions;k++,v+=8) {
            const x=next[128+weights[offset+k]];
            a+=x*block[v];
            b+=x*block[v+1];
            c+=x*block[v+2];
            d+=x*block[v+3];
            e+=x*block[v+4];
            f+=x*block[v+5];
            g+=x*block[v+6];
            h+=x*block[v+7];
          }
          scores[0]=a; scores[1]=b; scores[2]=c; scores[3]=d;
          scores[4]=e; scores[5]=f; scores[6]=g; scores[7]=h;
          for(let k=0;k<width;k++) group[i+k].values[j]=scores[k];
        }
      }
    }
  }
  function choose(options) {
    const ranked=options.suggestions.sort((a,b)=>b.utility-a.utility);
    return ranked.find(s=>s.number>=2 && s.utility*100>=ranked[0].utility*100-10) ?? ranked[0];
  }
  const brief = s=>s && {clue:s.clue,number:s.number,targets:s.targets.map(t=>t.word)};
  return function compare(cards,n) {
    if (![3000,10000,20000,30000,100000].includes(n) || n>clues.length) throw Error("Unsupported clue count");
    const count = t=>cards.filter(c=>c.team===t).length;
    if (count("friendly")<1 || count("friendly")>9 || count("enemy")<1 || count("enemy")>9 ||
        count("neutral")>7 || count("assassin")!==1 || cards.length>25 ||
        ["friendly","enemy","neutral","assassin"].reduce((a,t)=>a+count(t),0)!==cards.length)
      throw Error("Enter 1 to 9 of your cards, 1 to 9 opponent cards, up to 7 neutral cards and one Vet. Use at most 25 cards.");
    if (new Set(cards.map(c=>c.word)).size!==cards.length) throw Error("Remove duplicate cards.");
    for (const {word} of cards) if (!places.has(word)) throw Error("Outside the English Core deck · "+word);
    const index={clues:clues.slice(0,n),frequencies:frequencies.slice(0,n),dimensions,
      quantization,vectors:weights.subarray(0,n*dimensions)};
    const active=cards.map(({word,team},layoutId)=>({word,team,layoutId}));
    const t0 = performance.now();
    const analysis = analyzeEmbeddedBoard(active,active.map(c=>vectors.get(c.word)),index,
      {limit:6,language:"en",excludedClues:[],similarityCalibration:{scale:1,offset:0}});
    const current = evaluateBotClue({analysis,ownRemaining:count("friendly"),opponentRemaining:count("enemy"),
      freshTargetCount:count("friendly"),policy:PLAY_CLUE_POLICY.HYBRID,multiTolerance:10}).selected;
    const t1 = performance.now();
    // Bound the cache to one hand, including when repeatedly shuffling.
    const all = new Set(active.map(c=>c.word));
    for (const word of rows.keys()) if (!all.has(word)) rows.delete(word);
    prepare(all,n);
    const t2 = performance.now();
    function pick(name,board,exclude) {
      return brief(choose(search(board,exclude,index.clues,rows,PLANS["plan-"+name])));
    }
    const greedy=pick("greedy",active,[]);
    const t3=performance.now();
    const plan=pick("wide",active,[]);
    const t4=performance.now();
    const roll = (key,first)=>{
      const turns=[];
      const used=[];
      let remaining=active;
      let s=first;
      while (s && turns.length<9) {
        turns.push(s);
        used.push(s.clue);
        remaining=remaining.filter(c=>!s.targets.includes(c.word));
        if (!remaining.some(c=>c.team==="friendly")) return {turns,complete:true};
        s=pick(key,remaining,used);
      }
      return {turns,complete:false};
    };
    return {current:brief(current),greedy:roll("greedy",greedy),plan:roll("wide",plan),
      ms:{current:t1-t0,prepare:t2-t1,greedy:t3-t2,plan:t4-t3}};
  };
}
