// Regenerates assets/contribution-chart.svg from the public GitHub contributions calendar.
// Style: dark trading-terminal area chart - red glow line, red gradient fill, grid, right-side y ticks,
// header with a 1Y pill, 7D AVG legend and yearly totals, a persistent LATEST readout with a live dot,
// and an eased hover tour (crosshair + pulsing dot + tooltip) that cycles through the meaningful days.
// Data: 7-day rolling average (raw daily count is shown in the tour tooltip).
// All motion is CSS inside the SVG (README embeds it as an <img>, so no JS/hover) and is disabled under
// prefers-reduced-motion. No dependencies. Run: node scripts/update-contributions.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const USER = process.env.GH_USER || "cha0312-dev";
const DAYS = 365;
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outFile = resolve(root, "assets/contribution-chart.svg");

const res = await fetch(`https://github.com/users/${USER}/contributions`, {
  headers: { "User-Agent": "Mozilla/5.0", Accept: "text/html" },
});
if (!res.ok) throw new Error(`contributions fetch failed: ${res.status}`);
const html = await res.text();

const tips = {};
for (const m of html.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>([^<]+)<\/tool-tip>/g)) tips[m[1]] = m[2].trim();
const series = [];
for (const tag of html.match(/<td[^>]*ContributionCalendar-day[^>]*>/g) || []) {
  const id = (tag.match(/id="([^"]+)"/) || [])[1];
  const date = (tag.match(/data-date="([^"]+)"/) || [])[1];
  if (!id || !date) continue;
  const t = tips[id] || "";
  series.push({ date, n: t.startsWith("No ") ? 0 : parseInt(t, 10) || 0 });
}
series.sort((a, b) => a.date.localeCompare(b.date));
if (!series.length) throw new Error("no contribution cells parsed");

const days = series.slice(-DAYS);
const raws = days.map((d) => d.n);
// 7-day trailing average
const values = days.map((d, i) => {
  let sum = 0, cnt = 0;
  for (let j = Math.max(0, i - 6); j <= i; j++) { sum += days[j].n; cnt++; }
  return sum / cnt;
});
const labels = days.map((d) => d.date);

const totalContrib = raws.reduce((a, b) => a + b, 0);
const activeDays = raws.filter((n) => n > 0).length;

// ---------- geometry ----------
const W = 1200, H = 600;
const x0 = 40, x1 = 1112, yTop = 108, yBot = 520;
const plotW = x1 - x0, plotH = yBot - yTop;
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const dateLabel = (idx) => `${MONTHS[Number(labels[idx].slice(5, 7)) - 1]} ${Number(labels[idx].slice(8, 10))}`;

const rawMax = Math.max(...values, 0.001);
function niceStep(v) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / p;
  let m = 1;
  if (f > 5) m = 10; else if (f > 2.5) m = 5; else if (f > 1.2) m = 2;
  return m * p;
}
const step = niceStep(rawMax / 4);
const yMax = Math.ceil(rawMax / step) * step;
const ticks = [];
for (let v = 0; v <= yMax + 1e-9; v += step) ticks.push(Number(v.toFixed(2)));

const xAt = (i) => x0 + (plotW * i) / (values.length - 1);
const yAt = (v) => yBot - (plotH * v) / yMax;

const pts = values.map((v, i) => [Number(xAt(i).toFixed(1)), Number(yAt(v).toFixed(1))]);
const line = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p[0]} ${p[1]}`).join(" ");
const area = `${line} L ${x1} ${yBot} L ${x0} ${yBot} Z`;
let pathLen = 0;
for (let i = 1; i < pts.length; i++) pathLen += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);

// y grid + right-side labels
let grid = "";
for (const t of ticks) {
  const y = yAt(t).toFixed(1);
  const strong = t === 0;
  grid += `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="#ffffff" stroke-opacity="${strong ? 0.16 : 0.07}" stroke-width="1"/>`;
  grid += `<text x="${W - 30}" y="${(Number(y) + 5).toFixed(1)}" text-anchor="end" font-family="${MONO}" font-size="16" fill="#8b949e">${t}</text>`;
}

// month boundaries: dashed verticals + labels
let vgrid = "";
let xlabels = "";
for (let i = 0; i < labels.length; i++) {
  if (labels[i].slice(8) === "01") {
    const x = xAt(i).toFixed(1);
    vgrid += `<line x1="${x}" y1="${yTop}" x2="${x}" y2="${yBot}" stroke="#ffffff" stroke-opacity="0.10" stroke-width="1" stroke-dasharray="2 7"/>`;
    if (xAt(i) > x0 + 34 && xAt(i) < x1 - 20) {
      xlabels += `<text x="${(xAt(i) + 8).toFixed(1)}" y="${yBot + 27}" font-family="${MONO}" font-size="15" letter-spacing="1" fill="#8b949e" fill-opacity="0.8">${MONTHS[Number(labels[i].slice(5, 7)) - 1]}</text>`;
    }
  }
}

// header: active 1Y pill + 7D AVG legend on the left, yearly totals on the right
const headerSvg =
  `<rect x="${x0}" y="30" width="50" height="28" rx="8" fill="#e0312b" fill-opacity="0.16" stroke="#e0312b" stroke-opacity="0.35" stroke-width="1"/>` +
  `<text x="${x0 + 25}" y="49.5" text-anchor="middle" font-family="${MONO}" font-size="16" font-weight="700" letter-spacing="1.2" fill="#f0f6fc">1Y</text>` +
  `<line x1="${x0 + 68}" y1="44" x2="${x0 + 86}" y2="44" stroke="#ff3b30" stroke-width="3" stroke-linecap="round"/>` +
  `<text x="${x0 + 94}" y="48.5" font-family="${MONO}" font-size="13" letter-spacing="1.2" fill="#8b949e">7D AVG</text>` +
  `<text x="${W - 30}" y="48.5" text-anchor="end" font-family="${MONO}" font-size="14" letter-spacing="1.2" fill="#8b949e"><tspan fill="#f0f6fc" font-weight="700">${totalContrib}</tspan> CONTRIBUTIONS · <tspan fill="#f0f6fc" font-weight="700">${activeDays}</tspan> ACTIVE DAYS</text>`;

// persistent latest readout + live dot on the final data point
const lastIdx = values.length - 1;
const lastVal = values[lastIdx].toFixed(2);
const lastDateStr = dateLabel(lastIdx);
const lx = xAt(lastIdx).toFixed(1), ly = yAt(values[lastIdx]).toFixed(1);
const chipW = 204, chipH = 26;
const chipX = x0 + 6, chipY = yBot - chipH - 10;
const liveSvg =
  `<g class="live">` +
    `<circle class="live-halo" cx="${lx}" cy="${ly}" r="6" fill="none" stroke="#ff3b30" stroke-width="1.8"/>` +
    `<circle cx="${lx}" cy="${ly}" r="4.5" fill="#ff3b30" stroke="#0d1117" stroke-width="2"/>` +
    `<rect x="${chipX}" y="${chipY}" width="${chipW}" height="${chipH}" rx="7" fill="#0d1117" fill-opacity="0.82" stroke="#30363d" stroke-width="1"/>` +
    `<circle cx="${chipX + 14}" cy="${chipY + chipH / 2}" r="3.5" fill="#ff3b30"/>` +
    `<text x="${chipX + 25}" y="${chipY + 17.5}" font-family="${MONO}" font-size="12.5" letter-spacing="1" fill="#8b949e">LATEST <tspan fill="#f0f6fc" font-weight="700">${lastVal}</tspan> · ${lastDateStr}</text>` +
  `</g>`;

// ---------- hover tour: simulated hover (crosshair + dot + tooltip), loops through meaningful days ----------
function buildStops(vals) {
  const n = vals.length;
  // contiguous runs where the rolling average is above zero
  const runs = [];
  let s = -1;
  for (let i = 0; i < n; i++) {
    const on = vals[i] > 0.01;
    if (on && s < 0) s = i;
    if ((!on || i === n - 1) && s >= 0) {
      const end = on ? i : i - 1;
      let peak = s;
      for (let j = s; j <= end; j++) if (vals[j] > vals[peak]) peak = j;
      runs.push({ start: s, end, peak });
      s = -1;
    }
  }
  const picked = new Map(); // idx -> priority (higher wins)
  const add = (idx, pr) => {
    if (idx < 0 || idx >= n) return;
    if (!picked.has(idx) || picked.get(idx) < pr) picked.set(idx, pr);
  };
  for (const r of runs) {
    if (vals[r.peak] < 0.4) continue; // ignore tiny blips
    add(r.peak, 5);
    add(r.start, 3);
  }
  add(n - 1, 6); // latest day always gets a stop
  if (!picked.size) add(Math.round((n - 1) / 2), 2); // flat year: one baseline stop
  let list = [...picked.entries()].map(([idx, pr]) => ({ idx, pr })).sort((a, b) => a.idx - b.idx);
  // drop minor stops that sit too close to a stronger one
  list = list.filter((o) => o.pr >= 5 || !list.some((p) => p.idx !== o.idx && p.pr > o.pr && Math.abs(p.idx - o.idx) < 6));
  // keep the loop short: at most 7 stops, trimming the lowest-priority minor stops first
  while (list.length > 7) {
    let drop = -1, low = Infinity;
    for (let i = 0; i < list.length; i++) {
      if (list[i].pr >= 5) continue;
      if (list[i].pr < low) { low = list[i].pr; drop = i; }
    }
    if (drop < 0) break;
    list.splice(drop, 1);
  }
  return list.map((o) => o.idx);
}

const stopIdx = buildStops(values);
const SLOT = 2.6;  // seconds each stop stays on screen
const INTRO = 2.0; // wait for the line draw-in before the tour starts
const CYCLE = stopIdx.length * SLOT;
const pct = (sec) => ((sec / CYCLE) * 100).toFixed(2);
const P_IN = pct(0.3);            // fade/slide in
const P_HOLD = pct(SLOT - 0.4);   // hold, then fade out before the next stop

let tourSvg = "";
stopIdx.forEach((idx, k) => {
  const x = xAt(idx);
  const y = yAt(values[idx]);
  const v = values[idx].toFixed(2);
  const raw = raws[idx];
  const dateStr = dateLabel(idx);
  const tw = 184, th = 86;
  let bx = x + 16;
  if (bx + tw > x1 - 4) bx = x - 16 - tw;
  bx = Math.max(x0 + 4, Math.min(bx, x1 - tw - 4));
  const by = Math.max(yTop - 4, Math.min(y - th - 16, yBot - th - 8));
  const dayLine = raw > 0 ? `▲ ${raw} ON THE DAY` : "NO CONTRIBUTIONS";
  const dayFill = raw > 0 ? "#f3a89c" : "#8b949e";
  const delay = (INTRO + k * SLOT).toFixed(2);
  tourSvg += `<g class="stop" style="--d:${delay}s">` +
    `<line class="cross" style="--d:${delay}s;transform-origin:${x.toFixed(1)}px ${yTop - 8}px" x1="${x.toFixed(1)}" y1="${yTop - 8}" x2="${x.toFixed(1)}" y2="${yBot}" stroke="#ffffff" stroke-opacity="0.30" stroke-width="1" stroke-dasharray="4 5"/>` +
    `<circle class="ping" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" fill="none" stroke="#ff3b30" stroke-width="1.8"/>` +
    `<circle class="dotc" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.5" fill="#ff3b30" stroke="#0d1117" stroke-width="2"/>` +
    `<g class="tip">` +
      `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${tw}" height="${th}" rx="10" fill="#161b22" stroke="#30363d" stroke-width="1"/>` +
      `<text x="${(bx + 16).toFixed(1)}" y="${(by + 32).toFixed(1)}" font-family="${MONO}" font-size="23" font-weight="700" fill="#f0f6fc">${v}</text>` +
      `<text x="${(bx + 16).toFixed(1)}" y="${(by + 51).toFixed(1)}" font-family="${MONO}" font-size="12" letter-spacing="0.9" fill="#8b949e">${dateStr} · 7D AVG</text>` +
      `<text x="${(bx + 16).toFixed(1)}" y="${(by + 71).toFixed(1)}" font-family="${MONO}" font-size="12.5" font-weight="600" letter-spacing="0.6" fill="${dayFill}">${dayLine}</text>` +
    `</g>` +
  `</g>`;
});

const cyc = CYCLE.toFixed(2);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Contribution activity chart — ${totalContrib} contributions across ${activeDays} active days over the last year, 7-day rolling average, latest ${lastVal} on ${lastDateStr}">
  <style>
    .stop, .tip, .cross, .dotc, .ping, .live-halo { opacity: 0; }
    .tip { transform: translateY(7px); }
    .cross { transform-box: view-box; transform: scaleY(0); }
    .dotc, .ping, .live-halo { transform-box: fill-box; transform-origin: center; }
    .dotc { transform: scale(0.2); }
    .ping, .live-halo { transform: scale(0.5); }
    .draw { stroke-dasharray: ${pathLen.toFixed(1)}; stroke-dashoffset: 0; }
    @media (prefers-reduced-motion: no-preference) {
      .stop { animation: tourfade ${cyc}s linear infinite; animation-delay: var(--d); }
      .tip { animation: tipin ${cyc}s cubic-bezier(.2,.7,.2,1) infinite; animation-delay: var(--d); }
      .cross { animation: crossin ${cyc}s ease-out infinite; animation-delay: var(--d); }
      .dotc { animation: dotin ${cyc}s cubic-bezier(.2,.8,.2,1) infinite; animation-delay: var(--d); }
      .ping { animation: ping ${(SLOT / 2).toFixed(2)}s ease-out infinite; animation-delay: var(--d); }
      .live-halo { animation: ping 2.6s ease-out infinite; }
      .draw { animation: draw 1.7s cubic-bezier(.3,.7,.2,1) 0.1s both; }
      .area { animation: areain 0.9s ease-out 0.85s both; }
      .live { animation: livein 0.6s ease-out 1.7s both; }
    }
    @keyframes tourfade { 0% { opacity: 0; } ${P_IN}% { opacity: 1; } ${P_HOLD}% { opacity: 1; } ${pct(SLOT)}% { opacity: 0; } 100% { opacity: 0; } }
    @keyframes tipin { 0% { opacity: 0; transform: translateY(7px); } ${P_IN}% { opacity: 1; transform: translateY(0); } 100% { opacity: 1; transform: translateY(0); } }
    @keyframes crossin { 0% { opacity: 0; transform: scaleY(0); } ${P_IN}% { opacity: 1; transform: scaleY(1); } 100% { opacity: 1; transform: scaleY(1); } }
    @keyframes dotin { 0% { opacity: 0; transform: scale(0.2); } ${P_IN}% { opacity: 1; transform: scale(1); } 100% { opacity: 1; transform: scale(1); } }
    @keyframes ping { 0% { opacity: 0.75; transform: scale(0.5); } 100% { opacity: 0; transform: scale(2.4); } }
    @keyframes draw { from { stroke-dashoffset: ${pathLen.toFixed(1)}; } to { stroke-dashoffset: 0; } }
    @keyframes areain { from { opacity: 0; } to { opacity: 1; } }
    @keyframes livein { from { opacity: 0; } to { opacity: 1; } }
  </style>
  <defs>
    <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e0312b" stop-opacity="0.58"/>
      <stop offset="0.5" stop-color="#a81f1b" stop-opacity="0.24"/>
      <stop offset="1" stop-color="#e0312b" stop-opacity="0.03"/>
    </linearGradient>
    <filter id="glow" x="-10%" y="-30%" width="120%" height="160%">
      <feGaussianBlur stdDeviation="7"/>
    </filter>
    <clipPath id="plot"><rect x="${x0}" y="${yTop - 14}" width="${plotW}" height="${yBot - yTop + 14}"/></clipPath>
  </defs>
  <rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="#0d1117"/>
  ${headerSvg}
  <line x1="${x0}" y1="${yTop - 34}" x2="${W - 30}" y2="${yTop - 34}" stroke="#ffffff" stroke-opacity="0.06" stroke-width="1"/>
  ${grid}
  ${vgrid}
  <g clip-path="url(#plot)">
    <path class="area" d="${area}" fill="url(#fill)"/>
    <path class="draw" d="${line}" fill="none" stroke="#ff3a2e" stroke-opacity="0.55" stroke-width="8" stroke-linejoin="round" stroke-linecap="round" filter="url(#glow)"/>
    <path class="draw" d="${line}" fill="none" stroke="#ff3b30" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>
  </g>
  ${xlabels}
  ${liveSvg}
  ${tourSvg}
</svg>
`;

writeFileSync(outFile, svg, "utf8");
console.log(`wrote ${outFile} (${svg.length} bytes) - ${values.length} days, max avg ${rawMax.toFixed(2)}, yMax ${yMax}, total ${totalContrib} across ${activeDays} days, latest ${lastVal}, tour stops ${stopIdx.length} (${stopIdx.map((i) => labels[i]).join(", ")})`);
