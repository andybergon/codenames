// Offline Owner policies. Predicted listeners receive similarities only.
// Only the Owner uses the key to evaluate consequences of a predicted ordering.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { buildClueLegalityFilter, normalizeTerm } from "../../src/model.js";

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const FOUR = ["bge", "gemini", "mini", "gemma"];
const BASIC = { models: ["bge", "gemini"], gate: true, risk: .35, sharpness: 1.65,
  shortlist: 64, maxCount: 4, hazardWeight: 5.5 };
export const VARIANTS = {
  "single": { models: ["bge"] },
  "mean": { pooled: true, gate: false, risk: 0 },
  "utility": { gate: false, risk: 0 },
  "guard": { risk: 0 },
  "robust": {},
  "links": { models: ["bge", "linked"] },
  "three": { models: ["bge", "gemini", "mini"] },
  "three-links": { models: ["bge", "linked", "mini"] },
  "careful": { sharpness: 1.25 },
  "fast": { sharpness: 2 },
  "pairs": { models:["bge","linked","mini"], pairBonus:.22 },
  "strong": { models:["bge","linked","mini"], pairBonus:.20, emphasis:.18 },
  "pace": { models:["bge","linked","mini"], pairBonus:.32, emphasis:.25, sharpness:1.9 },
  "reliable": { models:["bge","linked","mini"], pairBonus:.27, emphasis:.2, maxCount:3, support:true },
  "reliable-two": { models:["bge","gemini"], pairBonus:.27, emphasis:.2, maxCount:3, support:true },
  "reliable-plain": { models:["bge","gemini","mini"], pairBonus:.27, emphasis:.2, maxCount:3, support:true },
  "shared": { models:["bge","gemini","mini"], pairBonus:.25, emphasis:.18, support:true, maxCount:3, sharpness:2 },
  "balance": { models:["bge","linked","mini"], pairBonus:.48, emphasis:.15, maxCount:3, sharpness:1.9 },
  "balance-plain": { models:["bge","gemini","mini"], pairBonus:.48, emphasis:.15, maxCount:3, sharpness:1.9 },
  "balance-two": { pairBonus:.48, emphasis:.15, maxCount:3, sharpness:1.9 },
  "supported": { models:["bge","linked","mini"], pairBonus:.85, emphasis:.1, support:true, maxCount:3, sharpness:1.9 },
  "supported-plain": { models:["bge","gemini","mini"], pairBonus:.85, emphasis:.1, support:true, maxCount:3, sharpness:1.9 },
  "balanced-pair": { models:["bge","linked","mini"], pairBonus:.32, emphasis:.13, maxCount:2, sharpness:2 },
  "joint": { models:["bge","linked","mini"], pairBonus:.30, emphasis:.12, maxCount:3, sharpness:1.9, joint:true },
  "anchor": { models:["bge","gemini","mini"], pairBonus:.60, emphasis:.12, maxCount:3, sharpness:1.9, anchor:true },
  "anchor-links": { models:["bge","linked","mini"], pairBonus:.60, emphasis:.12, maxCount:3, sharpness:1.9, anchor:true },
  "anchor-two": { pairBonus:.60, emphasis:.12, maxCount:3, sharpness:1.9, anchor:true },
  "anchor-loose": { models:["bge","gemini","mini"], pairBonus:.80, emphasis:.12, maxCount:3, sharpness:1.9, anchor:true },
  "anchor-select": { models:["bge","gemini","mini"], pairBonus:.45, emphasis:.12, maxCount:3, sharpness:1.9, anchor:true },
  "confident": { models:["bge","gemini","mini"], pairBonus:1.35, emphasis:.12, maxCount:3, sharpness:1.9, anchor:true },
  "confident-links": { models:["bge","linked","mini"], pairBonus:1.35, emphasis:.12, maxCount:3, sharpness:1.9, anchor:true },
  "stretch": { models:["bge","gemini","mini"], pairBonus:1.9, emphasis:.12, maxCount:3, sharpness:1.9, anchor:true },
  "flex": { models:["bge","gemini","mini"], pairBonus:1.15, emphasis:.12, maxCount:3, sharpness:1.9, anchor:true, shortlist:160 },
  "recognition": { models:["bge","gemini","mini"], recognition:.8 },
  "recognition-links": { models:["bge","linked","mini"], recognition:.8 },
  "familiar": { models:["bge","gemini","mini"], recognition:.8, familiar:.14 },
  "prefix": { models:["bge","gemini","mini"], recognition:1.3, align:.5, sharpness:1.9, pairBonus:.35 },
  "prefix-bge": { models:["bge","gemini","mini"], recognition:.8, align:1.5, sharpness:1.9, pairBonus:.65 },
  "prefix-local": { models:["bge","mini"], recognition:.8, align:1, sharpness:1.9, pairBonus:.55 },
  "three-local": { models:["bge","mini"] },
  "local-gemma": { models:["bge","gemma","mini"] },
  "google": { models:["bge","gemma","gemini"] },
  "four": { models:FOUR },
  "four-byte": { models:FOUR, packed:true },
  "four-legal": { models:FOUR, earlyLegal:true },
  "four-pace": { models:FOUR, earlyLegal:true, pairBonus:.35 },
  "four-race": { models:FOUR, earlyLegal:true, urgency:.5 },
  "four-chase": { models:FOUR, earlyLegal:true, urgency:.85 },
  "local-race": { models:["bge","gemma","mini"], earlyLegal:true, urgency:.5 },
  "four-pair": { models:["bge","gemini","mini","gemma"], recognition:.2, pairBonus:.35, sharpness:1.9 },
  "handoff": { models:["bge","gemini","mini"], recognition:.18, align:.35, pairBonus:.35, sharpness:1.9 },
  "cooperate": { models:["bge","gemini","mini"], recognition:.15, align:.8, pairBonus:1.18, sharpness:2 },
  "sprint": { models:["bge","gemini","mini"], recognition:.12, align:1.1, pairBonus:1.98, sharpness:2.4 },
  "steady": { models:["bge","gemini","mini"], recognition:.22, pairBonus:.16 },
};

export function choiceWeights(scores, sharpness) {
  const max = Math.max(...scores);
  return scores.map(score => Math.exp((score - max)*sharpness));
}

// Plackett-Luce sampling without replacement stops at the first non-friendly.
// Only friendly picks advance the recursion. All hazards keep their weights.
export function outcomes(weights, teams, count) {
  let wrong = 0, neutral = 0, vet = 0;
  const friendly = [];
  weights.forEach((value, i) => {
    switch (teams[i]) {
      case "friendly": friendly.push(value); break;
      case "enemy": wrong += value; break;
      case "neutral": neutral += value; break;
      case "assassin": vet += value; break;
      default: throw Error("Unknown role");
    }
  });
  const danger = wrong + neutral + vet;
  if (!danger || count < 1 || count > friendly.length || friendly.length > 9) {
    throw Error("Invalid risk calculation");
  }
  let expected = 0;
  let success = 0;
  function branch(total, probability, remaining, taken) {
    for (let i=0; i<friendly.length; i++) {
      if (taken & (1 << i)) continue;
      const next = probability * friendly[i] / total;
      expected += next;
      if (remaining === 1) success += next;
      else branch(total - friendly[i], next, remaining - 1, taken | (1 << i));
    }
  }
  branch(friendly.reduce((sum, p) => sum + p, danger), 1, count, 0);
  const fraction = Math.max(0, 1-success)/danger;
  return { expected, success, wrong:wrong*fraction, neutral:neutral*fraction, vet:vet*fraction };
}

function evaluate(option, getScores, cards, config, temperatures) {
  const teams = cards.map(c => c.team);
  const vet = teams.indexOf("assassin");
  const count = option.targets.length;
  const opinions = getScores.map(read => read(option.index));
  const outcomesByModel = opinions.map((scores, model) => {
    const risk = outcomes(choiceWeights(scores, config.sharpness), teams, count);
    const floor = Math.min(...option.targets.map(i => scores[i]));
    const strongest = Math.max(...scores.map((v, i) => teams[i] === "friendly" ? -Infinity : v));
    const gap = floor-strongest;
    const unsafe = vet >= 0 && (scores[vet] >= floor - .7 || risk.vet > .025);
    // Confidence in the weakest intended association discourages a large
    // declaration justified only by one easy card and many long-tail guesses.
    const support = config.support
      ? option.targets.map(i => scores[i]).sort((a,b) => b-a).slice(1)
          .reduce((acc, s) => acc + 1/(1+Math.exp((s-3.6)*2)), 0)
      : 0;
    // Approximate whether a listener will keep guessing. Only the Owner's
    // own prediction banks are used, regardless of which partner is measured.
    const acceptance = config.recognition && count > 1
      ? option.targets.map(i => scores[i]/temperatures[model]).sort((a,b) => b-a).slice(1)
          .reduce((acc, s) => acc + 1/(1+Math.exp((s-.26)*36)), 0)
      : 0;
    const utility = risk.expected - 1.35*risk.wrong - .5*risk.neutral - config.hazardWeight*risk.vet
      + .04*Math.min(2, gap) + .04*Math.min(floor, 6) - .55*support
      - (config.recognition ?? 0)*acceptance - (config.familiar ?? 0)*option.index/30000
      + (count > 1 ? config.pairBonus ?? 0 : 0)
      + (config.emphasis ?? 0)*Math.min(config.joint && count === 1 ? 0 : 1.75, floor-3.6);
    return { ...risk, utility, unsafe, gap };
  });
  const mean = name => outcomesByModel.reduce((s, o) => s+o[name], 0)/outcomesByModel.length;
  const worst = name => Math.min(...outcomesByModel.map(o => o[name]));
  return {
    number: count, targets: option.targets.map(i => ({word:cards[i].word, layoutId:cards[i].layoutId})),
    utility: (1-config.risk)*mean("utility") + config.risk*worst("utility"),
    expectedNet: mean("expected") - mean("wrong"),
    success: mean("success"), margin: worst("gap"),
    unsafe: config.gate && outcomesByModel.some(o => o.unsafe),
    vet: Math.max(...outcomesByModel.map(o => o.vet)),
  };
}

function shortlist(cards, readings, clues, config, excluded, forbidden) {
  const friendly = [], hazards = [];
  cards.forEach((card, i) => (card.team === "friendly" ? friendly : hazards).push(i));
  const limit = Math.min(config.maxCount, friendly.length);
  const lanes = Array.from({length:limit}, () => []);
  const best = new Int32Array(friendly.length), values = new Float64Array(friendly.length);
  const floor = new Float64Array(limit).fill(-Infinity);
  const width = config.shortlist;
  const means = cards.map((_, i) => readings.map(table => table[i]));
  const n = readings.length;
  const scores = new Float64Array(cards.length);
  const spreads = new Float64Array(cards.length);
  for (let j=0; j<clues.length; j++) {
    for (let i=0; i<cards.length; i++) {
      let sum = 0, lo = Infinity, hi = -Infinity;
      for (let m=0; m<n; m++) {
        const s = means[i][m][j];
        sum += s;
        lo = Math.min(lo,s);
        hi = Math.max(hi,s);
      }
      scores[i] = sum/n;
      spreads[i] = hi-lo;
    }
    let danger = -Infinity;
    for (const i of hazards) {
      const penalty = cards[i].team === "assassin" ? .75 : cards[i].team === "enemy" ? .2 : 0;
      danger = Math.max(danger, scores[i]+penalty+.16*spreads[i]);
    }
    let seen = 0;
    for (const i of friendly) {
      const v = scores[i] - .16*spreads[i];
      let at = seen++;
      while (at > 0 && v > values[at-1]) {
        values[at] = values[at-1];
        best[at] = best[at-1];
        at--;
      }
      values[at] = v;
      best[at] = i;
    }
    let total = 0, checked = false;
    for (let k=0; k<limit; k++) {
      total += values[k];
      const quality = .8*values[k] + .4*total/(k+1) - danger;
      if (quality <= floor[k] || excluded.has(clues[j])) continue;
      if (config.earlyLegal && !checked) {
        if (forbidden(clues[j])) break;
        checked = true;
      }
      const lane = lanes[k];
      lane.push({index:j, quality, targets:Array.from(best.subarray(0,k+1))});
      if (lane.length === 2*width) {
        lane.sort((a,b) => b.quality-a.quality || a.index-b.index);
        lane.length = width;
        floor[k] = lane.at(-1).quality;
      }
    }
  }
  return lanes.map(l => l.sort((a,b) => b.quality-a.quality || a.index-b.index).slice(0,width));
}

export async function loadSearch(root, name, clues) {
  if (!Object.hasOwn(VARIANTS,name)) throw Error("Unknown research policy");
  const config = {...BASIC,...VARIANTS[name]};
  const dir = resolve(root,".cache/strategy-study/owner");
  const bytes = await readFile(resolve(dir,"manifest.json"));
  const info = JSON.parse(bytes);
  const n = clues.length;
  if (n !== 30000 || n !== info.count || sha(JSON.stringify(clues)) !== info.wordsHash ||
      info.words.length !== 400 || new Set(info.words).size !== 400) {
    throw Error("Mismatched English 30k listener tables");
  }
  const compact = config.packed
    ? (await import("./owner-pack.mjs")).openCompactOwner(root, info, config.models)
    : null;
  const banks = [];
  for (const key of compact ? [] : config.models) {
    const data = await readFile(resolve(dir,key+".f32"));
    const {sha256,temperature} = info.tables[key];
    if (sha(data)!==sha256 || data.length !== 4*n*info.words.length || !(temperature > 0)) {
      throw Error("Mismatched listener table");
    }
    const raw = new Float32Array(data.buffer, data.byteOffset, data.length/4);
    for (let j=0; j<raw.length; j++) raw[j] *= temperature;
    if (!raw.every(Number.isFinite)) throw Error("Invalid listener evidence");
    banks.push(raw);
  }
  if (config.pooled) {
    for (let i=0; i<banks[0].length; i++) banks[0][i] = (banks[0][i]+banks[1][i])/2;
    banks.length = 1;
  }
  const words = new Map(info.words.map((word,i) => [word, banks.map(b => b.subarray(i*n,(i+1)*n))]));
  const temperatures = config.models.map(key => info.tables[key].temperature);
  const identity = { selector:name, transport:"local", search:"expected-friendly-prefix-v1", config,
    manifest:sha(bytes), implementation:sha(await readFile(new URL(import.meta.url))) };
  if (compact) {
    identity.pack = compact.manifestHash;
    identity.decoder = sha(await readFile(new URL("owner-pack.mjs", import.meta.url)));
  }
  function analyze(input, excludedClues, similarity) {
    const cards = input.filter(card => !card.done);
    const board = cards.map(c => c.word);
    if (!board.every(w => words.has(w))) throw Error("Unsupported board word");
    const table = compact ? compact.readWords(board) : words;
    const readings = Array.from({length:compact ? config.models.length : banks.length},
      (_,m) => board.map(w => table.get(w)[m]));
    const getScores = readings.map(rows => index => rows.map(row => row[index]));
    const excluded = new Set(excludedClues.map(normalizeTerm));
    const forbidden = buildClueLegalityFilter(board,"en");
    const lanes = shortlist(cards,readings,clues,config,excluded,forbidden);
    const own = cards.filter(c=>c.team==="friendly").length;
    const opponent = cards.filter(c=>c.team==="enemy").length;
    const pressure = Math.min(1, Math.max(0, (own-opponent+1)/4) + Math.max(0, 4-opponent)/4);
    const suggestions = [], blocked = [];
    for (const lane of lanes) {
      for (const item of lane) {
        const clue = clues[item.index];
        if (!config.earlyLegal && forbidden(clue)) continue;
        const candidate = {clue,...evaluate(item,getScores,cards,config,temperatures)};
        if (config.urgency && candidate.number > 1) {
          // Take more chances when trailing, near defeat, or able to finish.
          // This cannot override any listener's veto.
          candidate.utility += config.urgency * (.3 + .7*pressure);
          if (candidate.number === own) candidate.utility += .3*candidate.success;
        }
        if (config.anchor || config.align) {
          // A bot partner must recognize the complete prefix before its pass
          // threshold. The Owner sees only its own BGE index, never the evaluator.
          const own = cards.map(c => similarity(item.index, c.layoutId));
          const floor = Math.min(...item.targets.map(i => own[i]));
          const other = Math.max(...own.map((s, i) => item.targets.includes(i) ? -Infinity : s));
          if (config.align) {
            const threshold = candidate.number === 1 ? .1 : .26;
            candidate.utility -= config.align * (1/(1+Math.exp((floor-threshold)*80)) +
                                        1/(1+Math.exp((floor-other-.005)*80)));
          } else if (floor < (candidate.number === 1 ? .14 : .27) || floor-other < .025) {
            candidate.unsafe = true;
          }
        }
        if (!candidate.unsafe) suggestions.push(candidate);
        else if (candidate.number === 1) blocked.push(candidate);
      }
    }
    // With no safe declaration, rescue only a single, minimizing worst risk.
    if (!suggestions.length && blocked.length) {
      blocked.sort((a,b) => a.vet-b.vet || b.utility-a.utility);
      suggestions.push({...blocked[0], rescued: true});
    }
    return { suggestions };
  }
  return {identity,analyze,close:()=>compact?.close()};
}
