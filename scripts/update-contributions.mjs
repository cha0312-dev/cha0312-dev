// Regenerates assets/contribution-chart.svg from the public GitHub contributions calendar.
// Style: dark trading-terminal area chart - red glow line, red gradient fill, grid, right-side y ticks,
// static period tabs (1D 1W 1M 3M 6M 1Y 2Y) with 1Y active. Data: 7-day rolling average of daily counts.
// No dependencies. Run: node scripts/update-contributions.mjs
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
// 7-day trailing average
const values = days.map((d, i) => {
  let sum = 0, cnt = 0;
  for (let j = Math.max(0, i - 6); j <= i; j++) { sum += days[j].n; cnt++; }
  return sum / cnt;
});
const labels = days.map((d) => d.date);

// ---------- geometry ----------
const W = 1200, H = 600;
const x0 = 40, x1 = 1112, yTop = 108, yBot = 520;
const plotW = x1 - x0, plotH = yBot - yTop;

const rawMax = Math.max(...values, 0.001);
function niceStep(v) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / p;
  let m = 1;
  if (f > 5) m = 10; else if (f > 2) m = 5; else if (f > 1) m = 2;
  return m * p;
}
const step = niceStep(rawMax / 4);
const yMax = Math.ceil(rawMax / step) * step;
const ticks = [];
for (let v = 0; v <= yMax + 1e-9; v += step) ticks.push(Number(v.toFixed(2)));

const xAt = (i) => x0 + (plotW * i) / (values.length - 1);
const yAt = (v) => yBot - (plotH * v) / yMax;

let line = "";
values.forEach((v, i) => { line += `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)} `; });
line = line.trim();
const area = `${line} L ${x1} ${yBot} L ${x0} ${yBot} Z`;

// y grid + right-side labels
let grid = "";
for (const t of ticks) {
  const y = yAt(t).toFixed(1);
  const strong = t === 0;
  grid += `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="#ffffff" stroke-opacity="${strong ? 0.16 : 0.07}" stroke-width="1"/>`;
  grid += `<text x="${W - 30}" y="${(Number(y) + 5).toFixed(1)}" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="16" fill="#8b949e">${t}</text>`;
}

// month boundaries: dashed verticals + labels
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
let vgrid = "";
let xlabels = "";
for (let i = 0; i < labels.length; i++) {
  if (labels[i].slice(8) === "01") {
    const x = xAt(i).toFixed(1);
    vgrid += `<line x1="${x}" y1="${yTop}" x2="${x}" y2="${yBot}" stroke="#ffffff" stroke-opacity="0.10" stroke-width="1" stroke-dasharray="2 7"/>`;
    if (xAt(i) > x0 + 34 && xAt(i) < x1 - 20) {
      xlabels += `<text x="${(xAt(i) + 8).toFixed(1)}" y="${yBot + 26}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="13" letter-spacing="1" fill="#8b949e" fill-opacity="0.65">${MONTHS[Number(labels[i].slice(5, 7)) - 1]}</text>`;
    }
  }
}

// period tabs (static - 1Y active)
const tabs = ["1D", "1W", "1M", "3M", "6M", "1Y", "2Y"];
const active = "1Y";
const tabY = 48;
let tabSvg = "";
tabs.forEach((t, i) => {
  const tx = x0 + (plotW * i) / (tabs.length - 1);
  const anchor = i === 0 ? "start" : i === tabs.length - 1 ? "end" : "start";
  const isActive = t === active;
  if (isActive) {
    tabSvg += `<rect x="${(tx - 4).toFixed(1)}" y="${tabY - 17}" width="42" height="26" rx="6" fill="#e0312b" fill-opacity="0.16"/>`;
    tabSvg += `<rect x="${tx.toFixed(1)}" y="${tabY + 16}" width="26" height="3" rx="1.5" fill="#ff3b30"/>`;
  }
  tabSvg += `<text x="${tx.toFixed(1)}" y="${tabY}" text-anchor="${anchor}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="17" font-weight="700" letter-spacing="1.5" fill="${isActive ? "#f0f6fc" : "#7d8590"}">${t}</text>`;
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Contribution activity chart — 7-day rolling average over the last year">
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
  ${tabSvg}
  <line x1="${x0}" y1="${yTop - 34}" x2="${W - 30}" y2="${yTop - 34}" stroke="#ffffff" stroke-opacity="0.06" stroke-width="1"/>
  ${grid}
  ${vgrid}
  <g clip-path="url(#plot)">
    <path d="${area}" fill="url(#fill)"/>
    <path d="${line}" fill="none" stroke="#ff3a2e" stroke-opacity="0.55" stroke-width="8" stroke-linejoin="round" stroke-linecap="round" filter="url(#glow)"/>
    <path d="${line}" fill="none" stroke="#ff3b30" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>
  </g>
  ${xlabels}
</svg>
`;

writeFileSync(outFile, svg, "utf8");
const last = values[values.length - 1];
console.log(`wrote ${outFile} (${svg.length} bytes) - ${values.length} days, max avg ${rawMax.toFixed(2)}, yMax ${yMax}, last ${last.toFixed(2)}`);
