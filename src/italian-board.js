import { vectorizedDots } from "./candidate-dots.js";

// A caller owns one slot, holding only word geometry for the last Italian
// board. Neither the key, revealed status, clue history nor a ranking is cached.
const boards = new WeakMap();

export function createItalianBoardCache() {
  return {};
}

export function getItalianBoard(cache, entries, index, helpers) {
  const bank = index.italianBoard;
  if (!bank || index.clues.length !== 30_000 || entries.length > 25 ||
      (index.italianLinks !== bank.human && index.italianLinks !== bank.bot)) return null;
  const ids = entries.map(e => bank.human.id(e.word));
  if (new Set(ids).size !== ids.length || !ids.every(i => i < bank.checks.length)) return null;
  let board = boards.get(cache);
  if (!board?.matches(index, entries, ids)) {
    board = compile(entries, ids, index, helpers);
    boards.set(cache, board);
  }
  board.select(index.italianLinks === bank.human);
  // Restore column positions after reveals, side changes or layout reordering.
  entries.forEach((entry, i) => { entry.entryIndex = board.columns.get(ids[i]); });
  return board;
}

function compile(entries, ids, index, { dotRows, boardScores, spellingPenalty }) {
  const { clues, vectors, italianBoard: bank, quantization: { scale } } = index;
  const { checks, bot, human } = bank;
  const columns = new Map(ids.map((id, i) => [id, i]));
  const inputs = entries.map(entry => entry.vector.slice());
  const stride = entries.length;
  const size = clues.length * stride;
  const candidates = new Float32Array(size);
  const warnings = new Float32Array(size);
  const flags = new Uint8Array(size);
  const positions = new Int16Array(checks.length).fill(-1);
  ids.forEach((id, i) => {
    positions[id] = i;
    for (const row of checks[id].spelling) flags[row * stride + i] = 1;
  });
  // Sparse links are sorted by clue. Only look up pairs with explicit evidence.
  function mark({ links, rows, width }, extra) {
    for (let r = 0; r < rows; r++) {
      const offset = (extra ? 10000 + (r >>> 1) : r) * stride;
      for (let j = r * width; j < (r + 1) * width; j++) {
        const col = positions[links[j] & 1023];
        if (col >= 0) flags[offset + col] |= extra ? 4 : 2;
      }
    }
  }
  mark(bank.table, false);
  mark(bank.ownerTable, false);
  mark(bank.extra, true);

  const { warnDirect, warnAssociation, scale: multiplier, tail } = bot.ownerWeights;
  const fallback = multiplier * tail;
  const dot = vectorizedDots(entries, index) ?? dotRows(entries, index);
  const changes = [], support = [], danger = [];
  for (let row = 0; row < clues.length; row++) {
    const totals = dot(row);
    for (let col = 0, pos = row * stride; col < stride; col++, pos++) {
      const flag = flags[pos];
      const direct = totals[col] / scale;
      const penalty = flag & 1 ? spellingPenalty : 0;
      if (!(flag & 6)) {
        const value = fallback * direct;
        candidates[pos] = value - penalty;
        warnings[pos] = Math.max(value, direct * warnDirect, bank.tail * direct * warnAssociation);
        continue;
      }
      const card = ids[col];
      const previous = bot.clueScore(row, card, direct);
      const risk = bot.warning(row, card, direct, previous);
      candidates[pos] = previous - penalty;
      warnings[pos] = risk;
      if (flag & 4) {
        const revised = human.clueScore(row, card, direct);
        if (revised !== previous) {
          changes.push(pos);
          support.push(revised - penalty);
          // Both profiles protect every old hazard before the spelling adjustment.
          danger.push(Math.max(revised, risk));
        }
      }
    }
  }

  // The two profiles differ in few cells. Keep just the alternate values and
  // exchange them synchronously. Results returned to callers contain numbers.
  let revised = false;
  const offsets = Uint32Array.from(changes);
  const altScores = Float32Array.from(support);
  const altWarnings = Float32Array.from(danger);
  return {
    columns, candidates, warnings, stride, board: boardScores(entries),
    matches(other, active, words) {
      if (bank !== other.italianBoard || clues !== other.clues || vectors !== other.vectors ||
          scale !== other.quantization.scale) return false;
      for (let i = 0; i < words.length; i++) {
        const old = inputs[columns.get(words[i])];
        const current = active[i].vector;
        if (!old || current.length !== old.length) return false;
        for (let d = 0; d < old.length; d++) if (old[d] !== current[d]) return false;
      }
      return true;
    },
    select(humanSide) {
      if (revised === humanSide) return;
      for (let j = 0; j < offsets.length; j++) {
        const pos = offsets[j];
        const target = candidates[pos], hazard = warnings[pos];
        candidates[pos] = altScores[j];
        warnings[pos] = altWarnings[j];
        altScores[j] = target;
        altWarnings[j] = hazard;
      }
      revised = humanSide;
    },
    legal(active, excluded) {
      const blocked = new Uint8Array(clues.length);
      for (const e of active) {
        for (const row of checks[ids[e.entryIndex]].blocked) blocked[row] = 1;
      }
      for (const term of excluded) {
        const i = human.id(term);
        if (i !== undefined) blocked[i] = 1;
      }
      const list = [];
      for (let i = 0; i < clues.length; i++) if (!blocked[i]) list.push(i);
      return list;
    },
  };
}
