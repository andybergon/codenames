// Private analysis only. Neither roles nor intended targets enter a guess.
import assert from "node:assert/strict";
import { chooseFour } from "../../../server/partner-engine.js";
import { evaluateBotClue } from "../../../src/play/bots.js";
import { dotVectors } from "../../../src/play/concept-ranking.js";
import { settings, byWord } from "../italian-runtime.mjs";
import { model, search, folder, terms, read, floats, column, indexFor, links, getVectors } from "./frozen.mjs";

const filters = read(folder + "filters.json");
const geometry = read(folder + "geometry.json");
const inputs = ["e5", "gemma", "mpnet", "mini"];
export const partners = ["itbert", "use", "m3"];
const bank = new Map();
const get = (name, length) => {
  if (!bank.has(name)) bank.set(name, floats(name, length));
  return bank.get(name);
};
const evidence = new Map();
export function human(name = "native") {
  assert.ok(["native", "direct", "profile", "back"].includes(name));
  if (!evidence.has(name)) {
    const grid = new Map();
    for (const [i,j,x] of read(folder + name + ".json")) {
      assert.ok(i >= 0 && i < 30000 && j >= 0 && j < 800 && x > 0 && x <= 1);
      grid.set(i*800+j,x);
    }
    evidence.set(name, grid);
  }
  return evidence.get(name);
}

// Keep only originally public features, including at the API boundary.
function liveScore(i, j) {
  const full = get("operative", 30000 * 384);
  const vector = full.subarray(i*384, i*384+384);
  return links.score(i, j, dotVectors(vector, byWord.get(terms[j])));
}
export function rank(remaining, clue, partner, extra = null) {
  assert.ok(["same", ...partners].includes(partner) && (partner === "same" || !extra));
  const i = column(clue);
  assert.ok(i !== undefined);
  const m = partner === "same" ? null : get(partner);
  return remaining.map(({layoutId, word}) => {
    const j = column(word);
    assert.ok(j < 800);
    const k = i*800+j;
    const similarity = (m ? m[k] : liveScore(i,j)) + (extra ? extra.weight*(human(extra.source).get(k) ?? 0) : 0);
    return {layoutId, similarity};
  }).sort((a,b) => b.similarity-a.similarity);
}

function legality(cards, depth, excluded) {
  const blocked = new Uint8Array(depth);
  for (const {word} of cards) {
    for (const i of filters.blocked[column(word)]) if (i < depth) blocked[i] = 1;
  }
  for (const clue of excluded) {
    const i = column(clue);
    if (i < depth) blocked[i] = 1;
  }
  return blocked;
}

const indexes = new Map();
export function analyzeFixed(cards, depth, excludedClues, signal) {
  if (!indexes.has(depth)) indexes.set(depth, indexFor(depth));
  const idx = indexes.get(depth);
  const workspace = new Map();
  const support = get("support"), danger = get("warning");
  const fixed = {
    legal(active, excluded) {
      const blocked = legality(active, depth, excluded);
      const legal = [];
      for (let i=0; i<depth; i++) if (!blocked[i]) legal.push(i);
      return legal;
    },
    lookup(active, legal) {
      const { warnings } = workspace.values().next().value;
      const cols = active.map(c => column(c.word));
      const out = new Float32Array(depth * cols.length);
      assert.equal(out.length, warnings.length);
      for (const i of legal) {
        const offset = i*800, dst = i*cols.length;
        for (let j=0; j<cols.length; j++) {
          const k = offset+cols[j];
          out[dst+j] = support[k];
          warnings[dst+j] = danger[k];
        }
      }
      if (signal) {
        // A strong production can also make a wrong card more tempting.
        // Never lower the original warning or penalize a missing association.
        const bonus = human(signal.source);
        const pos = new Map(cols.map((id,j) => [id,j]));
        for (const [key,x] of bonus) {
          const j = pos.get(key % 800);
          const i = Math.floor(key / 800);
          if (j === undefined || i >= depth) continue;
          const k = i*cols.length+j;
          out[k] += signal.weight*x;
          warnings[k] = Math.max(out[k], warnings[k] + signal.weight*x);
        }
      }
      return out;
    },
  };
  return model.analyzeBoard(cards, getVectors(cards), idx, {language:"it", limit:6, excludedClues}, workspace, fixed);
}

// Transform one card column at a time into the four reusable banks with
// contiguous clue rows. Only reference-bank statistics enter calibration.
const transformed = new Map();
function readingsFor(depth, spec) {
  const { signal, scale = .94, meaning = 0 } = spec;
  const key = JSON.stringify([depth, signal ?? null, scale, meaning]);
  if (transformed.has(key)) return transformed.get(key);
  // A single worker handles one pair of Owners. Bound memory on wider sweeps.
  if (transformed.size === 2) transformed.delete(transformed.keys().next().value);
  const adjustments = signal && human(signal.source);
  const boost = (signal?.weight ?? 0) * 10;
  const guide = meaning && get("support");
  const banks = inputs.map(name => {
    const m = get(name);
    const {mean,sd} = geometry[name];
    const factor = scale/sd;
    const table = Array.from({length:800}, () => new Float32Array(depth));
    for (let i=0; i<depth; i++) {
      for (let j=0; j<800; j++) {
        const k = i*800+j;
        const z = (m[k]-mean)*factor;
        // A constrained variant discounts unsupported links in the search
        // itself. The raw variant uses the same formula at every depth.
        table[j][i] = meaning ? z + meaning*Math.max(-2, Math.min(1.5, 6*guide[k]-z*.55)) : z;
      }
    }
    for (let j=0; j<800; j++) {
      for (const i of filters.shape[j]) if (i < depth) table[j][i] -= 2.3;
    }
    if (adjustments) for (const [k,v] of adjustments) {
      const i = Math.floor(k / 800);
      if (i < depth) table[k % 800][i] += boost*v;
    }
    return table;
  });
  transformed.set(key, banks);
  return banks;
}

function analyzeFour(cards, depth, excluded, spec, banks) {
  const active = cards.filter(c => !c.done);
  const blocked = legality(active, depth, excluded);
  const readings = banks.map(table => active.map(c => table[column(c.word)]));
  const getScores = readings.map(rows => i => rows.map(row => row[i]));
  const config = { ...search.BASIC, models:inputs, earlyLegal:true, ...spec.policy };
  const temperatures = inputs.map(m => (spec.scale ?? .94)/geometry[m].sd);
  const lanes = search.shortlist(active, readings, terms.slice(0,depth), config,
    new Set(), clue => blocked[column(clue)] !== 0);
  const suggestions = [], rescue = [];
  for (const lane of lanes) {
    for (const item of lane) {
      const i = item.index;
      const c = {clue:terms[i], ...search.evaluate(item,getScores,active,config,temperatures)};
      if (spec.check && c.number >= 2) {
        // Predict early passing on the least obvious card, without access to
        // the transfer partners. Use only the known in-product operative.
        const floor = Math.min(...item.targets.map(t => get("guess")[i*800+column(active[t].word)]));
        c.utility -= spec.check / (1 + Math.exp((floor - .27)*44));
      }
      if (!c.unsafe) suggestions.push(c);
      else if (c.number === 1) rescue.push(c);
    }
  }
  if (!suggestions.length && rescue.length) {
    rescue.sort((a,b) => a.vet-b.vet || b.utility-a.utility);
    suggestions.push({...rescue[0], rescued:true});
  }
  return {suggestions};
}

export function owner(spec) {
  const {depth, four, signal} = spec;
  assert.ok([10000,30000].includes(depth));
  const banks = four && readingsFor(depth,spec);
  return (cards, teamClues=[], missed=[], pairs=false) => {
    const left = cards.filter(c => !c.done);
    const count = t => left.filter(c => c.team === t).length;
    const ownRemaining = count("friendly"), opponentRemaining = count("enemy");
    const analysis = four ? analyzeFour(cards, depth, teamClues, spec,banks)
      : analyzeFixed(cards, depth, teamClues, signal);
    const {cluePolicy:policy, multiTolerance:tolerance, missedTargetTiming:timing, clueRepeatPolicy} = settings;
    function select(pairOnly) {
      const suggestions = pairOnly ? analysis.suggestions.filter(c => c.number === 2) : analysis.suggestions;
      if (pairOnly && !suggestions.length) return null;
      const picked = four
        ? chooseFour(suggestions, {cards, missed, timing, tolerance}).selected
        : evaluateBotClue({analysis:{...analysis, suggestions}, ownRemaining, opponentRemaining, policy,
            multiTolerance:tolerance, missedTargetLayoutIds:missed, missedTargetTiming:timing,
            teamClues, clueRepeatPolicy, freshTargetCount:ownRemaining-missed.length}).selected;
      assert.ok(picked);
      const {clue,number,targets} = picked;
      const id = column(clue);
      assert.ok(id < depth && !teamClues.includes(clue));
      assert.ok(!model.isForbiddenClue(clue,left.map(c => c.word),{language:"it"}));
      assert.equal(targets.length,number);
      const intended = targets.map(t => t.layoutId);
      assert.ok(intended.every(t => left.some(c => c.layoutId === t && c.team === "friendly")));
      const weak = targets.map(t => ({id:t.layoutId, score:get("e5")[id*800+column(t.word)]}))
        .sort((a,b) => a.score-b.score)[0].id;
      return {clue, number, intended, weak, extra:id >= 10000,
        rescue:Boolean(picked.rescued || picked === analysis.botFallback)};
    }
    const result = select(false);
    if (pairs) result.pair = select(true);
    return result;
  };
}
