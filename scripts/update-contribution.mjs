// Regenerates assets/contribution.svg from the public GitHub contributions calendar.
// No dependencies. Run: node scripts/update-contribution.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const USER = process.env.GH_USER || "cha0312-dev";
const TITLE = process.env.GH_TITLE || "wopwop's Contribution Graph";
const DAYS = 14;
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outFile = resolve(root, "assets/contribution.svg");

const res = await fetch(`https://github.com/users/${USER}/contributions`, {
  headers: { "User-Agent": "Mozilla/5.0", "Accept": "text/html" },
});
if (!res.ok) throw new Error(`contributions fetch failed: ${res.status}`);
const html = await res.text();

const tips = {};
for (const m of html.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>([^<]+)<\/tool-tip>/g)) {
  tips[m[1]] = m[2].trim();
}
const series = [];
for (const tag of html.match(/<td[^>]*ContributionCalendar-day[^>]*>/g) || []) {
  const id = (tag.match(/id="([^"]+)"/) || [])[1];
  const date = (tag.match(/data-date="([^"]+)"/) || [])[1];
  if (!id || !date) continue;
  const t = tips[id] || "";
  const n = t.startsWith("No ") ? 0 : parseInt(t, 10) || 0;
  series.push({ date, n });
}
series.sort((a, b) => a.date.localeCompare(b.date));
if (!series.length) throw new Error("no contribution cells parsed");
const data = series.slice(-DAYS);

// ---- geometry ----
const W = 1200, H = 560;
const L = 112, R = 1138, T = 118, B = 462;         // plot box
const max = Math.max(...data.map((d) => d.n), 1);
const step = Math.max(1, Math.ceil(max / 4));
const yMax = step * 4;
const x = (i) => L + ((R - L) * i) / (data.length - 1);
const y = (v) => B - ((B - T) * v) / yMax;
const pts = data.map((d, i) => [x(i), y(d.n)]);

// Catmull-Rom -> cubic bezier, clamped to the plot box
const clampY = (v) => Math.max(T, Math.min(B, v));
let line = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
for (let i = 0; i < pts.length - 1; i++) {
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
  const c1 = [p1[0] + (p2[0] - p0[0]) / 6, clampY(p1[1] + (p2[1] - p0[1]) / 6)];
  const c2 = [p2[0] - (p3[0] - p1[0]) / 6, clampY(p2[1] - (p3[1] - p1[1]) / 6)];
  line += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
}
const area = `${line} L ${pts[pts.length - 1][0].toFixed(1)} ${B} L ${pts[0][0].toFixed(1)} ${B} Z`;

const mono = `ui-monospace, SFMono-Regular, Menlo, Consolas, 'Courier New', monospace`;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

let grid = "";
for (let v = 0; v <= yMax; v += step) {
  const yy = y(v).toFixed(1);
  grid += `<line x1="${L}" y1="${yy}" x2="${R}" y2="${yy}" stroke="#ffffff" stroke-opacity="${v === 0 ? 0.28 : 0.08}" stroke-width="1"/>`;
  grid += `<text x="${L - 16}" y="${(y(v) + 5).toFixed(1)}" text-anchor="end" font-family="${mono}" font-size="15" fill="#8b949e">${v}</text>`;
}
let vgrid = "";
let xlabels = "";
data.forEach((d, i) => {
  const xx = x(i).toFixed(1);
  vgrid += `<line x1="${xx}" y1="${T}" x2="${xx}" y2="${B}" stroke="#ffffff" stroke-opacity="0.05" stroke-width="1"/>`;
  xlabels += `<text x="${xx}" y="${B + 30}" text-anchor="middle" font-family="${mono}" font-size="15" fill="#8b949e">${Number(d.date.slice(8))}</text>`;
});
let dots = "";
pts.forEach(([px, py]) => {
  dots += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="5.5" fill="#ffffff"/>`;
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(TITLE)}">
  <defs>
    <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0.02"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="#0d1117"/>
  <text x="${W / 2}" y="54" text-anchor="middle" font-family="${mono}" font-size="22" font-weight="700" letter-spacing="1.5" fill="#e6edf3">${esc(TITLE)}</text>
  ${grid}
  ${vgrid}
  <path d="${area}" fill="url(#fill)"/>
  <path d="${line}" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  ${dots}
  ${xlabels}
  <text x="42" y="${(T + B) / 2}" transform="rotate(-90 42 ${(T + B) / 2})" text-anchor="middle" font-family="${mono}" font-size="15" fill="#8b949e">Contributions</text>
  <text x="${(L + R) / 2}" y="${B + 68}" text-anchor="middle" font-family="${mono}" font-size="15" fill="#8b949e">Days</text>
</svg>
`;

writeFileSync(outFile, svg, "utf8");
const total = data.reduce((s, d) => s + d.n, 0);
console.log(`wrote ${outFile} (${svg.length} bytes) - ${data.length} days, total ${total}, max ${max}`);
