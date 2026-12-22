// Production specialization of the pinned four-legal policy. Keep the
// original study executable as an independent, complete ranking oracle.
import { resolve } from "node:path";
import { choiceWeights, VARIANTS } from "../scripts/association-study/listener-search.mjs";
import { buildClueLegalityFilter, normalizeTerm } from "../src/model.js";
import { blockedEnglishClues } from "../src/english-board.js";
import { blockedByWord, vocabularyHashes } from "../src/generated/english-checks.js";
import { sha256 } from "./play-pack.js";

const WIDTH = 64;
const MAX_COUNT = 4;
const MODELS = VARIANTS["four-legal"].models;
const byQuality = (a, b) => b.quality - a.quality || a.index - b.index;

export async function loadFourSearch(dir, info, clues, verified) {
  const n = clues.length;
  const ids = new Set(info.words);
  if (n !== 30000 || n !== info.count || info.wordsHash !== sha256(JSON.stringify(clues)) ||
      ids.size !== 400 || info.words.length !== 400) throw Error("Mismatched Four vocabulary");
  const checked = info.wordsHash === vocabularyHashes[n] && info.words.every(w => blockedByWord.has(w));
  const banks = [];
  for (const key of MODELS) {
    const { sha256, temperature } = info.tables[key];
    const data = await verified(resolve(dir, key + ".f32"), sha256);
    if (data.length !== 4 * n * ids.size || !(temperature > 0)) throw Error("Invalid listener table");
    const table = new Float32Array(data.buffer, data.byteOffset, data.length / 4);
    // Validate the rounded value, including any overflow, in the same pass.
    for (let j = 0; j < table.length; j++) {
      table[j] *= temperature;
      if (!Number.isFinite(table[j])) throw Error("Invalid listener evidence");
    }
    banks.push(table);
  }
  const rows = new Map(info.words.map((word, i) => [
    word, banks.map(bank => bank.subarray(i * n, (i + 1) * n)),
  ]));
  // Reuse public-word statistics, never roles or whole requests. At most
  // 64 x 30,000 x 2 doubles, independent of the number of users and games.
  const aggregates = new Map();
  function summary(word) {
    let result = aggregates.get(word);
    if (result) {
      aggregates.delete(word);
    } else {
      // Recycle the oldest buffers. The capacity exceeds the board size,
      // so a row read in this scan cannot be evicted during the scan.
      if (aggregates.size === 64) {
        const oldest = aggregates.keys().next().value;
        result = aggregates.get(oldest);
        aggregates.delete(oldest);
      } else {
        result = { mean: new Float64Array(n), spread: new Float64Array(n) };
      }
      const { mean, spread } = result;
      const [a, b, c, d] = rows.get(word);
      for (let j = 0; j < n; j++) {
        mean[j] = (a[j] + b[j] + c[j] + d[j]) / 4;
        spread[j] = .16 * (Math.max(a[j], b[j], c[j], d[j]) - Math.min(a[j], b[j], c[j], d[j]));
      }
    }
    aggregates.set(word, result);
    return result;
  }

  return function search(input, excluded) {
    const cards = input.filter(c => !c.done);
    const terms = excluded.map(normalizeTerm);
    let blocked;
    if (checked) {
      blocked = blockedEnglishClues(cards, terms, clues, blockedByWord);
    } else {
      const veto = buildClueLegalityFilter(cards.map(c => c.word), "en");
      const skip = new Set(terms);
      blocked = Uint8Array.from(clues, clue => skip.has(clue) || veto(clue));
    }
    const teams = cards.map(c => c.team);
    const vet = teams.indexOf("assassin");
    const evidence = cards.map(c => rows.get(c.word));
    const lanes = shortlist(cards, summary, blocked);
    const suggestions = [];
    let rescue;
    for (const lane of lanes) {
      for (const option of lane) {
        const result = evaluate(option, evidence, cards, teams, vet, clues[option.index]);
        if (!result) continue;
        if (!result.unsafe) suggestions.push(result);
        else if (!rescue || result.vet < rescue.vet ||
            (result.vet === rescue.vet && result.utility > rescue.utility)) rescue = result;
      }
    }
    if (!suggestions.length && rescue) suggestions.push({ ...rescue, rescued: true });
    return suggestions;
  };
}

function shortlist(cards, summary, blocked) {
  const friendly = [];
  const danger = new Float64Array(blocked.length).fill(-Infinity);
  for (let i = 0; i < cards.length; i++) {
    const { team, word } = cards[i];
    const { mean, spread } = summary(word);
    if (team === "friendly") {
      friendly.push({ i, mean, spread });
    } else {
      const penalty = team === "assassin" ? .75 : team === "enemy" ? .2 : 0;
      for (let j = 0; j < danger.length; j++) {
        danger[j] = Math.max(danger[j], mean[j] + penalty + spread[j]);
      }
    }
  }
  const count = Math.min(MAX_COUNT, friendly.length);
  const lanes = Array.from({ length: count }, () => []);
  const floor = new Float64Array(count).fill(-Infinity);
  const values = new Float64Array(MAX_COUNT);
  for (let j = 0; j < blocked.length; j++) {
    if (blocked[j]) continue;
    // Quality uses only the top four values. Pass the lower value on to
    // the next position without tracking identities across all 30k clues.
    let a = -Infinity, b = -Infinity, c = -Infinity, d = -Infinity;
    for (let i = 0; i < friendly.length; i++) {
      const row = friendly[i], v = row.mean[j] - row.spread[j];
      const second = Math.min(a, v);
      a = Math.max(a, v);
      const third = Math.min(b, second);
      b = Math.max(b, second);
      const fourth = Math.min(c, third);
      c = Math.max(c, third);
      d = Math.max(d, fourth);
    }
    values[0] = a;
    values[1] = b;
    values[2] = c;
    values[3] = d;
    let total = 0;
    for (let k = 0; k < count; k++) {
      total += values[k];
      const quality = .8 * values[k] + .4 * total / (k + 1) - danger[j];
      if (quality <= floor[k]) continue;
      const lane = lanes[k];
      lane.push({ index: j, quality });
      if (lane.length === 2 * WIDTH) {
        lane.sort(byQuality);
        lane.length = WIDTH;
        floor[k] = lane.at(-1).quality;
      }
    }
  }
  // Recover targets only for surviving clues. Stable sort preserves card
  // order for equal evidence, matching the reference's insertion order.
  return lanes.map((lane, k) => {
    const top = lane.sort(byQuality).slice(0, WIDTH);
    for (const option of top) {
      const j = option.index;
      option.targets = friendly.slice().sort((x, y) =>
        (y.mean[j] - y.spread[j]) - (x.mean[j] - x.spread[j])).slice(0, k + 1).map(x => x.i);
    }
    return top;
  });
}

// The sequence of possible friendly picks depends only on how many are
// left and the declared number. Encode (depth, index) in one byte. For the
// largest legal turn the reference visits 9 + 72 + 504 + 3024 prefixes.
const paths = new Map();
function pickOrder(length, count) {
  const key = length * 10 + count;
  if (!paths.has(key)) {
    const order = [];
    function visit(depth, taken) {
      for (let i = 0; i < length; i++) {
        if (taken & (1 << i)) continue;
        order.push(depth * 16 + i);
        if (depth + 1 < count) visit(depth + 1, taken | (1 << i));
      }
    }
    visit(0, 0);
    paths.set(key, Uint8Array.from(order));
  }
  return paths.get(key);
}

// Keep the depth-first arithmetic order from listener-search.outcomes.
// No weighting, probability or role assignment survives this call.
export function prefixRisk(weights, teams, count) {
  const friendly = [];
  let wrong = 0, neutral = 0, vet = 0;
  for (let i = 0; i < weights.length; i++) {
    switch (teams[i]) {
      case "friendly": friendly.push(weights[i]); break;
      case "enemy": wrong += weights[i]; break;
      case "neutral": neutral += weights[i]; break;
      case "assassin": vet += weights[i]; break;
      default: throw Error("Invalid role");
    }
  }
  const danger = wrong + neutral + vet;
  if (!danger || count < 1 || count > MAX_COUNT || count > friendly.length || friendly.length > 9) {
    throw Error("Invalid Four risk calculation");
  }
  const order = pickOrder(friendly.length, count);
  const totals = [friendly.reduce((s, v) => s + v, danger), 0, 0, 0];
  const probability = [1, 0, 0, 0];
  let expected = 0, success = 0;
  for (let j = 0; j < order.length; j++) {
    const step = order[j], depth = step >>> 4;
    const value = friendly[step & 15];
    const next = probability[depth] * value / totals[depth];
    expected += next;
    if (depth + 1 === count) success += next;
    else {
      totals[depth + 1] = totals[depth] - value;
      probability[depth + 1] = next;
    }
  }
  const fraction = Math.max(0, 1 - success) / danger;
  return { expected, success, wrong: wrong * fraction, neutral: neutral * fraction, vet: vet * fraction };
}

// Only singles can be rescued. A multi-card veto is therefore terminal.
function evaluate({ index, targets }, evidence, cards, teams, vet, clue) {
  const number = targets.length;
  const floors = [];
  let unsafe = false;
  for (let m = 0; m < MODELS.length; m++) {
    let floor = Infinity;
    for (const target of targets) floor = Math.min(floor, evidence[target][m][index]);
    floors.push(floor);
    if (evidence[vet][m][index] >= floor - .7) unsafe = true;
    if (number > 1 && unsafe) return null;
  }
  let utility = 0, worst = Infinity, expected = 0, wrong = 0, success = 0;
  let margin = Infinity, maxVet = 0;
  for (let m = 0; m < MODELS.length; m++) {
    const floor = floors[m];
    let strongest = -Infinity;
    const scores = evidence.map(row => row[m][index]);
    for (let i = 0; i < teams.length; i++) {
      if (teams[i] !== "friendly") strongest = Math.max(strongest, scores[i]);
    }
    const risk = prefixRisk(choiceWeights(scores, 1.65), teams, number);
    if (risk.vet > .025) unsafe = true;
    if (number > 1 && unsafe) return null;
    const gap = floor - strongest;
    const value = risk.expected - 1.35 * risk.wrong - .5 * risk.neutral - 5.5 * risk.vet +
      .04 * Math.min(2, gap) + .04 * Math.min(floor, 6);
    utility += value;
    worst = Math.min(worst, value);
    expected += risk.expected;
    wrong += risk.wrong;
    success += risk.success;
    margin = Math.min(margin, gap);
    maxVet = Math.max(maxVet, risk.vet);
  }
  return { clue, number, targets: targets.map(i => ({ word: cards[i].word, layoutId: cards[i].layoutId })),
    utility: .65 * (utility / 4) + .35 * worst, expectedNet: expected / 4 - wrong / 4,
    success: success / 4, margin, unsafe, vet: maxVet };
}
