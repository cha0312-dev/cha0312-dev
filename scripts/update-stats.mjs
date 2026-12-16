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
const f = (v) => Number(v.toFixed(2));
const C_WARM = "#f3a89c";
const C_TILE_STROKE = "#252c36";

// header: tracked "STATISTICS" + flanking rules (same recipe as the TECH STACK card)
const HEAD_FS = 20, HEAD_LS = 6, HEAD_BASE = 58;
const headHalf = Math.round(("STATISTICS".length * (HEAD_FS * 0.62 + HEAD_LS)) / 2);
const ruleY = HEAD_BASE - 7;
const headerSvg =
  `<line class="hrule" style="transform-origin:${cx - headHalf - 22}px ${ruleY}px" x1="${cx - headHalf - 96}" y1="${ruleY}" x2="${cx - headHalf - 22}" y2="${ruleY}" stroke="${C_PANEL}" stroke-width="1.5"/>` +
  `<line class="hrule" style="transform-origin:${cx + headHalf + 22}px ${ruleY}px" x1="${cx + headHalf + 22}" y1="${ruleY}" x2="${cx + headHalf + 96}" y2="${ruleY}" stroke="${C_PANEL}" stroke-width="1.5"/>` +
  `<text class="htitle" x="${cx}" y="${HEAD_BASE}" text-anchor="middle" font-family="${MONO}" font-size="${HEAD_FS}" font-weight="700" letter-spacing="${HEAD_LS}" fill="${C_WHITE}">STATISTICS</text>`;

// ---------- left hero tile: contributions total + active-days pill + 365-day heatmap ----------
const L = { x: 28, y: 84, w: 484, h: 216 };
const pct = Math.min(1, activeDays / days.length);
const pctLabel = `${(pct * 100).toFixed(1)}%`;

// heatmap aligned to Sunday-start weeks (GitHub style), 7 rows x ~53 columns
const dayMs = 86400000;
const firstDay = new Date(days[0].date + "T00:00:00Z");
const lastDay = new Date(days[days.length - 1].date + "T00:00:00Z");
const firstSunday = firstDay.getTime() - firstDay.getUTCDay() * dayMs;
const lastSaturday = lastDay.getTime() + (6 - lastDay.getUTCDay()) * dayMs;
const nWeeks = Math.round((lastSaturday - firstSunday) / (7 * dayMs)) + 1;
const weeks = Array.from({ length: nWeeks }, () => []);
for (const d of days) {
  const dt = new Date(d.date + "T00:00:00Z").getTime();
  weeks[Math.floor((dt - firstSunday) / (7 * dayMs))][new Date(dt).getUTCDay()] = d;
}
const hx0 = L.x + 24, hx1 = L.x + L.w - 24;
const hy0 = L.y + 135; // 219
const pitch = nWeeks > 54 ? (hx1 - hx0 + 2) / nWeeks : 8;
const cell = Math.max(4, Math.min(6, pitch - 2));
const heatColors = ["#1b222c", "#4a1d1b", "#8c2a23", "#d63a30", "#ff6b5e"];
const levelOf = (c) => (c <= 0 ? 0 : c <= 2 ? 1 : c <= 5 ? 2 : c <= 9 ? 3 : 4);
let heatSvg = "";
weeks.forEach((week, wi) => {
  const delay = (0.5 + wi * 0.012).toFixed(3);
  heatSvg += `<g class="hcol" style="--d:${delay}s">`;
  for (let wd = 0; wd < 7; wd++) {
    const d = week[wd];
    if (!d) continue;
    const lv = levelOf(d.n);
    heatSvg += `<rect x="${f(hx0 + wi * pitch)}" y="${f(hy0 + wd * pitch)}" width="${f(cell)}" height="${f(cell)}" rx="1.5" fill="${heatColors[lv]}"${lv >= 3 ? ` stroke="#ff8b7f" stroke-opacity="0.35" stroke-width="0.6"` : ""}/>`;
  }
  heatSvg += `</g>`;
});

// heatmap caption + intensity legend (LESS ▢▢▢▢▢ MORE), right-aligned
let legendSvg = "";
{
  const capBase = L.y + 207, capFs = 9.5, capLs = 1.2;
  const moreW = 4 * (capFs * 0.6 + capLs);
  let lx = L.x + L.w - 25 - moreW;
  legendSvg += `<text x="${f(lx)}" y="${capBase}" font-family="${MONO}" font-size="${capFs}" font-weight="700" letter-spacing="${capLs}" fill="${C_MUTED}">MORE</text>`;
  lx -= 8;
  const sq = 5.2, sqGap = 2.2;
  lx -= 5 * sq + 4 * sqGap;
  const sqStart = lx;
  for (let i = 0; i < 5; i++) legendSvg += `<rect x="${f(sqStart + i * (sq + sqGap))}" y="${L.y + 199.5}" width="${sq}" height="${sq}" rx="1.2" fill="${heatColors[i]}"/>`;
  lx -= 8;
  legendSvg += `<text x="${f(lx)}" y="${capBase}" text-anchor="end" font-family="${MONO}" font-size="${capFs}" font-weight="700" letter-spacing="${capLs}" fill="${C_MUTED}">LESS</text>`;
}

const apillW = 194, apillX = L.x + L.w - 24 - apillW, apillY = L.y + 16;
const leftSvg =
  `<rect x="${L.x}" y="${L.y}" width="${L.w}" height="${L.h}" rx="16" fill="url(#tileBg)" stroke="${C_TILE_STROKE}" stroke-width="1"/>` +
  `<rect x="${L.x}" y="${L.y}" width="${L.w}" height="${L.h}" rx="16" fill="url(#heroTint)"/>` +
  `<g class="chipg">` +
    `<rect x="${L.x + 24}" y="${L.y + 16}" width="30" height="30" rx="9" fill="#ff3b30" fill-opacity="0.10" stroke="#ff3b30" stroke-opacity="0.35" stroke-width="1"/>` +
    `<g transform="translate(${L.x + 39} ${L.y + 31})" fill="none" stroke="${C_WARM}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">` +
      `<polyline points="-9,0 -4.4,0 -2.4,-5.2 1.4,5.6 3.4,0 9,0"/>` +
    `</g>` +
  `</g>` +
  `<text class="lbl" x="${L.x + 64}" y="${L.y + 37}" font-family="${MONO}" font-size="12.5" font-weight="700" letter-spacing="2" fill="${C_MUTED}">CONTRIBUTIONS</text>` +
  `<g class="apill">` +
    `<rect x="${apillX}" y="${apillY}" width="${apillW}" height="24" rx="12" fill="#ff3b30" fill-opacity="0.08" stroke="#ff3b30" stroke-opacity="0.32" stroke-width="1"/>` +
    `<circle cx="${apillX + 14}" cy="${apillY + 12}" r="3" fill="${C_RED}"/>` +
    `<text x="${apillX + 23}" y="${apillY + 15.8}" font-family="${MONO}" font-size="10.5" font-weight="700" letter-spacing="1" fill="${C_WARM}">${activeDays} ACTIVE DAYS · ${pctLabel}</text>` +
  `</g>` +
  `<text class="total" x="${L.x + 23}" y="${L.y + 100}" font-family="${MONO}" font-size="60" font-weight="700" fill="url(#heroNum)">${n(totalContrib)}</text>` +
  `<text class="lbl2" x="${L.x + 25}" y="${L.y + 122}" font-family="${MONO}" font-size="12.5" letter-spacing="0.7" fill="${C_MUTED}">${esc(spanText)}</text>` +
  heatSvg +
  `<g class="caption">` +
    `<text x="${L.x + 25}" y="${L.y + 207}" font-family="${MONO}" font-size="9.5" font-weight="700" letter-spacing="1.2" fill="${C_MUTED}">LAST 12 MONTHS</text>` +
    legendSvg +
  `</g>`;

// ---------- right bento grid: 3 x 2 elevated stat tiles ----------
const R = { x: 532, y: 84, w: 640, h: 216 }, GAP = 12;
const TW = (R.w - GAP * 2) / 3, TH = (R.h - GAP) / 2;
const starPoints = (R1, r1) => {
  const pts = [];
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (Math.PI / 5) * k;
    const rad = k % 2 === 0 ? R1 : r1;
    pts.push(`${(rad * Math.cos(a)).toFixed(1)},${(rad * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
};
const icons = {
  streak: `<path d="M 1.2 -7.6 L -3.8 -0.8 L -0.2 -0.8 L -1.2 7.6 L 3.8 0 L 0.2 0 Z" fill="${C_WARM}" stroke="none"/>`,
  longest: `<path d="M -5.2 -7.5 H 5.2 V -3 A 5.2 5.2 0 0 1 -5.2 -2.6 Z"/><path d="M -5.2 -6.4 H -8 V -4.2 A 2.6 2.6 0 0 0 -5.2 -1.9"/><path d="M 5.2 -6.4 H 8 V -4.2 A 2.6 2.6 0 0 1 5.2 -1.9"/><line x1="0" y1="2.6" x2="0" y2="5.8"/><line x1="-4" y1="7.8" x2="4" y2="7.8"/>`,
  commits: `<circle r="4.6"/><line x1="-8.2" y1="0" x2="-4.6" y2="0"/><line x1="4.6" y1="0" x2="8.2" y2="0"/>`,
  contributed: `<path d="M -6 -8 H 5.5 A 1.8 1.8 0 0 1 7.3 -6.2 V 8 H -5.5 A 1.8 1.8 0 0 1 -7.3 6.2 V -6.5 A 1.5 1.5 0 0 1 -5.8 -8"/><line x1="-4" y1="3.2" x2="3.4" y2="3.2"/>`,
  stars: `<polygon points="${starPoints(6.4, 2.8)}" fill="${C_WARM}" stroke="none"/>`,
  issues: `<circle r="6"/><circle r="1.6" fill="${C_WARM}" stroke="none"/>`,
};
const toneFill = { warm: C_WARM, white: C_WHITE, zero: C_MUTED };
const cells = [
  { icon: "streak", label: "CURRENT STREAK", value: n(current), unit: current === 1 ? "day" : "days", sub: current > 0 ? rangeText(currentStart, days.length - 1) : "—", tone: current > 0 ? "warm" : "zero" },
  { icon: "longest", label: "LONGEST STREAK", value: n(longest), unit: longest === 1 ? "day" : "days", sub: longest > 0 ? rangeText(longestStart, longestEnd) : "—", tone: longest > 0 ? "warm" : "zero" },
  { icon: "commits", label: "TOTAL COMMITS", value: n(commits), sub: "ALL TIME", tone: commits > 0 ? "white" : "zero" },
  { icon: "contributed", label: "CONTRIBUTED TO", value: n(contributedTo), unit: "repos", sub: "REPOSITORIES", tone: contributedTo > 0 ? "white" : "zero" },
  { icon: "stars", label: "TOTAL STARS", value: n(stars), sub: stars > 0 ? "EARNED ACROSS REPOS" : "NONE YET", tone: stars > 0 ? "white" : "zero" },
  { icon: "issues", label: "PULLS · ISSUES", value: `${n(prs)} · ${n(issues)}`, sub: "AUTHORED ALL TIME", tone: prs + issues > 0 ? "white" : "zero" },
];
let rightSvg = "";
cells.forEach((c, idx) => {
  const col = idx % 3, row = Math.floor(idx / 3);
  const tx = R.x + col * (TW + GAP), ty = R.y + row * (TH + GAP);
  const delay = (0.45 + idx * 0.06).toFixed(2);
  rightSvg +=
    `<g class="cell" style="--d:${delay}s">` +
      `<rect x="${tx.toFixed(1)}" y="${ty}" width="${TW.toFixed(1)}" height="${TH}" rx="14" fill="url(#tileBg)" stroke="${C_TILE_STROKE}" stroke-width="1"/>` +
      `<text x="${(tx + 16).toFixed(1)}" y="${ty + 27}" font-family="${MONO}" font-size="11" font-weight="700" letter-spacing="1.5" fill="${C_MUTED}">${c.label}</text>` +
      `<g transform="translate(${(tx + TW - 21).toFixed(1)} ${ty + 23})" fill="none" stroke="${C_WARM}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.9">${icons[c.icon]}</g>` +
      `<text class="num" x="${(tx + 16).toFixed(1)}" y="${ty + 65}" font-family="${MONO}" font-size="30" font-weight="700" fill="${toneFill[c.tone]}">${c.value}${c.unit ? `<tspan font-size="14" font-weight="400" fill="${C_MUTED}"> ${c.unit}</tspan>` : ""}</text>` +
      `<text x="${(tx + 16).toFixed(1)}" y="${ty + 87}" font-family="${MONO}" font-size="12.5" letter-spacing="0.4" fill="${C_MUTED}">${esc(c.sub)}</text>` +
    `</g>`;
});

// ---------- defs + CSS choreography ----------
const defsSvg = `<defs>
    <linearGradient id="tileBg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#161c24"/>
      <stop offset="1" stop-color="#10151c"/>
    </linearGradient>
    <radialGradient id="heroTint" cx="0.08" cy="0.04" r="0.95">
      <stop offset="0" stop-color="#ff3b30" stop-opacity="0.16"/>
      <stop offset="0.55" stop-color="#ff3b30" stop-opacity="0.04"/>
      <stop offset="1" stop-color="#ff3b30" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="heroNum" x1="0" y1="0" x2="0.85" y2="1">
      <stop offset="0" stop-color="#f8fbff"/>
      <stop offset="0.55" stop-color="#f0f6fc"/>
      <stop offset="1" stop-color="#ffb9ad"/>
    </linearGradient>
  </defs>`;

// Entrance choreography (CSS only - README embeds the card as an <img>, so it starts on page load,
// not on scroll). Each element tweens in over its own window, holds its final state, then the whole
// entrance replays every 15s - enough that scrolling down to the card catches a replay.
// Everything is static and fully visible under prefers-reduced-motion.
const CYCLE = 15; // seconds per replay
const pc = (sec) => `${((sec / CYCLE) * 100).toFixed(3)}%`; // tween time -> % of the cycle
const styleSvg = `<style>
    @media (prefers-reduced-motion: no-preference) {
      .htitle { animation: fadein ${CYCLE}s ease-out 0.05s infinite both; }
      .hrule { transform-box: view-box; animation: growx ${CYCLE}s cubic-bezier(.2,.7,.2,1) 0.12s infinite both; }
      .chipg { transform-box: fill-box; transform-origin: center; animation: ringpop ${CYCLE}s cubic-bezier(.2,.8,.2,1) 0.18s infinite both; }
      .lbl { animation: fadein ${CYCLE}s ease-out 0.28s infinite both; }
      .apill { animation: fadein ${CYCLE}s ease-out 0.24s infinite both; }
      .total { transform-box: fill-box; transform-origin: center; animation: totalpop ${CYCLE}s cubic-bezier(.2,.8,.2,1) 0.3s infinite both; }
      .lbl2 { animation: fadein ${CYCLE}s ease-out 0.46s infinite both; }
      .hcol { animation: heatin ${CYCLE}s ease-out infinite both; animation-delay: var(--d); }
      .caption { animation: fadein ${CYCLE}s ease-out 0.95s infinite both; }
      .cell { animation: tilein ${CYCLE}s cubic-bezier(.2,.7,.2,1) infinite both; animation-delay: var(--d); }
      .num { transform-box: fill-box; transform-origin: center; animation: numpop ${CYCLE}s cubic-bezier(.2,.8,.2,1) infinite both; animation-delay: calc(var(--d) + 0.14s); }
    }
    @keyframes fadein { 0% { opacity: 0; } ${pc(0.45)} { opacity: 1; } 100% { opacity: 1; } }
    @keyframes growx { 0% { transform: scaleX(0); } ${pc(0.55)} { transform: scaleX(1); } 100% { transform: scaleX(1); } }
    @keyframes ringpop { 0% { opacity: 0; transform: scale(0.7); } ${pc(0.4)} { opacity: 1; transform: scale(1); } 100% { opacity: 1; transform: scale(1); } }
    @keyframes totalpop { 0% { opacity: 0; transform: scale(0.86); } ${pc(0.45)} { opacity: 1; transform: scale(1); } 100% { opacity: 1; transform: scale(1); } }
    @keyframes heatin { 0% { opacity: 0; transform: translateY(3px); } ${pc(0.35)} { opacity: 1; transform: none; } 100% { opacity: 1; transform: none; } }
    @keyframes tilein { 0% { opacity: 0; transform: translateY(8px); } ${pc(0.45)} { opacity: 1; transform: none; } 100% { opacity: 1; transform: none; } }
    @keyframes numpop { 0% { opacity: 0; transform: scale(0.82); } ${pc(0.45)} { opacity: 1; transform: scale(1); } 100% { opacity: 1; transform: scale(1); } }
  </style>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Statistics: ${stars} stars, ${commits} commits, ${prs} pull requests, ${issues} issues, ${contributedTo} repos contributed to; ${totalContrib} contributions in the last year, current streak ${current} days, longest streak ${longest} days, active ${activeDays} of ${days.length} days (${pctLabel})">
  ${styleSvg}
  ${defsSvg}
  <rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="${C_BG}"/>
  ${headerSvg}
  ${leftSvg}
  ${rightSvg}
</svg>
`;

writeFileSync(outFile, svg, "utf8");
console.log(`wrote ${outFile} (${svg.length} bytes) — stats: stars ${stars}, commits ${commits}, prs ${prs}, issues ${issues}, contributedTo ${contributedTo}; contributions ${totalContrib}, activeDays ${activeDays}/${days.length} (${pctLabel}), current streak ${current}, longest streak ${longest}, heatmap weeks ${nWeeks}; span ${spanText}`);
