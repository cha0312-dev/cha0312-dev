// Regenerates assets/stats-card.svg — dark "STATISTICS" card for the profile README.
// Data (all public, no secrets): contributions calendar (total, active days, streaks), REST API
// (stars, PRs, issues), commit search (commits + repos contributed to).
// No dependencies. Run: node scripts/update-stats.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const USER = process.env.GH_USER || "cha0312-dev";
const NAME = process.env.GH_NAME || "wopwop";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outFile = resolve(root, "assets/stats-card.svg");

const MONO = `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const C_BG = "#0d1117", C_PANEL = "#30363d", C_MUTED = "#8b949e", C_TEXT = "#c9d1d9", C_WHITE = "#f0f6fc", C_RED = "#ff3b30", C_TRACK = "#21262d";

// ---------- data ----------
const headers = { "User-Agent": "wopwop-profile-stats", Accept: "application/vnd.github+json" };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function api(url) {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`${url} -> ${r.status}`);
  return r.json();
}

// contributions calendar (public page, no auth header)
const calRes = await fetch(`https://github.com/users/${USER}/contributions`, { headers: { "User-Agent": "Mozilla/5.0", Accept: "text/html" } });
if (!calRes.ok) throw new Error(`contributions fetch failed: ${calRes.status}`);
const calHtml = await calRes.text();
const tips = {};
for (const m of calHtml.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>([^<]+)<\/tool-tip>/g)) tips[m[1]] = m[2].trim();
let days = [];
for (const tag of calHtml.match(/<td[^>]*ContributionCalendar-day[^>]*>/g) || []) {
  const id = (tag.match(/id="([^"]+)"/) || [])[1];
  const date = (tag.match(/data-date="([^"]+)"/) || [])[1];
  if (!date) continue;
  const t = tips[id] || "";
  days.push({ date, n: t.startsWith("No ") ? 0 : parseInt(t, 10) || 0 });
}
days.sort((a, b) => a.date.localeCompare(b.date));
if (!days.length) throw new Error("no contribution cells parsed");
days = days.slice(-365); // same 1Y window as the contribution chart, so both cards agree

const totalContrib = days.reduce((s, d) => s + d.n, 0);
const activeDays = days.filter((d) => d.n > 0).length;

let longest = 0, longestEnd = 0, run = 0;
for (let i = 0; i < days.length; i++) {
  if (days[i].n > 0) { run++; if (run > longest) { longest = run; longestEnd = i; } } else run = 0;
}
let current = 0;
for (let i = days.length - 1; i >= 0; i--) { if (days[i].n > 0) current++; else break; }
const longestStart = longestEnd - longest + 1;
const currentStart = days.length - current;

const fmtDate = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
const rangeText = (a, b) => (a === b ? fmtDate(days[a].date) : `${fmtDate(days[a].date)} – ${fmtDate(days[b].date)}`);
const spanText = `${fmtDate(days[0].date)}, ${days[0].date.slice(0, 4)} – ${fmtDate(days[days.length - 1].date)}, ${days[days.length - 1].date.slice(0, 4)}`;

// repos: stars
const repos = await api(`https://api.github.com/users/${USER}/repos?per_page=100&type=owner`);
let stars = 0;
for (const r of repos) stars += r.stargazers_count || 0;

// commits: total + distinct repos contributed to (paginate search)
let commits = 0, commitRepos = new Set();
{
  const first = await api(`https://api.github.com/search/commits?q=author:${USER}&per_page=100&page=1`);
  commits = first.total_count || 0;
  const addItems = (items) => { for (const it of items || []) if (it.repository && it.repository.full_name) commitRepos.add(it.repository.full_name); };
  addItems(first.items);
  let page = 2;
  while ((first.items || []).length === 100 && page <= 5) {
    const p = await api(`https://api.github.com/search/commits?q=author:${USER}&per_page=100&page=${page}`);
    addItems(p.items);
    if ((p.items || []).length < 100) break;
    page++;
  }
}
const contributedTo = commitRepos.size;

// PRs / issues authored (search)
const prs = (await api(`https://api.github.com/search/issues?q=author:${USER}+type:pr&per_page=1`)).total_count || 0;
const issues = (await api(`https://api.github.com/search/issues?q=author:${USER}+type:issue&per_page=1`)).total_count || 0;

// ---------- svg ----------
const W = 1200, H = 332;
const cx = W / 2;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const n = (v) => Number(v).toLocaleString("en-US");

// header: tracked "STATISTICS" + flanking rules (same recipe as the TECH STACK card)
const HEAD_FS = 20, HEAD_LS = 6, HEAD_BASE = 58;
const headHalf = Math.round(("STATISTICS".length * (HEAD_FS * 0.62 + HEAD_LS)) / 2);
const ruleY = HEAD_BASE - 7;
const headerSvg =
  `<line class="hrule" style="transform-origin:${cx - headHalf - 22}px ${ruleY}px" x1="${cx - headHalf - 96}" y1="${ruleY}" x2="${cx - headHalf - 22}" y2="${ruleY}" stroke="${C_PANEL}" stroke-width="1.5"/>` +
  `<line class="hrule" style="transform-origin:${cx + headHalf + 22}px ${ruleY}px" x1="${cx + headHalf + 22}" y1="${ruleY}" x2="${cx + headHalf + 96}" y2="${ruleY}" stroke="${C_PANEL}" stroke-width="1.5"/>` +
  `<text class="htitle" x="${cx}" y="${HEAD_BASE}" text-anchor="middle" font-family="${MONO}" font-size="${HEAD_FS}" font-weight="700" letter-spacing="${HEAD_LS}" fill="${C_WHITE}">STATISTICS</text>`;

// left panel: list of stats + ring gauge of active days
const PA = { x: 28, y: 84, w: 608, h: 216 };
const iconBox = (x, y, inner, stroke = C_RED) =>
  `<g transform="translate(${x} ${y})" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;

function starPoints(R, r) {
  const pts = [];
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (Math.PI / 5) * k;
    const rad = k % 2 === 0 ? R : r;
    pts.push(`${(rad * Math.cos(a)).toFixed(1)},${(rad * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
}

const rows = [
  { icon: `<polygon points="${starPoints(8, 3.5)}" fill="${C_RED}" stroke="none"/>`, label: "Total Stars Earned", value: stars },
  { icon: `<circle r="4.2"/><line x1="-10" y1="0" x2="-4.4" y2="0"/><line x1="4.4" y1="0" x2="10" y2="0"/>`, label: "Total Commits", value: commits },
  { icon: `<circle cx="-5" cy="-5.5" r="2.4"/><circle cx="-5" cy="5.5" r="2.4"/><circle cx="5" cy="5.5" r="2.4"/><path d="M -5 -3.1 V 3.1"/><path d="M 5 3.1 V -1.5 C 5 -4 3 -5.5 1 -5.5 H 0"/><path d="M -1.6 -7.6 L 0.6 -5.5 L -1.6 -3.4"/>`, label: "Total Pull Requests", value: prs },
  { icon: `<circle r="8"/><circle r="1.7" fill="${C_RED}" stroke="none"/>`, label: "Total Issues", value: issues },
  { icon: `<path d="M -6 -8 H 5.5 A 1.8 1.8 0 0 1 7.3 -6.2 V 8 H -5.5 A 1.8 1.8 0 0 1 -7.3 6.2 V -6.5 A 1.5 1.5 0 0 1 -5.8 -8"/><line x1="-4" y1="3.2" x2="3.4" y2="3.2"/>`, label: "Contributed To", value: contributedTo, unit: "repos" },
];

const rowTop = 152, rowStep = 30;
let rowsSvg = "";
rows.forEach((r, i) => {
  const base = rowTop + i * rowStep;
  const zero = r.value === 0;
  const delay = (0.25 + i * 0.07).toFixed(2);
  rowsSvg += `<g class="row" style="--d:${delay}s">` +
    `<g class="ico">${iconBox(66, base - 5, r.icon)}</g>` +
    `<text x="92" y="${base}" font-family="${MONO}" font-size="16.5" fill="${C_TEXT}">${esc(r.label)}</text>` +
    `<text x="430" y="${base}" text-anchor="end" font-family="${MONO}" font-size="18" font-weight="${zero ? 600 : 700}" fill="${zero ? C_MUTED : C_WHITE}">${n(r.value)}${r.unit ? `<tspan font-size="12.5" font-weight="400" fill="${C_MUTED}"> ${r.unit}</tspan>` : ""}</text>` +
  `</g>`;
});

// ring gauge: share of the year with at least one contribution
const rc = { x: 534, y: 188, r: 46 };
const pct = Math.min(1, activeDays / days.length);
const pctLabel = `${(pct * 100).toFixed(1)}%`;
const circ = 2 * Math.PI * rc.r;
const off = circ * (1 - pct);
const tipAngle = pct * 2 * Math.PI;
const tipX = rc.x + rc.r * Math.sin(tipAngle);
const tipY = rc.y - rc.r * Math.cos(tipAngle);
const ringSvg =
  `<circle cx="${rc.x}" cy="${rc.y}" r="${rc.r}" fill="none" stroke="${C_TRACK}" stroke-width="8"/>` +
  (pct > 0.002
    ? `<circle class="gauge" cx="${rc.x}" cy="${rc.y}" r="${rc.r}" fill="none" stroke="${C_RED}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 ${rc.x} ${rc.y})"/>` +
      `<g class="tipdot"><circle class="tipglow" cx="${tipX.toFixed(1)}" cy="${tipY.toFixed(1)}" r="10" fill="${C_RED}" fill-opacity="0.18"/><circle cx="${tipX.toFixed(1)}" cy="${tipY.toFixed(1)}" r="5.2" fill="${C_RED}" stroke="${C_BG}" stroke-width="2"/></g>`
    : "") +
  `<text class="ringnum" x="${rc.x}" y="${rc.y + 3}" text-anchor="middle" font-family="${MONO}" font-size="30" font-weight="700" fill="${C_WHITE}">${activeDays}</text>` +
  `<g class="ringcap">` +
    `<text x="${rc.x}" y="${rc.y + 68}" text-anchor="middle" font-family="${MONO}" font-size="13.5" letter-spacing="1.2" fill="${C_MUTED}">ACTIVE DAYS / ${days.length}</text>` +
    `<text x="${rc.x}" y="${rc.y + 87}" text-anchor="middle" font-family="${MONO}" font-size="12.5" letter-spacing="1.1" fill="${C_MUTED}">${pctLabel} OF THE YEAR</text>` +
  `</g>`;

const panelA =
  `<rect x="${PA.x}" y="${PA.y}" width="${PA.w}" height="${PA.h}" rx="16" fill="none" stroke="${C_PANEL}" stroke-width="1.5"/>` +
  `<text class="subhead" x="${PA.x + 28}" y="${PA.y + 32}" font-family="${MONO}" font-size="14" letter-spacing="1.8" fill="${C_MUTED}">${esc(NAME)}'S GITHUB STATS</text>` +
  rowsSvg + ringSvg;

// right panel: three highlight columns with dividers
const PB = { x: 652, y: 84, w: 520, h: 216 };
const colW = PB.w / 3;
const streakNum = (v, unit) => `<tspan font-size="42" font-weight="700" fill="${C_WHITE}">${v}</tspan><tspan font-size="15" font-weight="400" fill="${C_MUTED}"> ${unit}</tspan>`;
const cols = [
  {
    icon: `<polyline points="-9,0 -3.6,0 -1.6,-5.6 1.6,5.6 3.6,0 9,0"/>`,
    num: `<tspan font-size="42" font-weight="700" fill="${C_WHITE}">${n(totalContrib)}</tspan>`,
    label: "TOTAL CONTRIBUTIONS", sub: "LAST 12 MONTHS",
  },
  {
    icon: `<path d="M 1.4 -8.6 L -4.2 -0.8 L -0.2 -0.8 L -1.4 8.6 L 4.2 0 L 0.2 0 Z" fill="${C_RED}" stroke="none"/>`,
    num: streakNum(n(current), current === 1 ? "day" : "days"),
    label: "CURRENT STREAK", sub: current > 0 ? rangeText(currentStart, days.length - 1) : "—",
  },
  {
    icon: `<path d="M -5.2 -7.5 H 5.2 V -3 A 5.2 5.2 0 0 1 -5.2 -2.6 Z"/><path d="M -5.2 -6.4 H -8 V -4.2 A 2.6 2.6 0 0 0 -5.2 -1.9"/><path d="M 5.2 -6.4 H 8 V -4.2 A 2.6 2.6 0 0 1 5.2 -1.9"/><line x1="0" y1="2.6" x2="0" y2="5.8"/><line x1="-4" y1="7.8" x2="4" y2="7.8"/>`,
    num: streakNum(n(longest), longest === 1 ? "day" : "days"),
    label: "LONGEST STREAK", sub: longest > 0 ? rangeText(longestStart, longestEnd) : "—",
  },
];

let panelBSvg = `<rect x="${PB.x}" y="${PB.y}" width="${PB.w}" height="${PB.h}" rx="16" fill="none" stroke="${C_PANEL}" stroke-width="1.5"/>`;
cols.forEach((c, i) => {
  const mid = PB.x + colW * (i + 0.5);
  if (i > 0) {
    const dx = PB.x + colW * i;
    panelBSvg += `<line class="divider" style="transform-origin:${dx}px ${PB.y + 26}px" x1="${dx}" y1="${PB.y + 26}" x2="${dx}" y2="${PB.y + PB.h - 26}" stroke="${C_PANEL}" stroke-width="1.2"/>`;
  }
  const delay = (0.45 + i * 0.12).toFixed(2);
  panelBSvg +=
    `<g class="col" style="--d:${delay}s">` +
      `<circle cx="${mid}" cy="${PB.y + 52}" r="18" fill="none" stroke="${C_RED}" stroke-width="1.8" stroke-opacity="0.55"/>` +
      iconBox(mid, PB.y + 52, c.icon) +
      `<text class="bignum" x="${mid}" y="${PB.y + 122}" text-anchor="middle" font-family="${MONO}">${c.num}</text>` +
      `<text x="${mid}" y="${PB.y + 150}" text-anchor="middle" font-family="${MONO}" font-size="12.8" letter-spacing="1.1" fill="${C_MUTED}">${c.label}</text>` +
      `<text x="${mid}" y="${PB.y + 174}" text-anchor="middle" font-family="${MONO}" font-size="13.5" fill="${C_MUTED}">${esc(c.sub)}</text>` +
    `</g>`;
});

// Entrance choreography (CSS only - README embeds the card as an <img>, so it starts on page load,
// not on scroll). Each element tweens in over its own window, holds its final state, then the whole
// entrance replays every CYCLE seconds - short enough that scrolling down to the card catches a replay,
// matching the contribution chart's tour cadence. The ring tip halo also breathes continuously.
// Everything is static and fully visible under prefers-reduced-motion.
const CYCLE = 15; // seconds per replay
const pc = (sec) => `${((sec / CYCLE) * 100).toFixed(3)}%`; // tween time -> % of the cycle
const styleSvg = `<style>
    @media (prefers-reduced-motion: no-preference) {
      .htitle { animation: fadein ${CYCLE}s ease-out 0.05s infinite both; }
      .hrule { transform-box: view-box; animation: growx ${CYCLE}s cubic-bezier(.2,.7,.2,1) 0.12s infinite both; }
      .subhead { animation: fadein ${CYCLE}s ease-out 0.2s infinite both; }
      .row { animation: rowin ${CYCLE}s cubic-bezier(.2,.7,.2,1) infinite both; animation-delay: var(--d); }
      .ico { transform-box: fill-box; transform-origin: center; animation: icoin ${CYCLE}s cubic-bezier(.2,.8,.2,1) infinite both; animation-delay: calc(var(--d) + 0.06s); }
      .col { animation: colin ${CYCLE}s cubic-bezier(.2,.7,.2,1) infinite both; animation-delay: var(--d); }
      .bignum { transform-box: fill-box; transform-origin: center; animation: numin ${CYCLE}s cubic-bezier(.2,.8,.2,1) infinite both; animation-delay: calc(var(--d) + 0.14s); }
      .divider { transform-box: view-box; animation: growy ${CYCLE}s cubic-bezier(.2,.7,.2,1) 0.55s infinite both; }
      .gauge { animation: sweep ${CYCLE}s cubic-bezier(.3,.7,.2,1) 0.35s infinite both; }
      .ringnum { transform-box: fill-box; transform-origin: center; animation: ringpop ${CYCLE}s cubic-bezier(.2,.8,.2,1) 0.35s infinite both; }
      .tipdot { transform-box: fill-box; transform-origin: center; animation: tippop ${CYCLE}s cubic-bezier(.2,.8,.2,1) 0.35s infinite both; }
      .ringcap { animation: ringcapin ${CYCLE}s ease-out 0.35s infinite both; }
      .tipglow { transform-box: fill-box; transform-origin: center; animation: halopulse 2.6s ease-in-out infinite; }
    }
    @keyframes fadein { 0% { opacity: 0; } ${pc(0.45)} { opacity: 1; } 100% { opacity: 1; } }
    @keyframes growx { 0% { transform: scaleX(0); } ${pc(0.55)} { transform: scaleX(1); } 100% { transform: scaleX(1); } }
    @keyframes growy { 0% { transform: scaleY(0); } ${pc(0.55)} { transform: scaleY(1); } 100% { transform: scaleY(1); } }
    @keyframes rowin { 0% { opacity: 0; transform: translateX(-8px); } ${pc(0.45)} { opacity: 1; transform: none; } 100% { opacity: 1; transform: none; } }
    @keyframes icoin { 0% { opacity: 0; transform: scale(0.6); } ${pc(0.4)} { opacity: 1; transform: scale(1); } 100% { opacity: 1; transform: scale(1); } }
    @keyframes colin { 0% { opacity: 0; transform: translateY(8px); } ${pc(0.5)} { opacity: 1; transform: none; } 100% { opacity: 1; transform: none; } }
    @keyframes numin { 0% { opacity: 0; transform: scale(0.82); } ${pc(0.5)} { opacity: 1; transform: scale(1); } 100% { opacity: 1; transform: scale(1); } }
    @keyframes sweep { 0% { stroke-dashoffset: ${circ.toFixed(1)}; } ${pc(1.05)} { stroke-dashoffset: ${off.toFixed(1)}; } 100% { stroke-dashoffset: ${off.toFixed(1)}; } }
    @keyframes ringpop { 0%, ${pc(0.7)} { opacity: 0; transform: scale(0.7); } ${pc(1.2)} { opacity: 1; transform: scale(1); } 100% { opacity: 1; transform: scale(1); } }
    @keyframes tippop { 0%, ${pc(0.95)} { opacity: 0; transform: scale(0.2); } ${pc(1.23)} { opacity: 1; transform: scale(1.3); } ${pc(1.35)} { opacity: 1; transform: scale(1); } 100% { opacity: 1; transform: scale(1); } }
    @keyframes ringcapin { 0%, ${pc(0.9)} { opacity: 0; } ${pc(1.35)} { opacity: 1; } 100% { opacity: 1; } }
    @keyframes halopulse { 0%, 100% { opacity: 0.45; transform: scale(0.85); } 50% { opacity: 1; transform: scale(1.45); } }
  </style>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Statistics: ${stars} stars, ${commits} commits, ${prs} pull requests, ${issues} issues, ${contributedTo} repos contributed to; ${totalContrib} contributions in the last year, current streak ${current} days, longest streak ${longest} days, active ${activeDays} of ${days.length} days (${pctLabel})">
  ${styleSvg}
  <rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="${C_BG}"/>
  ${headerSvg}
  ${panelA}
  ${panelBSvg}
</svg>
`;

writeFileSync(outFile, svg, "utf8");
console.log(`wrote ${outFile} (${svg.length} bytes) — stats: stars ${stars}, commits ${commits}, prs ${prs}, issues ${issues}, contributedTo ${contributedTo}; contributions ${totalContrib}, activeDays ${activeDays}/${days.length}, current streak ${current}, longest streak ${longest}; span ${spanText}`);
