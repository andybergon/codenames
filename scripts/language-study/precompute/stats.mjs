import { createHash } from "node:crypto";
import { cpus } from "node:os";
import { createSeededRandom } from "../../../src/play/bots.js";

export const environment = { cpu: cpus()[0].model, node: process.version, platform: process.platform };
export const digest = data => createHash("sha256").update(data).digest("hex");
export const round = x => Math.round(x * 1000) / 1000;

export function stats(times) {
  const sorted = [...times].sort((a, b) => a - b);
  const n = sorted.length;
  if (!n || !sorted.every(x => Number.isFinite(x) && x >= 0)) throw new Error("Missing timing");
  return {
    samples: n,
    median: round((sorted[(n - 1) >> 1] + sorted[n >> 1]) / 2),
    p95: round(sorted[Math.ceil(.95 * n) - 1]),
    mean: round(sorted.reduce((sum, t) => sum + t, 0) / n),
  };
}

// Rotate the first arm each board, and reverse the traversal on successive rounds.
export function rotate(names, index, round = 0) {
  const order = round % 2 ? [...names].reverse() : names;
  const cut = index % names.length;
  return order.slice(cut).concat(order.slice(0, cut));
}

// Draw a board once, keep its two paired measurements together. An interval
// describes variation over boards on this host, not over networks or devices.
export function pairedTiming(before, after) {
  const n = before.length, draws = 10_000;
  if (!n || n !== after.length) throw Error("Unpaired timings");
  const rng = createSeededRandom("30k-timing-" + n);
  const a = new Float64Array(n), b = new Float64Array(n);
  const ratios = new Float64Array(draws), deltas = new Float64Array(draws);
  const median = v => (v[(n - 1) >> 1] + v[n >> 1]) / 2;
  for (let d = 0; d < draws; d++) {
    for (let j = 0; j < n; j++) {
      const i = Math.floor(rng() * n);
      a[j] = before[i];
      b[j] = after[i];
    }
    const old = median(a.sort()), current = median(b.sort());
    ratios[d] = old / current;
    deltas[d] = current - old;
  }
  const interval = v => [round(v.sort()[249]), round(v[9749])];
  return { draws, boards: n, ratio95: interval(ratios), deltaMs95: interval(deltas),
    faster: before.filter((ms, i) => after[i] < ms).length };
}
