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
const days = [];
for (const tag of calHtml.match(/<td[^>]*ContributionCalendar-day[^>]*>/g) || []) {
  const id = (tag.match(/id="([^"]+)"/) || [])[1];
  const date = (tag.match(/data-date="([^"]+)"/) || [])[1];
  if (!date) continue;
  const t = tips[id] || "";
  days.push({ date, n: t.startsWith("No ") ? 0 : parseInt(t, 10) || 0 });
}
days.sort((a, b) => a.date.localeCompare(b.date));
if (!days.length) throw new Error("no contribution cells parsed");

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
  `<line x1="${cx - headHalf - 96}" y1="${ruleY}" x2="${cx - headHalf - 22}" y2="${ruleY}" stroke="${C_PANEL}" stroke-width="1.5"/>` +
  `<line x1="${cx + headHalf + 22}" y1="${ruleY}" x2="${cx + headHalf + 96}" y2="${ruleY}" stroke="${C_PANEL}" stroke-width="1.5"/>` +
  `<text x="${cx}" y="${HEAD_BASE}" text-anchor="middle" font-family="${MONO}" font-size="${HEAD_FS}" font-weight="700" letter-spacing="${HEAD_LS}" fill="${C_WHITE}">STATISTICS</text>`;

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
  rowsSvg += iconBox(66, base - 5, r.icon) +
    `<text x="92" y="${base}" font-family="${MONO}" font-size="15.5" fill="${C_TEXT}">${esc(r.label)}</text>` +
    `<text x="430" y="${base}" text-anchor="end" font-family="${MONO}" font-size="17" font-weight="700" fill="${C_WHITE}">${n(r.value)}${r.unit ? `<tspan font-size="12" font-weight="400" fill="${C_MUTED}"> ${r.unit}</tspan>` : ""}</text>`;
});

// ring gauge: share of the year with at least one contribution
const rc = { x: 542, y: 188, r: 46 };
const pct = Math.min(1, activeDays / days.length);
const ringSvg =
  `<circle cx="${rc.x}" cy="${rc.y}" r="${rc.r}" fill="none" stroke="${C_TRACK}" stroke-width="8"/>` +
  (pct > 0.002 ? `<path d="M ${rc.x} ${rc.y - rc.r} A ${rc.r} ${rc.r} 0 ${pct > 0.5 ? 1 : 0} 1 ${(rc.x + rc.r * Math.sin(pct * 2 * Math.PI)).toFixed(1)} ${(rc.y - rc.r * Math.cos(pct * 2 * Math.PI)).toFixed(1)}" fill="none" stroke="${C_RED}" stroke-width="8" stroke-linecap="round"/>` : "") +
  `<text x="${rc.x}" y="${rc.y + 3}" text-anchor="middle" font-family="${MONO}" font-size="30" font-weight="700" fill="${C_WHITE}">${activeDays}</text>` +
  `<text x="${rc.x}" y="${rc.y + 70}" text-anchor="middle" font-family="${MONO}" font-size="12" letter-spacing="1.6" fill="${C_MUTED}">ACTIVE DAYS / ${days.length}</text>`;

const panelA =
  `<rect x="${PA.x}" y="${PA.y}" width="${PA.w}" height="${PA.h}" rx="16" fill="none" stroke="${C_PANEL}" stroke-width="1.5"/>` +
  `<text x="${PA.x + 28}" y="${PA.y + 32}" font-family="${MONO}" font-size="13.5" letter-spacing="2" fill="${C_MUTED}">${esc(NAME)}'S GITHUB STATS</text>` +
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
    panelBSvg += `<line x1="${dx}" y1="${PB.y + 26}" x2="${dx}" y2="${PB.y + PB.h - 26}" stroke="${C_PANEL}" stroke-width="1.2"/>`;
  }
  panelBSvg +=
    `<circle cx="${mid}" cy="${PB.y + 52}" r="18" fill="none" stroke="${C_RED}" stroke-width="1.8" stroke-opacity="0.55"/>` +
    iconBox(mid, PB.y + 52, c.icon) +
    `<text x="${mid}" y="${PB.y + 122}" text-anchor="middle" font-family="${MONO}">${c.num}</text>` +
    `<text x="${mid}" y="${PB.y + 150}" text-anchor="middle" font-family="${MONO}" font-size="12" letter-spacing="1.8" fill="${C_MUTED}">${c.label}</text>` +
    `<text x="${mid}" y="${PB.y + 174}" text-anchor="middle" font-family="${MONO}" font-size="12.5" fill="${C_MUTED}" fill-opacity="0.85">${esc(c.sub)}</text>`;
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Statistics: ${stars} stars, ${commits} commits, ${prs} pull requests, ${issues} issues, ${contributedTo} repos contributed to; ${totalContrib} contributions in the last year, current streak ${current} days, longest streak ${longest} days">
  <rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="${C_BG}"/>
  ${headerSvg}
  ${panelA}
  ${panelBSvg}
</svg>
`;

writeFileSync(outFile, svg, "utf8");
console.log(`wrote ${outFile} (${svg.length} bytes) — stats: stars ${stars}, commits ${commits}, prs ${prs}, issues ${issues}, contributedTo ${contributedTo}; contributions ${totalContrib}, activeDays ${activeDays}/${days.length}, current streak ${current}, longest streak ${longest}; span ${spanText}`);
