"use strict";
const $ = (id) => document.getElementById(id);
const dataset = JSON.parse($("payload").textContent);
const { plots, cases, sources, live, network, timers } = dataset;
const index = new Map(plots.map((p) => [p.key, p]));
const spec = (k) => index.get(k);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const unit = (v, n = 1) =>
  Number(v).toLocaleString("en-US", { maximumFractionDigits: n, minimumFractionDigits: n });
const pct = (v, n = 1) => unit(v * 100, n) + "%";
const time = (v) =>
  v < 1 ? unit(v, 3) + " ms" : v < 1000 ? unit(v, v < 10 ? 2 : 1) + " ms" : unit(v / 1000, 2) + " s";
const finite = Number.isFinite;
const fields = {
  y: "Score",
  run: "Runtime work",
  share: "Clues using GPT",
  last: "Distinct in last 5k",
  order: "Ranked bars",
  ms: "Median time",
  p95: "95th percentile",
  vocab: "Clue vocabulary",
  mb: "Data size",
  net: "Transfer",
  dim: "Dimensions",
  encode: "One term",
  n: "Sample size",
  turns: "Turns / game",
  multi: "Multi-card clues",
  vet: "Vet rate",
  number: "Mean clue count",
  wrong: "Opponents / game",
  neutral: "Neutrals / game",
  wrongTurn: "Opponent / turn",
  neutralTurn: "Neutral / turn",
  target: "Target recall",
  multiRecall: "Multi-target recall",
  exact: "Exact recovery",
  first: "First hit",
  agree: "First pick match",
  risk: "Black card rate",
  cover: "Coverage",
  extra: "From extra 20k",
  invalid: "Invalid",
  early: "Early passes",
  solved: "Completed",
  repeat: "Agreement",
  ordered: "Same order",
  baseline: "Initial recall",
  family: "Method family",
  lo: "Lower 95%",
  hi: "Upper 95%",
};
const perc = new Set(
  "share multi vet exact first target multiRecall agree risk cover extra invalid early solved repeat ordered baseline lo hi".split(
    " ",
  ),
);
const timeKeys = ["ms", "p95", "encode"];
const runtime = { Lookup: "Lookup", Local: "Local", Vectors: "Vectors", Generate: "Generate" };
const groups = [
  "All tests",
  "EN · giving clues",
  "EN · guessing",
  "IT · giving clues",
  "IT · guessing",
  "Bot pairs",
  "Runtime studies",
];
const preferred = [
  "1a1",
  "2a1",
  "1c1b",
  "3a1a",
  "3a2a",
  "4a1",
  "5a1",
  "5f",
  "6b1",
  "5e1",
  "1d1",
  "2d1",
  "2e1",
  "2v",
];
const quick = {
  0: ["1a1", "2a1", "3a1a", "4a1", "2v", "5f", "6b1"],
  1: ["1a1", "1c1b", "1d1", "1b2", "1k", "1e"],
  2: ["2a1", "2a5", "2b5", "2v", "2d1", "2e1", "2c8"],
  3: ["3a1a", "3a2a", "3d1", "3b1", "3c2a", "3k1a"],
  4: ["4a1", "4b1a", "4a3", "4a4", "4c", "4e1"],
  5: ["5a1", "5c1", "5e1", "5f", "5g1", "5l"],
  6: ["6b1", "6c", "6a", "6d", "6e", "6f"],
};
const quickLabel = {
  "1a1": "Model speed",
  "2a1": "Human clues",
  "2v": "When to use GPT",
  "3a1a": "Italian 30k",
  "4a1": "Italian reader",
  "5f": "Vocabulary",
  "6b1": "Tables",
  "1c1b": "Held partner",
  "1d1": "Hybrid",
  "1b2": "Sol",
  "1k": "Duels",
  "1e": "Learned reader",
  "2a5": "Triples",
  "2b5": "Fresh triples",
  "2d1": "SWOW",
  "2e1": "Int8",
  "2c8": "Graph",
  "3a2a": "Extra 20k",
  "3d1": "Same pair",
  "3b1": "First 10k",
  "3c2a": "All filters",
  "3k1a": "Word links",
  "4b1a": "People",
  "4a3": "Extra cues",
  "4a4": "Out of bank",
  "4c": "Padova",
  "5a1": "Italian bots",
  "5c1": "Duels",
  "5e1": "App test",
  "5g1": "BGE",
  "5l": "Bekko",
  "6c": "English",
  "6a": "Encoding",
  "6d": "Planner",
  "6e": "First pick",
  "6f": "IT combinations",
  "4e1": "Puzzles",
};
const getLabel = (p, k) =>
  k === "y"
    ? p.metric
    : k === "wrong" && (p.key.startsWith("3") || p.metric.includes("opening"))
      ? "Opponent / opening"
      : k === "neutral" && (p.key.startsWith("3") || p.metric.includes("opening"))
        ? "Neutral / opening"
        : fields[k] || k;
function value(p, k, v, short = false) {
  if (v == null) return "n/a";
  if (k === "run") return runtime[v] || v;
  if (k === "family") return v;
  if (k === "vocab") return v >= 1000 ? unit(v / 1000, 0) + "k" : String(v);
  if (k === "dim" || k === "n" || k === "last" || (k === "y" && p.metric === "Different new clues"))
    return unit(v, 0);
  if (k === "net" || k === "mb") return unit(v, short ? 1 : 2) + " MB";
  if (timeKeys.includes(k)) return time(v);
  if ((k === "y" && p.pct) || perc.has(k)) return pct(v, short ? 1 : 2);
  if (k === "y" && p.metric.includes("(ms)")) return time(v);
  return unit(v, short ? 2 : 3);
}
const ui = {
  view: "start",
  active: "1a1",
  x: "ms",
  y: "y",
  selected: "Four",
  route: "it",
  example: "21005",
  version: "after",
  key: false,
};
const palette = ["var(--tone)", "var(--blue)", "var(--purple)", "var(--gold)", "var(--red)", "var(--soft)"];
function paint(r, p, i) {
  const n = r.family || r.name;
  if (/^(Revised 30k|Four$|Combined \+ SWOW|Planner$|E5 \+ links|Meaning filter$|Four float)/.test(n))
    return palette[0];
  if (/^(Astra|GPT|Sol|Terra|Vote|Qwen 8B)/.test(n))
    return r.name.startsWith("Sol") ? palette[2] : r.name.startsWith("Terra") ? palette[4] : palette[3];
  if (/^(Previous 30k|Greedy$|Gemini 2|int8|10k Four)/.test(n)) return palette[1];
  if (/^(BGE|10k meaning|E5$|float32)/.test(n)) return palette[5];
  return palette[(i + 2) % palette.length];
}
const options = (items, selected) =>
  items
    .map(
      ([v, l]) =>
        '<option value="' +
        esc(v) +
        '" ' +
        (String(v) === String(selected) ? "selected" : "") +
        ">" +
        esc(l) +
        "</option>",
    )
    .join("");
const chartLink = (key, caption) =>
  '<button class="link" data-chart="' + key + '">' + esc(caption) + " ↗</button>";
function ops(keys) {
  return keys
    .map(
      (k) =>
        '<button data-chart="' +
        k +
        '" aria-pressed="' +
        (k === ui.active) +
        '">' +
        esc(quickLabel[k] || k) +
        "</button>",
    )
    .join("");
}
function drawStories() {
  const rows = [
    [
      "3b1",
      "First 10k · clue quality",
      "E5 to meaning filter · 96 boards",
      0.552083,
      1.651042,
      2,
      "0.55 → 1.65",
      "cards per opening",
    ],
    [
      "3a2a",
      "Forced extra words",
      "Previous to revised · 240 boards",
      0.19375,
      0.56875,
      1,
      "19.4 → 56.9%",
      "exact pairs",
    ],
    [
      "3a1a",
      "Unrestricted clues",
      "10k to revised 30k · 240 boards",
      1.579167,
      1.566667,
      2,
      "1.58 → 1.57",
      "cards per opening",
    ],
    [
      "4a1",
      "Guessing a typed clue",
      "E5 to links · 128 authored clues",
      0.264974,
      0.510905,
      1,
      "26.5 → 51.1%",
      "target recall",
    ],
    [
      "5e1",
      "Two bots · whole games",
      "10k to previous 30k · 100 boards",
      1.41903,
      1.802071,
      2,
      "1.42 → 1.80",
      "cards per turn",
    ],
  ];
  $("itStory").innerHTML = rows
    .map(
      ([k, a, b, x, y, max, main, unit]) =>
        '<button class="compareRow" data-chart="' +
        k +
        '"><span><strong><span class="index">' +
        k +
        "</span> " +
        a +
        "</strong><small>" +
        b +
        '</small></span><span class="tracks" aria-hidden="true"><span><i style="width:' +
        (100 * x) / max +
        '%"></i></span><span><i style="width:' +
        (100 * y) / max +
        '%"></i></span></span><span class="delta" style="color:' +
        (y < x ? "var(--soft)" : "var(--tone)") +
        '">' +
        main +
        "<small>" +
        unit +
        "</small></span></button>",
    )
    .join("");
  $("storyLinks").innerHTML = [
    [
      "1c1b",
      "English safety",
      "86 → 6 Vet endings in 512 games with Cohere. Multi-card clues fell from 67% to 47%.",
    ],
    [
      "5f",
      "Vocabulary vs planning",
      "At 30k, planning added 0.509 cards per turn. Widening that planner to 100k added 0.048.",
    ],
    [
      "2d1",
      "What SWOW added",
      "Combined scored 74.71% before adding human word associations and 75.14% after, across 7,703 turns.",
    ],
    [
      "6b1",
      "Italian precomputation",
      "212 ms → 19 ms with dense tables ready. The two score arrays alone use 192 MB.",
    ],
    [
      "2v",
      "Would selective GPT calls help?",
      "Astra on triples would have added 2.1 points at 20% usage. That rule was chosen after seeing this sample.",
    ],
    [
      "1d1",
      "Using the guesser to write clues",
      "Four got 1.16 cards per turn with Cohere. A Combined + SWOW shortlist got 1.13 and the standalone version got 1.05.",
    ],
  ]
    .map(
      ([k, a, b]) =>
        '<button data-chart="' +
        k +
        '" class="jump"><span class="index">' +
        k +
        "</span><span><strong>" +
        a +
        " ↗</strong><small>" +
        b +
        "</small></span></button>",
    )
    .join("");
  $("foot").textContent =
    plots.length +
    " views · " +
    unit(
      plots.reduce((s, p) => s + p.rows.length, 0),
      0,
    ) +
    " plotted results · 86fb433";
}
const rectOverlap = (a, b, pad = 2) =>
  a.l < b.r + pad && a.r > b.l - pad && a.t < b.b + pad && a.b > b.t - pad;
const pen = document.createElement("canvas").getContext("2d");
const fx = (v) => Number(v.toFixed(2));
const tag = (x, y, s, anchor = "start", style = "axis", extra = "") =>
  '<text class="' +
  style +
  '" x="' +
  fx(x) +
  '" y="' +
  fx(y) +
  '" text-anchor="' +
  anchor +
  '" ' +
  extra +
  ">" +
  esc(s) +
  "</text>";
const segment = (x, y, z, t, c = "tick", opt = "") =>
  '<line class="' +
  c +
  '" x1="' +
  fx(x) +
  '" y1="' +
  fx(y) +
  '" x2="' +
  fx(z) +
  '" y2="' +
  fx(t) +
  '" ' +
  opt +
  "/>";
const point = (x, y, r, c, extra = "") =>
  '<circle cx="' + fx(x) + '" cy="' + fx(y) + '" r="' + r + '" fill="' + c + '" ' + extra + "/>";
const scale = (a, b, c, d) => (x) => c + ((x - a) * (d - c)) / (b - a || 1);
function nice(lo, hi, n, fraction = false) {
  const span = hi - lo || Math.max(0.02, Math.abs(hi) * 0.2);
  const small = span / n,
    base = 10 ** Math.floor(Math.log10(small));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10].find((f) => base * f >= small - 0.00000000001) * base;
  let min = Math.max(0, Math.floor((lo - span * 0.1) / step) * step),
    max = Math.ceil((hi + span * 0.1) / step) * step;
  if (fraction) max = Math.min(max, 1);
  if (hi === lo) {
    min = Math.max(0, lo - step);
    max = hi + step;
  }
  const ticks = [];
  for (let i = 0; i < 15 && min + step * i < max + step * 0.001; i++)
    ticks.push(+(min + i * step).toFixed(9));
  if (ticks.length && max - ticks[ticks.length - 1] > step * 0.6) ticks.push(max);
  return { min, max, ticks, step };
}
function tick(p, k, x, step) {
  const percent = k === "y" ? p.pct : perc.has(k);
  if (k === "vocab") return x >= 1000 ? x / 1000 + "k" : String(x);
  if (k === "dim") return String(x);
  if (timeKeys.includes(k) && x >= 1000) return +(x / 1000).toFixed(2) + "s";
  const nd = Math.max(
    0,
    Math.min(5, Math.ceil(-Math.log10(Math.max(0.0000001, step * (percent ? 100 : 1)))) + 1),
  );
  return (
    (+(x * (percent ? 100 : 1)).toFixed(nd)).toLocaleString("en-US", { maximumFractionDigits: nd }) +
    (percent ? "%" : "")
  );
}
function axisTitle(p, k) {
  if (k === "ms") return p.key === "6a" ? "Encoding one word (ms)" : "Median time (ms)";
  if (k === "p95") return "95th percentile (ms)";
  if (k === "mb") return p.key === "6c" ? "Extra score storage (MB)" : "Data size (MB)";
  if (k === "net") return "Gzip transfer (MB)";
  return getLabel(p, k);
}
function scatter(el, p, rows, xKey, yKey, mini = false) {
  const width = Math.max(222, Math.floor(el.getBoundingClientRect().width));
  const compact = width < 460;
  const height = mini ? 201 : compact ? 282 : 308,
    right = width - (compact ? 16 : 24),
    top = mini ? 14 : 20,
    bottom = height - (mini ? 40 : 48);
  const yPct = yKey === "y" ? p.pct : perc.has(yKey),
    ys = rows.map((r) => r[yKey]);
  const bounds = yKey === "y" ? rows.flatMap((r) => [r.lo, r.hi]).filter(finite) : [];
  const y = nice(Math.min(...ys, ...bounds), Math.max(...ys, ...bounds), mini ? 3 : 5, yPct);
  const yt = y.ticks.map((t) => tick(p, yKey, t, y.step));
  const left = Math.max(mini ? 32 : 38, Math.max(...yt.map((t) => t.length)) * 6.3 + 12);
  const sy = scale(y.min, y.max, bottom, top);
  const categories = xKey === "run",
    xs = rows.map((r) => r[xKey]);
  const logScale =
    !categories &&
    Math.min(...xs) > 0 &&
    Math.max(...xs) / Math.min(...xs) >= 12 &&
    ["ms", "p95", "vocab", "mb", "dim", "encode"].includes(xKey);
  let sx,
    labels = [];
  if (categories) {
    const lane = Object.keys(runtime).filter((t) => xs.includes(t));
    const slot = (right - left) / lane.length;
    sx = (v) => left + slot * (lane.indexOf(v) + 0.5);
    labels = lane.map((t) => [sx(t), runtime[t]]);
  } else if (logScale) {
    const power = (v) => Math.log10(v);
    const lo = Math.floor(power(Math.min(...xs)) + 0.00001),
      hi = Math.ceil(power(Math.max(...xs)) - 0.00001);
    const f = scale(lo, hi, left + 7, right - 6);
    sx = (v) => f(power(v));
    if (["vocab", "dim"].includes(xKey)) {
      labels = [...new Set(xs)].sort((a, b) => a - b).map((t) => [sx(t), tick(p, xKey, t, 1)]);
    } else {
      const inc = Math.max(1, Math.ceil((hi - lo) / Math.max(3, Math.floor((right - left) / 49))));
      for (let i = lo; i <= hi; i += inc) labels.push([f(i), tick(p, xKey, 10 ** i, 10 ** i)]);
    }
  } else {
    const z = nice(Math.min(...xs), Math.max(...xs), compact ? 3 : 6, perc.has(xKey));
    sx = scale(z.min, z.max, left + 4, right - 5);
    labels = z.ticks.map((t) => [sx(t), tick(p, xKey, t, z.step)]);
  }
  let body = "";
  for (let i = 0; i < y.ticks.length; i++) {
    const Y = sy(y.ticks[i]);
    body += segment(left, Y, right, Y, "guide") + tag(left - 7, Y + 3.6, yt[i], "end");
  }
  body += segment(left, bottom, right, bottom);
  let lastTick = -100;
  for (const [x, label] of labels) {
    const approx = (label.length * 5.7 + 6) / 2;
    let pos = Math.min(width - approx, x);
    if (pos - approx < lastTick) continue;
    lastTick = pos + approx;
    body += tag(pos, bottom + 16, label, "middle");
    if (categories) body += segment(x, top, x, bottom, "guide");
    else body += segment(x, bottom, x, bottom + 4);
  }
  body += tag(
    (left + right) / 2,
    height - 3,
    axisTitle(p, xKey) + (logScale ? " · log scale" : ""),
    "middle",
  );
  const pts = rows.map((r, i) => {
    const x = sx(r[xKey]),
      y = sy(r[yKey]),
      sel = !mini && ui.selected === r.name;
    return { x, y, r, c: paint(r, p, i), sel, i };
  });
  if (
    xKey === "vocab" ||
    xKey === "dim" ||
    (timeKeys.includes(xKey) && ["6b1", "6b2", "6d"].includes(p.key))
  ) {
    for (const g of new Set(pts.map((a) => a.r.family))) {
      if (!g) continue;
      const group = pts.filter((q) => q.r.family === g).sort((a, b) => a.x - b.x);
      if (group.length < 2 || new Set(group.map((t) => t.x)).size !== group.length) continue;
      body +=
        '<polyline fill="none" stroke="' +
        group[0].c +
        '" stroke-opacity=".52" stroke-width="1.7" points="' +
        group.map((q) => fx(q.x) + "," + fx(q.y)).join(" ") +
        '"/>';
    }
  }
  const boxes = pts.map((q) => ({ l: q.x - 6, r: q.x + 6, t: q.y - 6, b: q.y + 6 }));
  const order = pts.slice().sort((a, b) => Number(b.sel) - Number(a.sel) || b.r[yKey] - a.r[yKey]);
  let annotations = "",
    dots = "";
  pen.font = "630 11.5px " + getComputedStyle(document.body).fontFamily;
  const alias = {
    "Qwen embedding": "Qwen emb.",
    "10k meaning": "10k",
    "Revised 30k": "Revised",
    "Previous 30k": "Previous",
  };
  const limit = mini ? 6 : compact ? 8 : 12;
  for (const q of order) {
    const { x, y, r, c, sel } = q;
    const name = alias[r.name] || r.name;
    const text = name.length >= 24 ? name.slice(0, 21) + "…" : name;
    const w = pen.measureText(text).width + 4;
    if (
      !sel &&
      !(p.key === "2v" && r.share === 0) &&
      pts.length > limit &&
      !(pts.length < 26 && order.indexOf(q) < 4)
    )
      continue;
    let found;
    const variants = [
      [9, 0],
      [-w - 9, 0],
      [-w / 2, -15],
      [-w / 2, 16],
      [7, -13],
      [-w - 7, -13],
      [7, 15],
      [-w - 7, 15],
      [-w / 2, 32],
      [-w / 2, -32],
      [8, 32],
      [-w - 8, 32],
    ];
    for (const [dx, dy] of variants) {
      const x0 = Math.max(left + 1, Math.min(width - w - 1, x + dx));
      const y0 = y + dy,
        box = { l: x0, r: x0 + w, t: y0 - 7, b: y0 + 7 };
      if (box.r >= width || box.t < 1 || box.b > bottom - 1 || boxes.some((z) => rectOverlap(z, box)))
        continue;
      found = box;
      break;
    }
    if (!found) continue;
    boxes.push(found);
    const cx = Math.max(found.l, Math.min(x, found.r)),
      cy = (found.t + found.b) / 2;
    if (Math.hypot(cx - x, cy - y) > 18)
      annotations += segment(x, y, cx, cy, "pointer", 'stroke="' + c + '" opacity=".65"');
    annotations += tag(found.l + 2, cy + 3.7, text, "start", "tag", 'fill="' + c + '" pointer-events="none"');
  }
  for (const q of pts.slice().sort((a, b) => Number(a.sel) - Number(b.sel))) {
    const { x, y, r, c, sel } = q,
      tip = r.name + " · " + value(p, yKey, r[yKey]) + " · " + value(p, xKey, r[xKey]);
    if (yKey === "y" && finite(r.lo) && finite(r.hi)) {
      const hi = Math.max(top, sy(r.hi)),
        lo = Math.min(bottom, sy(r.lo));
      body += segment(x, lo, x, hi, "err", 'stroke="' + c + '" stroke-width="2"');
    }
    const action = mini ? ' data-chart="' + p.key + '"' : ' data-pick="' + esc(r.name) + '"';
    dots +=
      '<g class="pt" role="button" aria-label="' +
      esc(tip) +
      '" ' +
      action +
      (pts.length <= 15 ? ' tabindex="0"' : "") +
      "><title>" +
      esc(tip) +
      "</title>" +
      point(x, y, sel ? 11 : 9, c, 'class="halo" opacity="' + (sel ? ".17" : ".04") + '"') +
      point(x, y, sel ? 6.2 : mini ? 4.7 : 4.9, c, 'stroke="var(--paper)" stroke-width="1.5"') +
      point(x, y, 10, "transparent", 'class="hit"') +
      "</g>";
  }
  const a = mini
    ? yPct
      ? "Target recall ↑"
      : "Friendly cards ↑"
    : getLabel(p, yKey) + ((p.key === "6c" || p.key === "6a") && yKey === "y" ? " ↓" : "");
  el.innerHTML =
    '<div class="gtitle"><span>' +
    esc(a) +
    "</span><span>" +
    esc(mini ? "" : rows.length + " methods") +
    "</span></div>" +
    '<svg role="group" aria-label="' +
    esc(p.title + " · " + getLabel(p, yKey) + " by " + axisTitle(p, xKey)) +
    '" height="' +
    height +
    '" viewBox="0 0 ' +
    width +
    " " +
    height +
    '">' +
    body +
    dots +
    annotations +
    "</svg>";
}

const focusNotes = {
  "1a1":
    "Four scored 2.23 and Sol 2.22 with the Combined proxy. Compare 1a2 with the local BGE guesser and 1b2 with GPT peers. The ranking depends on who is listening.",
  "1a2":
    "The BGE baseline gets a substantial advantage with another BGE bot. Four still did well on these openings. The full-game result with the BGE teammate is different.",
  "1c1b":
    "The clearest benefit was fewer mistakes. Four cut Vet endings from 86 to 6, opponent hits from 513 to 72, and neutral hits from 782 to 170 across 512 games. Turns fell only from 13.43 to 13.14. Correct cards improved by 26.3%.",
  "1d1":
    "Four alone scored 1.156 cards per turn. Using Combined + SWOW to propose clues and Four to judge them cost 0.026 [0.015, 0.036] per turn. Standalone Combined + SWOW lost 0.102 [0.080, 0.125] and hit the Vet 36 times versus once for Four.",
  "1k": "Four won 80.3% with a calibrated Cohere guesser but only 11.2% with BGE. Do not move a human-oriented policy into both seats simply because it transfers better.",
  "2a1":
    "Against the guarded local BGE rule, Combined + SWOW gained 20.0 percentage points [13.9, 26.3]. Against Astra the difference was +1.7 [−3.6, +7.2]. The sample does not separate Combined + SWOW from Astra or Sol. Terra returned 14 invalid lists.",
  "2a5":
    "Astra led Combined by 7.5 percentage points [3.3, 11.7]. The gain fell to 4.8 [−0.6, 10.1] on 56 new triples. This makes difficult clues a reasonable place to study optional help.",
  "2b5":
    "Astra found 136 of 168 targets. Combined + SWOW recovered 128. The paired difference of 4.8 points has a 95% interval from −0.6 to +10.1.",
  "2d1":
    "Across these 7,703 turns, Combined + SWOW improved on Gemini by 4.89 points [3.88, 5.99]. Adding SWOW to that recipe contributed 0.43 [0.07, 0.79]. Intervals group related clues. These are reused, cross-fitted data.",
  "2v": "Always using GPT failed to beat the packed reader on this mix. Using Astra only for triples would have reached 68.6% vs 66.6% with 32 GPT decisions. A separate set of 56 Strategy triples left the gain uncertain. No live routing rule changed.",
  "2e1":
    "At 768 dimensions the int8 version trails the API reference by 0.0325 percentage points [−0.0829, +0.0066]. A 30k dense bank falls from 92.16 MB at float32 to 23.04 MB at int8. Keeping 3,072 dimensions did not improve this retrieval test.",
  "3a1a":
    "Revised 30k chose from the added words on 33.8% of boards. Previous 30k did so on 72.9%. Filtering weak associations was at least as important as finding new ones.",
  "3a2a":
    "Both readers together recovered 93 of 480 pairs with previous 30k and 273 of 480 after revision. There were 240 distinct boards. This constraint isolates the tail of the vocabulary.",
  "3d1":
    "On the 223 assigned pairs the gain was 4.5 points [about 0, 9.2]. On the 153 pairs where both produced a clue, the gain was 8.8 [2.6, 15.0]. The larger unrestricted gain also comes from choosing better targets.",
  "3b1":
    "On this 96-board panel the meaning filter added 1.099 friendly cards per opening over E5 [0.911, 1.276]. Both readers belong to the same model family. This cannot establish how real Italian speakers would guess.",
  "4a1":
    "The gain was 24.6 percentage points [19.7, 29.7]. Exactly recovering the entire target set rose from 9.3% to 30.0%. The cue, rather than each distractor set, is the unit of resampling.",
  "4b1a":
    "A second source supports the direction of the warm-up test. Top-ten recall improved by 20.1 points [14.7, 25.7]. The measure is association recall over the deck.",
  "5a1":
    "With the built-in guesser, previous 30k raised multi-card clues from about 43% to 74% while ending none of the 256 games on the Vet. The production split preserves that compatibility.",
  "5c1":
    "The previous 30k won 80.3% [77.1%, 83.4%] against the revision. The revision beat 10k in 56.8%. Each interval resamples 256 boards, keeping both colors together.",
  "5c2":
    "Across outside readers the revision won 51.6% [49.4, 53.8] against previous 30k. That average hides wins of 66.4% with Italian SBERT, 58.8% with DistilUSE and 29.7% with BGE-M3.",
  "5e1":
    "The release averaged 8.69 turns versus 10.93 with meaning-filtered 10k. It was faster on 88 boards, equal on 11 and slower on one. The paired change was −2.24 turns [−2.50, −1.98] and +0.383 cards per turn [0.347, 0.420]. There were 4 neutral hits versus 1, no opponent or Vet hits and no stalls in either default.",
  "5e2":
    "This deliberately mismatched English MiniLM reader ended 58 of 100 games on the Vet at 30k, versus 61 at 10k. The game length cannot establish progress on its own.",
  "5f": "Planning instead of standard BGE at 30k added 0.509 cards per turn [0.488, 0.530]. Expanding the planner from 30k to 100k added 0.048 [0.036, 0.060]. The median search rose from 138 to 461 ms.",
  "5g1":
    "The BGE pair scores 1.620 cards per turn. Replacing only the guesser with Combined + SWOW cuts this to 0.900. The human-clue result cannot be applied to a BGE-written clue.",
  "3m5":
    "Fallback raised the revised score from 31.2% to 36.9%. Against previous 30k the change was +1.2 points [−0.2, +2.5]. Vet hits rose from 0.8% with the revision alone to 1.8% with fallback.",
  "3n1a":
    "Revised scores still selected 154 distinct new words including 32 from the last 5k. The previous version used 351 new words. Both retained access to all 30k.",
  "5w": "The larger bank benefited the built-in pair. Four with 30k beat 10k in 55.0% of games across the three other readers. Adding Padova to Four 30k won 50.1% against Four 30k alone.",
  "6d": "With the 30k Planner, precomputing the word scores reduced the opening search from 138.1 to 1.94 ms. The latter requires a fixed deck and an already loaded table.",
  "5l": "A8M cost 0.431 correct cards per turn versus BGE in this small screen. The faster embedding call did not help enough to warrant a switch.",
  "6b1":
    "Both the support and warning matrices need 800 × 30,000 float32 cells. Together that is 192 MB before metadata, for just one profile. The shipped code keeps vectors and sparse score corrections instead.",
  "6c": "Fixing the deck turns repeated dot products into lookups. A fixed BGE table reached 32 ms, so some of Four’s speed comes from precomputation. The 48 MB quantized Four remains experimental.",
};
function choosePanel(key) {
  const p = spec(key);
  if (!p) return;
  ui.active = key;
  ui.x = p.axis;
  ui.y = "y";
  ui.selected = p.feature && p.rows.some((r) => r.name === p.feature) ? p.feature : p.rows[0].name;
  $("panel").value = key;
  $("favorites").innerHTML = ops(quick[$("group").value]);
  refreshPanel();
}
function catalog(jump) {
  const role = $("group").value;
  const q = $("search").value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const result = plots.filter((p) => {
    if (role !== "0" && role !== p.key[0]) return false;
    const text = [p.key, p.title, p.base, p.metric, ...p.rows.map((r) => r.name)].join(" ").toLowerCase();
    return q.every((w) => text.includes(w));
  });
  result.sort(
    (a, b) =>
      (preferred.indexOf(a.key) < 0 ? 200 : preferred.indexOf(a.key)) -
        (preferred.indexOf(b.key) < 0 ? 200 : preferred.indexOf(b.key)) ||
      a.key.localeCompare(b.key, "en", { numeric: true }),
  );
  $("matches").textContent = "· " + result.length + " available";
  $("noresult").hidden = !!result.length;
  $("selection").hidden = !result.length;
  const target = result.find((p) => p.key === jump)?.key || result[0]?.key;
  $("panel").innerHTML = options(
    result.map((p) => [p.key, p.key + "   " + p.title]),
    target,
  );
  $("favorites").innerHTML = ops(quick[role]);
  if (target) choosePanel(target);
}
function refreshPanel() {
  const p = spec(ui.active);
  const xfields = [
    "ms",
    "p95",
    "vocab",
    "vet",
    "mb",
    "net",
    "dim",
    "run",
    "share",
    "turns",
    "multi",
    "extra",
    "number",
    "early",
    "risk",
    "cover",
    "encode",
    "order",
  ];
  const yfields = [
    "y",
    "turns",
    "vet",
    "multi",
    "early",
    "target",
    "exact",
    "agree",
    "first",
    "extra",
    "last",
    "number",
    "risk",
    "multiRecall",
    "ms",
    "p95",
    "wrong",
    "neutral",
    "invalid",
    "solved",
    "cover",
    "wrongTurn",
    "neutralTurn",
  ];
  const present = (k) => p.rows.filter((r) => r[k] != null).length >= 2;
  const varying = (k) => new Set(p.rows.filter((r) => r[k] != null).map((r) => r[k])).size > 1;
  const ylist = yfields.filter((k) => k === "y" || (present(k) && varying(k)));
  if (!ylist.includes(ui.y)) ui.y = "y";
  const xlist = xfields.filter(
    (k) =>
      k === "order" ||
      (k !== ui.y &&
        present(k) &&
        varying(k) &&
        p.rows.filter((r) => r[k] != null && r[ui.y] != null).length >= 2),
  );
  if (!xlist.includes(ui.x)) ui.x = xlist.includes(p.axis) ? p.axis : "order";
  $("xaxis").innerHTML = options(
    xlist.map((k) => [k, getLabel(p, k)]),
    ui.x,
  );
  $("yaxis").innerHTML = options(
    ylist.map((k) => [k, getLabel(p, k)]),
    ui.y,
  );
  $("figTitle").innerHTML = '<span class="index">' + p.key + "</span> " + esc(p.title);
  $("sample").textContent = p.base;
  const text = focusNotes[p.key];
  $("reading").innerHTML =
    (text ? "<p><strong>Result</strong> · " + esc(text) + "</p>" : "") + "<p>" + esc(p.note) + "</p>";
  $("sources").innerHTML =
    "<p>" +
    esc(groups[Number(p.key[0])]) +
    " · " +
    esc(p.base) +
    ". Each file below shows its SHA-256 prefix. The Italian studies use revision " +
    esc(dataset.lab.slice(0, 7)) + ". The application checks use release " +
    esc(dataset.release.slice(0, 7)) + ". Older studies retain their original code and benchmarks.</p>" +
    p.origin
      .split(" ")
      .map((key) => {
        const [file, hash] = sources[key];
        return (
          '<div class="source"><span>' +
          esc(file) +
          '</span><span class="mono">' +
          esc(hash) +
          "</span></div>"
        );
      })
      .join("") +
    "<p>Numerical intervals describe paired resampling as specified by the source. They do not measure variation between new people. Screens selected settings on their own boards and should not be read as confirmation.</p>";
  drawPlot();
}
function metricButton(p, r, i, max) {
  const v = r[ui.y],
    x = ui.x;
  const color = paint(r, p, p.rows.indexOf(r)),
    percent = (100 * v) / Math.max(0.0000001, max);
  return (
    '<button class="metricrow" data-pick="' +
    esc(r.name) +
    '" aria-pressed="' +
    (r.name === ui.selected) +
    '" style="--c:' +
    color +
    '"><span class="who"><i class="dot"></i>' +
    esc(r.name) +
    '</span><span class="bar"><i style="width:' +
    fx(Math.min(100, percent)) +
    '%"></i></span>' +
    '<span class="val">' +
    esc(value(p, ui.y, v, true)) +
    "</span>" +
    (x === "order" ? "" : '<span class="xval">' + esc(value(p, x, r[x], true)) + "</span>") +
    "</button>"
  );
}
function showStats(p, r) {
  let keys = [
    ui.y,
    ui.x,
    "y",
    "lo",
    "hi",
    "ms",
    "p95",
    "vocab",
    "turns",
    "multi",
    "vet",
    "wrong",
    "neutral",
    "wrongTurn",
    "neutralTurn",
    "target",
    "exact",
    "first",
    "agree",
    "early",
    "number",
    "risk",
    "extra",
    "last",
    "cover",
    "invalid",
    "multiRecall",
    "solved",
    "dim",
    "mb",
    "net",
    "n",
    "encode",
    "baseline",
    "repeat",
    "ordered",
    "run",
    "share",
  ];
  const stats = [...new Set(keys)]
    .filter((k) => r[k] != null)
    .map((k) => "<span>" + esc(getLabel(p, k)) + "<strong>" + esc(value(p, k, r[k])) + "</strong></span>")
    .join("");
  $("active").innerHTML =
    '<div class="between"><h3>' +
    esc(r.name) +
    '</h3><span class="tiny">Selected</span></div><div class="stats">' +
    stats +
    "</div>";
}
function drawPlot() {
  const p = spec(ui.active),
    x = ui.x,
    y = ui.y;
  const low =
    (y === "y" && p.metric.includes("(ms)")) ||
    ["turns", "vet", "risk", "invalid", "ms", "p95", "wrong", "neutral", "wrongTurn", "neutralTurn"].includes(
      y,
    );
  const sb = p.rows.filter((r) => finite(r[y])).sort((a, b) => (low ? 1 : -1) * (a[y] - b[y]));
  const visible = sb.filter((r) => x === "order" || r[x] != null);
  const max = perc.has(y) || (y === "y" && p.pct) ? 1 : Math.max(...sb.map((r) => r[y]));
  const ordering = x === "order";
  const choice = sb.find((r) => r.name === ui.selected) || visible[0] || sb[0];
  ui.selected = choice.name;
  if (ordering) {
    $("chart").innerHTML =
      '<div class="gtitle"><span>' +
      esc(getLabel(p, y)) +
      "</span><span>" +
      sb.length +
      ' methods</span></div><div class="rankchart">' +
      sb.map((r, i) => metricButton(p, r, i, max)).join("") +
      "</div>";
  } else scatter($("chart"), p, visible, x, y);
  $("rankHead").hidden = $("rank").hidden = ordering;
  if (!ordering) {
    $("rankHead").innerHTML =
      "<span>Choose a method</span><span>" + esc(getLabel(p, y)) + " · " + esc(getLabel(p, x)) + "</span>";
    $("rank").innerHTML = sb.map((r, i) => metricButton(p, r, i, max)).join("");
  }
  const remaining = p.rows.length - visible.length;
  $("axisnote").textContent =
    (remaining
      ? remaining +
        " of " +
        p.rows.length +
        " methods lack this measurement. Missing values are excluded from the plot. "
      : "") +
    (ordering
      ? "Select a bar to see its other measurements."
      : x === "run"
        ? "Work type is categorical. Lookup reads a stored score. Vectors uses precomputed embeddings. Local runs the device scorer. Generate runs a language model."
        : "Select a dot or a method for details. ") +
    (sb.length > 13 ? " Scroll for more results." : "") +
    (low ? " Lower values are preferable for this metric." : "");
  showStats(p, choice);
}
const matrices = [
  {
    name: "English · giving a clue",
    ids: ["1a1", "1a2", "1a3", "1a4", "1a5"],
    cols: ["Packed", "BGE", "Qwen E", "Qwen L", "Gemma"],
    lead: "64 opening boards. The rows give clues. The columns guess up to the number, stopping on an error.",
    note: "Packed uses Combined + SWOW with a fallback. Qwen E uses embeddings. Qwen L is the 8B language model. Gemma is EmbeddingGemma 2. Invalid clues score zero.",
    take: "Four had the highest friendly-card average in all five columns. With the packed reader, Sol was only 0.016 cards behind. In separate comparisons judged by other GPTs, Astra and Sol beat Four.",
  },
  {
    name: "English · guessing human clues",
    ids: ["2a1", "2a2", "2a3", "2a4", "2a5"],
    cols: ["Mixed", "1", "2", "3", "Strat."],
    lead: "160 Cultural Codes turns, shown together and split by target count. The last column uses 80 Strategy triples.",
    note: "The first column includes the next three. The two sources have different difficulty. Combined + SWOW uses precomputed scores.",
    take: "The packed reader led on the mixed sample. Astra was stronger on three-target clues, with a smaller and uncertain lead over the packed reader in a separate set of 56 Strategy triples.",
  },
  {
    name: "English · alternative clue searches",
    ids: ["1d1", "1d2", "1d3", "1d4"],
    cols: ["Cohere", "MPNet", "Voyage", "BGE"],
    lead: "256 games per method and reader. Each row proposes and judges clues. Each column guesses.",
    note: "Arrows separate the shortlist from the final judge. Union lets Four rank both shortlists. BGE is one of the models used to build Four.",
    take: "Packing the human-clue reader made guessing cheap, but asking it to choose clues hurt. Combining the two lists doubled search time and returned nearly the same results as Four.",
  },
  {
    name: "Italian · giving a clue",
    ids: ["3a1a", "3a1b", "3a1c"],
    cols: ["Mean", "Astra", "Sol"],
    lead: "240 new boards. Both model readers saw the same public cards, number and clue. The bot chose its targets freely.",
    note: "Mean pools Astra and Sol, two related GPT models used as stand-ins for people.",
    take: "Both readers recovered about as many cards from the revised 30k as from 10k. The previous 30k was substantially worse on the same boards.",
  },
  {
    name: "Italian · the extra 20k",
    ids: ["3a2a", "3a2b", "3a2c"],
    cols: ["Mean", "Astra", "Sol"],
    lead: "240 new boards. The clue must come from the additional 20k and indicate two cards. The bot still chooses the pair.",
    note: "Mean pools Astra and Sol. A missing offer counts as a miss. This isolates the new vocabulary and does not reflect how often it is used.",
    take: "Astra and Sol each recovered roughly 57% of pairs after rescoring, up from about 19%. The difference was much smaller when the bot also had to keep the target pair fixed.",
  },
  {
    name: "Italian · guessing a typed clue",
    ids: ["4a1", "4a2", "4a3", "4a4", "4a5", "4a6"],
    cols: ["All", "10k", "Extra", "Out", "Hard", "Easy"],
    lead: "128 authored clues with eight distractor sets per clue. The latest 30k release changes only the clue giver.",
    note: "10k, Extra and Out group the clues by vocabulary coverage. Hard and Easy group the same boards by their distractors. These columns overlap.",
    take: "Word associations improved the ranking on this diagnostic. The clues were written with knowledge of E5 weaknesses, so this is not an estimate of gains for typical human-written clues.",
  },
  {
    name: "Italian · all 18 clue strategies",
    ids: ["3c1a", "3c1b", "3c1c"],
    cols: ["Mean", "Astra", "Sol"],
    lead: "128 first-round openings with free choice of clue, count and targets. These scores use a smaller panel than the 240-board repeat.",
    note: "Mean pools Astra and Sol. Guided variants use several readers when selecting the clue. Padova adds recorded Italian associations.",
    take: "Use this screen to compare ingredients. The larger repeat isolated the previous and revised 30k versions against the earlier 10k baseline.",
  },
  {
    name: "Italian · 18 strategies in full games",
    ids: ["5b1", "5b3", "5b4", "5b5", "5b2"],
    cols: ["Bot", "SBERT", "USE", "M3", "Mean"],
    lead: "Each strategy played 256 full games per reader. Both teams used the same strategy in a game.",
    note: "Bot is the app guesser. Mean covers Italian SBERT, DistilUSE and BGE-M3 only. Those three take the declared guesses. The app bot can pass. A fatal mistake can shorten a game.",
    take: "The built-in bot benefits from the earlier 30k scores. Other readers disagree about which clues are best. Direct duels and fixed-pair tests tell us more than game length alone.",
  },
];
$("matrix").innerHTML = options(
  matrices.map((m, i) => [i, m.name]),
  0,
);
function drawMatrix(reset = false) {
  const m = matrices[Number($("matrix").value)],
    p = m.ids.map(spec);
  const models = p[0].rows.map((r) => r.name);
  const allKeys = [
    "y",
    "target",
    "exact",
    "first",
    "agree",
    "multi",
    "vet",
    "risk",
    "number",
    "wrong",
    "neutral",
    "early",
    "turns",
    "invalid",
    "solved",
    "extra",
  ];
  const keys = allKeys.filter((k) =>
    p.every((q) => models.every((n) => finite(q.rows.find((r) => r.name === n)?.[k]))),
  );
  const y = reset || !keys.includes($("matrixY").value) ? "y" : $("matrixY").value;
  $("matrixY").innerHTML = options(
    keys.map((k) => [k, getLabel(p[0], k)]),
    y,
  );
  const low = ["wrong", "neutral", "vet", "risk", "turns", "invalid"].includes(y);
  const cols = p.map((q) => models.map((n) => q.rows.find((r) => r.name === n)[y]));
  const header =
    '<thead><tr><th scope="col">Method</th>' +
    m.cols
      .map((n, j) => '<th scope="col"><button data-chart="' + m.ids[j] + '">' + esc(n) + "</button></th>")
      .join("") +
    "</tr></thead>";
  const table = models
    .map((name, i) => {
      const cells = cols.map((column, j) => {
        const v = column[i],
          min = Math.min(...column),
          max = Math.max(...column);
        const ratio = max > min ? (low ? max - v : v - min) / (max - min) : 0;
        const val = value(p[j], y, v, true);
        const best = ratio === 1 ? "best" : "";
        return (
          '<td><button class="' +
          best +
          '" style="--heat:' +
          unit(3 + ratio * 20, 0) +
          '%" data-chart="' +
          m.ids[j] +
          '" data-model="' +
          esc(name) +
          '" data-outcome="' +
          y +
          '" aria-label="' +
          esc(name + " · " + m.cols[j] + " · " + val) +
          '">' +
          esc(val) +
          "</button></td>"
        );
      });
      return '<tr><th scope="row">' + esc(name) + "</th>" + cells.join("") + "</tr>";
    })
    .join("");
  $("match").innerHTML = header + "<tbody>" + table + "</tbody>";
  $("matrixKey").textContent = m.lead;
  $("matrixNote").textContent =
    m.note +
    " " +
    (low
      ? "Smaller values are shaded."
      : y === "y"
        ? "Higher scores are shaded."
        : "Darker cells show higher values for this measure.");
  $("matrixTake").textContent = m.take;
}
$("matrix").onchange = () => drawMatrix(true);
$("matrixY").onchange = () => drawMatrix();

const changeSections = [...new Set(dataset.contrasts.map((c) => c.section))];
const readings = [
  "The packed reader recovered 20 percentage points more targets than local BGE with bridges. The data do not establish an advantage over Sol or Astra on mixed clues. Astra led on the first three-target sample. The repeat left the size of that lead uncertain.",
  "Most of the gain over Gemini came from combining signals. The extra human association data improved both recipes by less than half a point on these reused turns.",
  "With the same reader, Four and Sol were too close to call. Italian meaning checks helped substantially. The revised 30k recovered the ground lost with the first expansion, reaching about the same score as 10k.",
  "When the clue giver had to use the extra words, the revision helped most when it could still choose the targets. Fixing both cards cut the measured gain. Falling back to an old offer also reintroduced mistakes.",
  "For an unfamiliar simulated reader, Four beat BGE. Giving the choice to the packed reader hurt. With a known BGE bot the planner was strong, but moving beyond 30k words added much less than planning itself.",
];
$("changeKind").innerHTML = options(
  changeSections.map((section, i) => [i, section]),
  0,
);
$("changeKind").onchange = drawEffects;
function drawEffects() {
  const pos = Number($("changeKind").value),
    section = changeSections[pos];
  const rows = dataset.contrasts.filter((r) => r.section === section);
  const percent = section.includes("percentage points"),
    digits = percent ? (pos === 1 ? 2 : 1) : 3;
  const ends = [
    [-0.1, 0.3],
    [-0.02, 0.08],
    [-0.4, 1.4],
    [-0.1, 0.5],
    [-0.2, 0.6],
  ][pos];
  const x = (v) => (100 * (v - ends[0])) / (ends[1] - ends[0]);
  const fmt = (v, signed = true) => {
    const n = v * (percent ? 100 : 1);
    return (n < 0 ? "−" : signed && n > 0 ? "+" : "") + unit(Math.abs(n), digits);
  };
  const ticks = [ends[0], 0, ends[1]]
    .map(
      (v) =>
        '<span style="left:' +
        x(v) +
        '%">' +
        (v === 0
          ? "0"
          : (v > 0 ? "+" : "−") + String(Math.abs(v) * (percent ? 100 : 1)) + (percent ? " pp" : "")) +
        "</span>",
    )
    .join("");
  const axis =
    '<div class="effectHead"><span>First minus second</span><div class="ciAxis">' +
    ticks +
    "</div><span>Change and interval</span></div>";
  const body = rows
    .map((r) => {
      const style = r.hi < 0 ? "negative" : r.lo > 0 ? "positive" : "ambiguous";
      const ci =
        '<span class="ci" aria-hidden="true" style="--zero:' +
        x(0) +
        '%"><i class="line" style="left:' +
        x(r.lo) +
        "%;width:" +
        (x(r.hi) - x(r.lo)) +
        '%"></i><i class="center" style="left:' +
        x(r.delta) +
        '%"></i></span>';
      return (
        '<button class="effectRow ' +
        style +
        '" data-chart="' +
        r.panel +
        '"><span>' +
        esc(r.label) +
        " ↗<small>" +
        esc(r.sample) +
        "</small></span>" +
        ci +
        '<span class="estimate">' +
        fmt(r.delta) +
        (percent ? " pp" : "") +
        "<small>[" +
        fmt(r.lo, false) +
        ", " +
        fmt(r.hi, false) +
        "]" +
        (r.level > 95 ? " *" : "") +
        "</small></span></button>"
      );
    })
    .join("");
  const desc =
    "Intervals are 95%" +
    (rows.some((r) => r.level > 95) ? " except * at 97.5%" : "") +
    ". " +
    (percent ? "pp means percentage points. " : "") +
    "Packed means Combined + SWOW.";
  $("forest").innerHTML = axis + body + '<p class="caption">' + desc + "</p>";
  $("effectResult").textContent = readings[pos];
}

function renderStart() {
  const first = spec("1a1"),
    second = spec("2a1");
  scatter($("teaser1"), first, first.rows, "ms", "y", true);
  scatter(
    $("teaser2"),
    second,
    second.rows.filter((r) => ["BGE + bridges", "Combined + SWOW", "Astra", "Sol", "Terra"].includes(r.name)),
    "ms",
    "y",
    true,
  );
}
function saveCSV() {
  const p = spec(ui.active);
  const columns = [
    "name",
    "y",
    ...new Set(p.rows.flatMap((r) => Object.keys(r).filter((k) => !["name", "y"].includes(k)))),
  ];
  const row = (xs) => xs.map((v) => '"' + String(v ?? "").replaceAll('"', '""') + '"').join(",");
  const text = [
    row(["panel", "test", "metric", ...columns]),
    ...p.rows.map((r) => row([p.key, p.title, p.metric, ...columns.map((k) => r[k])])),
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "treats-" + p.key + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function meters(title, entries, caption, scale = 1) {
  const max = Math.max(...entries.map((d) => d[1]));
  return (
    '<div class="timerBlock"><h3>' +
    esc(title) +
    "</h3>" +
    entries
      .map(
        ([key, num, txt, c]) =>
          '<div class="timer"><span>' +
          esc(key) +
          '</span><span class="timerTrack"><i style="width:' +
          Math.max(0.7, Math.pow(num / max, scale) * 100) +
          "%;--c:" +
          palette[c || 0] +
          '"></i></span><b>' +
          esc(txt) +
          "</b></div>",
      )
      .join("") +
    "<p>" +
    esc(caption) +
    "</p></div>"
  );
}
const paths = {
  it: {
    title: "Italian",
    steps: [
      [
        "Offline",
        "Build the same 30k bank for both teams",
        "E5, EmbeddingGemma 2 and the fixed guesser supply the original links. Translations, associations and isolated ratings refine the final 20k. The app receives sparse scores and the E5 index.",
      ],
      [
        "On the device",
        "Your team gets revised scores. A bot pair gets previous scores.",
        "The same vocabulary serves both. The clue giver scores intended cards and hazards separately. A weaker revised score cannot hide an old hazard. Train and manually requested hints use the revision.",
      ],
      [
        "On a typed clue",
        "Encode once, then rank the visible words",
        "E5 encodes new words locally. The association table changes the guesser’s ranking. Typing skips the clue-vector files and both extra score tables.",
      ],
    ],
    verdict:
      "No generative model or hosted scoring call. The browser pays the up-front download and local CPU cost.",
  },
  give: {
    title: "English clue",
    steps: [
      [
        "Offline",
        "Prepare four opinions for each word pair",
        "BGE-small, MiniLM-L12, Gemini Embedding 2 and EmbeddingGemma 2 contribute one 400 × 30,000 score table each. They are staged privately on Vercel.",
      ],
      [
        "During the turn",
        "Four searches for a clue when you guess",
        "The signed-in Core clue giver uses the key. It checks up to 64 legal candidates per number from 1 to 4, predicts friendly hits and vetoes risky Vet choices. The goal is a clue several readers can follow.",
      ],
      [
        "Other seats",
        "BGE-small handles the opposing pair and requested hints",
        "Typing your own clue bypasses hint generation. Guests play locally. A fully automated BGE pair keeps its matching scores.",
      ],
    ],
    verdict:
      "No live GPT or Gemini generation. Four uses about 192 MB of precomputed scores on the server. Network, account checks and loading still cost time.",
  },
  read: {
    title: "English guess",
    steps: [
      [
        "Offline",
        "Pack likely responses to 30,000 clues",
        "Local combines Gemma, links, Qwen3 8B association signals and a fitted correction. Combined adds Gemini. SWOW adds association frequencies collected from people. All are folded into one 12 MB score table.",
      ],
      [
        "During the turn",
        "Read one row and decide when to stop",
        "The signed-in English Core reader receives the public clue, count and remaining card indices. It ranks the cards and uses thresholds to decide how many to try. It receives no secret roles.",
      ],
      [
        "Only on a miss",
        "Look up a new clue through the standard function",
        "An uncached human clue can trigger one Cloudflare Workers AI EmbeddingGemma 2 call with a fixed control word. An unknown clue is different from a provider error, which pauses play.",
      ],
    ],
    verdict:
      "No live Qwen call. The separate GPT-6 Luna call requires selecting Explain for a recommendation or review.",
  },
  trial: {
    title: "GPT tests",
    steps: [
      [
        "Offline comparison",
        "Same board, same information",
        "Astra (GPT-6.3), Sol (GPT-6.2) and Terra (GPT-6.1) generated English clues and ranked human clues. Astra and Sol also judged Italian openings. These GPTs are study participants, not the default bots.",
      ],
      [
        "If used live",
        "A model would need to see each new board",
        "The original clue test used one opening per request. A GPT clue took seconds including CLI and transport. Ranking tests batched eight clues, with small separate single-call probes for latency.",
      ],
      [
        "Decision",
        "Keep GPT experiments off the normal path",
        "The largest English clue gains occurred when other GPTs judged GPT output. The clearest guessing lead was on one sample of triples. Neither establishes a consistent advantage with people.",
      ],
    ],
    verdict:
      "A targeted experiment on hard triples could be useful. There is no evidence here for paying the extra time on every turn.",
  },
};
function drawCost() {
  const p = paths[ui.route];
  $("paths").innerHTML = Object.entries(paths)
    .map(
      ([k, r]) =>
        '<button data-route="' + k + '" aria-pressed="' + (k === ui.route) + '">' + r.title + "</button>",
    )
    .join("");
  $("pipeline").innerHTML =
    p.steps
      .map(
        ([category, title, body], i) =>
          '<div class="flow"><span class="num ' +
          (i ? "online" : "") +
          '">' +
          ["01", "02", "03"][i] +
          '</span><div><div class="minihead">' +
          category +
          "</div><h3>" +
          title +
          "</h3><p>" +
          body +
          "</p></div></div>",
      )
      .join("") +
    '<div class="take">' +
    p.verdict +
    "</div>";
  let html = "",
    next = "";
  const rr = (d, k, n, i) => [n, d[k].median, time(d[k].median), i];
  if (ui.route === "it") {
    html = meters(
      "Warm clue search · app code",
      [
        rr(live, "small", "3k", 5),
        rr(live, "control", "10k", 5),
        rr(live, "wide", "Previous 30k", 1),
        rr(live, "revised", "Revised 30k", 0),
      ],
      "Apple M5 Pro, warm Node, 32 boards in both orders. The two 30k profiles share one download. The 95th percentiles were " +
        time(live.wide.p95) +
        " and " +
        time(live.revised.p95) +
        ".",
    );
    const total = network.reduce((v, r) => v + r.bytes, 0);
    const basic = network
      .filter((r) => r.file.startsWith("associations") || r.file === "manifest.json")
      .reduce((v, r) => v + r.bytes, 0);
    const narrow = network
      .filter((r) => !r.file.startsWith("owners") && !r.file.startsWith("clues-10000"))
      .reduce((v, r) => v + r.bytes, 0);
    html += meters(
      "First transfer · Italian data",
      [
        ["Guess only", basic, unit(basic / 1e6, 2) + " MB", 5],
        ["10k clues", narrow, unit(narrow / 1e6, 2) + " MB", 1],
        ["30k clues", total, unit(total / 1e6, 2) + " MB", 0],
      ],
      "Production gzip response bodies, including the manifest. The extra 20k add " +
        unit((total - narrow) / 1e6, 2) +
        " MB. The E5 model is separate at 118.31 MB uncompressed. Browser cache and encoding affect actual downloads.",
    );
    html += meters(
      "Ranking after encoding",
      [rr(timers, "itDirect", "E5 direct", 5), rr(timers, "itEnhanced", "E5 + links", 0)],
      "A new Italian word took " +
        time(timers.itEncode.median) +
        " to encode at the median. Timings use 128 synthetic inputs. They exclude network and rendering.",
    );
    next = chartLink("6b1", "See how offline tables reduce scoring to about 19 ms");
  } else if (ui.route === "give") {
    const f = dataset.fixed;
    html = meters(
      "Warm search · same English deck",
      [
        ["BGE live", f.live.medianMs, time(f.live.medianMs), 5],
        ["BGE table", f.fixed.medianMs, time(f.fixed.medianMs), 1],
        ["Four float", f.four.medianMs, time(f.four.medianMs), 0],
        ["Four byte", f.byte.medianMs, time(f.byte.medianMs), 2],
      ],
      "120 timings per method. Extra table sizes are 48 MB for BGE, 192 MB for Four and 48.02 MB for packed Four. Building a BGE table took 10.41 s once. Four loads existing tables. The deployed English partner uses float scores.",
    );
    html += meters(
      "Earlier BGE optimization · both sides",
      [
        ["Before", 459.6, "459.6 ms", 5],
        ["Optimized", 186.2, "186.2 ms", 0],
      ],
      "The scorer kept the 30k vocabulary and matched every result. This separate test scores both sides. The regular English Play turn only searches for its active side.",
    );
    next = chartLink("1d1", "Compare the alternate clue searches");
  } else if (ui.route === "read") {
    html = meters(
      "Ranking after encoding · public board",
      [
        rr(timers, "enDirect", "BGE direct", 5),
        rr(timers, "enEnhanced", "BGE + bridges", 1),
        rr(timers, "enCombined", "Packed hit", 0),
      ],
      "128 synthetic inputs. A new BGE term took " +
        time(timers.enEncode.median) +
        " to encode. Bridges sometimes embed definitions, raising the 95th percentile of ranking to " +
        time(timers.enEnhanced.p95) +
        ". A packed hit skips encoding.",
    );
    html += meters(
      "How often a lookup worked",
      [
        ["Table hit", 7097, "92.1%", 0],
        ["Missing", 606, "7.9%", 5],
      ],
      "7,097 of 7,703 Cultural Codes turns had an entry. Coverage is study-specific. This is not a forecast of the production miss rate.",
    );
    next = chartLink("2d1", "Compare the association sources");
  } else {
    const a = spec("1a1").rows,
      b = spec("2a1").rows;
    html = meters(
      "Clue giver · one opening per call",
      a.map((r, i) => [r.name, r.ms, time(r.ms), [5, 0, 3, 2, 4][i]]),
      "The first two timings use warm Node. GPT times include CLI startup and transport. All five methods are shown on the same linear clock.",
    );
    html += meters(
      "Guesser · single-call probes",
      b.filter((r) => r.family === "GPT").map((r, i) => [r.name, r.ms, time(r.ms), [3, 2, 4][i]]),
      "Eight separate single calls per GPT. The main accuracy sample used batched requests. These are command timings, not predictions of an API’s latency.",
    );
    next =
      chartLink("2v", "Plot recall against the share of live GPT calls") +
      "<br>" +
      chartLink("2b5", "See the fresh three-target clues");
  }
  $("speed").innerHTML = html;
  $("costchart").innerHTML = '<div style="margin-top:9px">' + next + "</div>";
}
function estimate() {
  const val = (k) => Math.min(100000, Math.max(0, Number($(k).value) || 0));
  const cost =
    (val("calls") * 0.6) / 1e6 +
    (val("cpu") * 0.128) / 3600 +
    (val("mem") * 0.0106) / 3600 +
    (val("tokens") * 0.0017) / 1e6;
  $("costs").innerHTML =
    "<strong>$" +
    unit(cost, 8) +
    " per game</strong> · $" +
    unit(1000 * cost, 4) +
    " per 1,000 games at these inputs.";
}

const examples = [
  [
    "21005",
    "EN · Giving a clue · HAYDN or SIGNING",
    "SIGNING connects CONTRACT with the HAND that signs it. The simulated reader ranked both targets and would try both. For HAYDN it ranked OPERA then enemy EUROPE, but would stop after OPERA. The apparent second mistake never happened.",
  ],
  [
    "21041",
    "EN · Giving a clue · HARMONICA or KEYBOARDS",
    "KEYBOARDS connects PIANO with KEY more directly. The reader ranked the two cards first but planned only one guess. Improving the ranking and changing the decision to continue are different problems.",
  ],
  [
    "apple",
    "EN · Guessing · APPLE 2",
    "This constructed board tests APPLE as a food and a compound. If the intended pair is PIE and ORANGE, the packed ranking finds both, and BGE finds one. The packed reader would stop after PIE at its current threshold. The intended pair here is illustrative.",
  ],
  [
    "50501",
    "IT · Giving a clue · MERCANTILE or PAGLIACCIO",
    "MERCANTILE can point to commerce and a merchant ship, connecting NEGOZIO and MARINAIO. PAGLIACCIO asks a person to link three things with little obvious common ground. This board also appeared in the local browser checks.",
  ],
  [
    "50512",
    "IT · Giving a clue · GRAPPE or INSETTI",
    "INSETTI points directly to ZANZARA and APE. The earlier 10k already found this pair. Here the revision helped by rejecting the additional 30k distraction and recovering the simpler clue.",
  ],
  [
    "50510",
    "IT · Giving a clue · GELIDE or UMIDA",
    "UMIDA points to moisture in RUGIADA and PALUDE. GELIDE also tries to collect GELATINA. The revision can use a new word without keeping a fragile third target.",
  ],
  [
    "pioggia",
    "IT · Guessing · PIOGGIA 1",
    "On this constructed rain example, bare E5 chose the enemy SPIAGGIA. The association reader moves the friendly OMBRELLO to first. This earlier improvement applies to all vocabulary sizes. It is unchanged in the 30k deployment.",
  ],
  [
    "63",
    "IT · Bot pair · PIZZA or RAVIOLI",
    "The larger bank offers RAVIOLI for ANTIPASTO, PEPERONE and CUCINA. The entire match lasted 9 turns instead of 13. The opening is one difference among many later decisions.",
  ],
  [
    "84",
    "IT · Counterexample · SATELLITE or TORTUOSA",
    "The 30k bot pair finished in 8 turns instead of 12. Yet SATELLITE for ASTRONAUTA and GLOBO may be easier for a person than TORTUOSA for TRONCO, TARTARUGA and CASCATA. A fast bot match is a poor substitute for a human judgment.",
  ],
];
function fitTiles() {
  const words = Array.from(document.querySelectorAll(".cardword"));
  const scales = words.map((el) => Math.min(1, (el.parentElement.clientWidth - 4) / el.offsetWidth));
  words.forEach((el, i) => {
    el.style.transform = "scaleX(" + scales[i] + ")";
  });
}
function renderBoard() {
  const id = ui.example,
    c = cases.find((x) => String(x.n) === id);
  $("example").value = id;
  const isRead = Array.isArray(c.old),
    isEn = c.language === "en",
    pair = ["63", "84"].includes(id);
  const cards = c.cards || c.words.map((w) => [w, null]);
  let opts = [];
  if (isRead) {
    const after = isEn ? c.after.picks : c.after;
    opts = [
      ["old", isEn ? "Local BGE" : "E5 direct", c.old],
      ["after", isEn ? "Combined + SWOW" : "E5 + links", after],
    ].map(([v, n, w]) => [
      v,
      n,
      w
        .slice(0, isEn ? 2 : 1)
        .map((a) => a.toUpperCase())
        .join(" + "),
      isEn ? "First two ranked" : "First pick",
      w.slice(0, isEn ? 2 : 1).map((a) => a.toUpperCase()),
    ]);
  } else {
    const labels = isEn
      ? [
          ["old", "BGE"],
          ["after", "Four"],
        ]
      : pair
        ? [
            ["old", "10k meaning"],
            ["after", "Previous 30k"],
          ]
        : [
            ["old", "E5 10k"],
            ["ten", "10k meaning"],
            ["wide", "Previous 30k"],
            ["after", "Revised 30k"],
          ];
    opts = labels.map(([k, n]) => [k, n, c[k].clue + " " + c[k].n, c[k].targets.join(" + "), c[k].targets]);
  }
  if (!opts.find((x) => x[0] === ui.version)) ui.version = "after";
  const selected = opts.find((o) => o[0] === ui.version);
  const btns = opts
    .map(
      ([k, n, title, description]) =>
        '<button class="tabcase" data-version="' +
        k +
        '" aria-pressed="' +
        (k === ui.version) +
        '"><span class="minihead">' +
        esc(n) +
        "</span><strong>" +
        esc(title) +
        "</strong><span>" +
        esc(description) +
        "</span></button>",
    )
    .join("");
  const title = isRead ? (isEn ? "APPLE 2" : "PIOGGIA 1") : "Board " + id;
  const source = isRead ? "Constructed example" : pair ? "Recorded simulation" : "Generated opening";
  let disclosure = cards.some((c) => c[1])
    ? '<label><input id="showKey" type="checkbox" ' + (ui.key ? "checked" : "") + "> Show answer key</label>"
    : "";
  let tiles = "";
  for (const [w, side] of cards) {
    const i = selected[4].indexOf(w),
      bad = isRead && side && side !== "friendly" && i >= 0;
    const show = ui.key && side;
    const marker = show
      ? { friendly: "Team", enemy: "Rival", assassin: "Vet", neutral: "Neutral" }[side]
      : "";
    const classes = [
      "tile",
      w.length > 8 ? "long" : "",
      show ? side : "",
      i >= 0 ? (bad ? "mistake" : "chosen") : "",
    ].join(" ");
    tiles +=
      '<div class="' +
      classes +
      '">' +
      (i >= 0 ? "<em>" + (isRead ? i + 1 : "✓") + "</em>" : "") +
      '<span class="cardword">' +
      esc(w) +
      "</span>" +
      (marker ? '<span class="marker">' + marker + "</span>" : "") +
      "</div>";
  }
  const decision = c[ui.version]?.reader;
  const summary = decision
    ? "<p><strong>Packed ranking</strong> · " +
      decision.picks.join(" → ") +
      ". Planned attempts · " +
      decision.attempts +
      ".</p>"
    : "";
  const go = isRead ? (isEn ? "2a1" : "4a1") : isEn ? "1a1" : pair ? "5e1" : "3a1a";
  $("replay").innerHTML =
    '<div class="between heading" style="margin-top:16px"><h2>' +
    esc(title) +
    "</h2><small>" +
    source +
    '</small></div><div class="caseButtons">' +
    btns +
    "</div>" +
    '<div class="between boardTools"><small>' +
    (isRead ? "Numbers mark ranked picks." : "Checks mark the intended cards.") +
    "</small>" +
    disclosure +
    "</div>" +
    '<div class="boardGrid">' +
    tiles +
    '</div><div class="explainer">' +
    summary +
    "<p>" +
    esc(examples.find((x) => x[0] === id)[2]) +
    "</p><p>" +
    chartLink(go, "Compare the full sample") +
    "</p></div>";
  fitTiles();
  if ($("showKey"))
    $("showKey").onchange = () => {
      ui.key = $("showKey").checked;
      renderBoard();
      $("showKey").focus({ preventScroll: true });
    };
}
function view(id) {
  if (ui.view !== id && window.scrollY > 0) window.scrollTo(0, 0);
  ui.view = id;
  for (const el of document.querySelectorAll("main>section")) el.hidden = el.id !== id;
  for (const el of document.querySelectorAll("nav button"))
    el.setAttribute("aria-current", String(el.dataset.nav === id));
  if (id === "start") renderStart();
  if (id === "explore") refreshPanel();
  if (id === "cost") {
    drawCost();
    estimate();
  }
  if (id === "boards") renderBoard();
  if (id === "effects") drawEffects();
  if (id === "partners") drawMatrix();
}
function jump(k) {
  const p = spec(k);
  if (!p) return;
  if (window.scrollY > 0) window.scrollTo(0, 0);
  $("group").value = k[0];
  $("search").value = "";
  ui.active = k;
  view("explore");
  catalog(k);
}
function pick(name) {
  const target = document.activeElement,
    wasKey = target?.dataset.pick === name;
  const sc = $("rank").scrollTop,
    scrollChart = document.querySelector(".rankchart")?.scrollTop || 0;
  ui.selected = name;
  drawPlot();
  $("rank").scrollTop = sc;
  const list = document.querySelector(".rankchart");
  if (list) list.scrollTop = scrollChart;
  if (wasKey)
    [...document.querySelectorAll((target.classList.contains("pt") ? ".pt" : ".metricrow") + "[data-pick]")]
      .find((x) => x.dataset.pick === name)
      ?.focus({ preventScroll: true });
}
document.addEventListener("click", (e) => {
  const item = e.target.closest("button,[data-chart],[data-pick]");
  if (!item) return;
  const d = item.dataset;
  if (d.case) {
    ui.example = d.case;
    ui.version = "after";
    ui.key = false;
  }
  if (d.nav) view(d.nav);
  if (d.chart) {
    jump(d.chart);
    if (d.model) {
      ui.selected = d.model;
      ui.y = d.outcome || "y";
      refreshPanel();
    }
  }
  if (d.route) {
    ui.route = d.route;
    drawCost();
  }
  if (d.pick) pick(d.pick);
  if (d.version) {
    ui.version = d.version;
    renderBoard();
    document.querySelector('[data-version="' + d.version + '"]')?.focus({ preventScroll: true });
  }
  if ((d.nav || d.chart) && window.scrollY > 80) window.scrollTo(0, 0);
});
document.addEventListener("keydown", (e) => {
  if (e.target.matches("svg .pt") && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    e.target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  }
});
$("nPanel").textContent =
  plots.length +
  " views, grouped by role. A view can be a slice or a repeat of an earlier test. Compare methods within the same view.";
$("group").innerHTML = options(
  groups.map((g, i) => [i, g]),
  0,
);
$("group").onchange = () => {
  $("search").value = "";
  catalog();
};
$("search").oninput = () => catalog(ui.active);
$("panel").onchange = (e) => choosePanel(e.target.value);
$("reset").onclick = () => {
  $("group").value = "0";
  $("search").value = "";
  catalog("1a1");
};
$("xaxis").onchange = (e) => {
  ui.x = e.target.value;
  refreshPanel();
};
$("yaxis").onchange = (e) => {
  ui.y = e.target.value;
  refreshPanel();
};
$("save").onclick = saveCSV;
$("example").innerHTML = options(
  examples.map((x) => x.slice(0, 2)),
  ui.example,
);
$("example").onchange = (e) => {
  ui.example = e.target.value;
  ui.version = "after";
  ui.key = false;
  renderBoard();
};
for (const k of ["cpu", "mem", "calls", "tokens"]) $(k).oninput = estimate;
drawStories();
catalog("1a1");
view("start");
const fragment = location.hash.slice(1);
if (spec(fragment)) jump(fragment);
else if (["cost", "effects", "boards", "explore", "partners"].includes(fragment)) view(fragment);
else if (examples.some((e) => e[0] === fragment)) {
  ui.example = fragment;
  view("boards");
}
let widthSnapshot = 0;
new ResizeObserver((entries) => {
  const w = Math.round(entries[0].contentRect.width);
  if (w === widthSnapshot) return;
  widthSnapshot = w;
  if (ui.view === "start") renderStart();
  if (ui.view === "explore") drawPlot();
  if (ui.view === "boards") fitTiles();
}).observe(document.querySelector("main"));
