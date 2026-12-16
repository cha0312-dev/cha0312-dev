// Cloudflare Worker + D1 visitor counter for the cha0312-profile README.
//
// Routes:
//   GET  /card.svg           return the VISITORS card without recording a load (display image for the README)
//   GET  /hit.gif            record one README load and return a 1x1 transparent pixel (tracking image for the README)
//   GET  /views.svg          legacy: record one load and return the card
//   GET  /views.svg?nohit=1  return the card without recording a load (preview / debugging)
//   HEAD on any image route  headers only, no hit
//   GET  /stats              JSON breakdown, no hit
//
// The README embeds /card.svg (always rendered, never counted) plus an invisible /hit.gif (counted). You can
// block ONLY /hit.gif in your own browser (e.g. an ad-blocker user rule) and still see the live card yourself.
//
// The numbers are approximate README image loads fetched through GitHub's Camo proxy - not unique people.
// Day boundaries use TZ_OFFSET_HOURS from wrangler.toml (default 8 = UTC+8).

const C = {
  BG: "#0d1117", PANEL: "#30363d", MUTED: "#8b949e", TEXT: "#c9d1d9", WHITE: "#f0f6fc",
  RED: "#ff3b30", WARM: "#f3a89c", TRACK: "#21262d",
};
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const DAY_MS = 86400000;
const SCHEMA_SQL = "CREATE TABLE IF NOT EXISTS visits (day TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0)";
const INSERT_SQL = "INSERT INTO visits (day, count) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET count = count + 1";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const nfmt = (v) => Number(v || 0).toLocaleString("en-US");

export function offsetHours(env) {
  const h = Number(env && env.TZ_OFFSET_HOURS);
  return Number.isFinite(h) ? h : 8;
}

// Local calendar date + weekday for a moment in time, given an hour offset from UTC.
export function localParts(nowMs, tzHours) {
  const d = new Date(nowMs + tzHours * 3600000);
  return { date: d.toISOString().slice(0, 10), dow: d.getUTCDay() };
}

export function addDays(day, delta) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + delta * DAY_MS).toISOString().slice(0, 10);
}

// Monday of the calendar week containing `day`.
export function mondayOf(day) {
  const [y, m, d] = day.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const dow = new Date(ms).getUTCDay(); // 0 Sun .. 6 Sat
  return new Date(ms - ((dow + 6) % 7) * DAY_MS).toISOString().slice(0, 10);
}

export function fmtDay(day) {
  if (!day) return "—";
  return `${MONTHS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8, 10))}`;
}
export function fmtDayYear(day) {
  if (!day) return "—";
  return `${fmtDay(day)}, ${day.slice(0, 4)}`;
}
export function fmtMonth(monthKey) {
  if (!monthKey) return "—";
  return `${MONTHS[Number(monthKey.slice(5, 7)) - 1]} ${monthKey.slice(0, 4)}`;
}
export function fmtWeek(start) {
  if (!start) return "—";
  const end = addDays(start, 6);
  if (start.slice(0, 7) === end.slice(0, 7)) return `${MONTHS[Number(start.slice(5, 7)) - 1]} ${Number(start.slice(8, 10))} – ${Number(end.slice(8, 10))}`;
  if (start.slice(0, 4) === end.slice(0, 4)) return `${fmtDay(start)} – ${fmtDay(end)}`;
  return `${fmtDayYear(start)} – ${fmtDayYear(end)}`;
}

// rows: [{ day: "YYYY-MM-DD", count: n }] -> all-time total + today / calendar week (Mon-Sun) / calendar month
// + busiest day, week and month.
export function computeStats(rows, nowMs, tzHours) {
  const { date: today } = localParts(nowMs, tzHours);
  const weekStart = mondayOf(today);
  const weekEnd = addDays(weekStart, 6);
  const monthKey = today.slice(0, 7);
  let total = 0, todayCount = 0, weekCount = 0, monthCount = 0, since = null;
  let bestDay = { day: null, count: 0 };
  const weeks = new Map(), months = new Map(), dayCounts = new Map();
  for (const row of rows || []) {
    const day = String((row && row.day) || "");
    const count = Math.max(0, Number(row && row.count) || 0);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    total += count;
    if (!count) continue;
    if (!since || day < since) since = day;
    dayCounts.set(day, (dayCounts.get(day) || 0) + count);
    if (day === today) todayCount += count;
    if (day >= weekStart && day <= weekEnd) weekCount += count;
    if (day.slice(0, 7) === monthKey) monthCount += count;
    if (count > bestDay.count) bestDay = { day, count };
    const wk = mondayOf(day);
    weeks.set(wk, (weeks.get(wk) || 0) + count);
    const mo = day.slice(0, 7);
    months.set(mo, (months.get(mo) || 0) + count);
  }
  let bestWeek = { start: null, count: 0 };
  for (const [start, count] of weeks) if (count > bestWeek.count) bestWeek = { start, count };
  let bestMonth = { month: null, count: 0 };
  for (const [month, count] of months) if (count > bestMonth.count) bestMonth = { month, count };
  // daily counts for the last 14 days (ending today) -> sparkline on the card
  const recent = [];
  for (let k = 13; k >= 0; k--) {
    const d = addDays(today, -k);
    recent.push({ day: d, count: dayCounts.get(d) || 0 });
  }
  return { today, weekStart, weekEnd, monthKey, total, todayCount, weekCount, monthCount, since, bestDay, bestWeek, bestMonth, recent };
}

// ---------- SVG card ----------
export function renderCard(stats) {
  const W = 1200, H = 332, cx = W / 2;
  const HEAD_FS = 20, HEAD_LS = 6, HEAD_BASE = 58;
  const headHalf = Math.round(("VISITORS".length * (HEAD_FS * 0.62 + HEAD_LS)) / 2);
  const ruleY = HEAD_BASE - 7;

  const headerSvg =
    `<line class="hrule" style="transform-origin:${cx - headHalf - 22}px ${ruleY}px" x1="${cx - headHalf - 96}" y1="${ruleY}" x2="${cx - headHalf - 22}" y2="${ruleY}" stroke="${C.PANEL}" stroke-width="1.5"/>` +
    `<line class="hrule" style="transform-origin:${cx + headHalf + 22}px ${ruleY}px" x1="${cx + headHalf + 22}" y1="${ruleY}" x2="${cx + headHalf + 96}" y2="${ruleY}" stroke="${C.PANEL}" stroke-width="1.5"/>` +
    `<text class="htitle" x="${cx}" y="${HEAD_BASE}" text-anchor="middle" font-family="${MONO}" font-size="${HEAD_FS}" font-weight="700" letter-spacing="${HEAD_LS}" fill="${C.WHITE}">VISITORS</text>`;

  // ---------- left hero tile: icon chip + README VIEWS + LIVE pill + big total + 14-day sparkline ----------
  const L = { x: 28, y: 84, w: 484, h: 216 };
  const sinceLine = stats.since ? `ALL TIME · SINCE ${fmtDayYear(stats.since)}` : "ALL TIME";

  const recent = Array.isArray(stats.recent) ? stats.recent.slice(-14) : [];
  const sparkMax = Math.max(1, ...recent.map((p) => p.count));
  const sparkPeak = recent.reduce((m, p) => Math.max(m, p.count), 0);
  const sx0 = L.x + 25, sx1 = L.x + L.w - 25; // 53 .. 487
  const syTop = L.y + 145, syBase = L.y + 186; // 229 .. 270
  const nSeg = Math.max(1, recent.length - 1);
  const sparkPts = recent.map((p, i) => [
    sx0 + ((sx1 - sx0) * i) / nSeg,
    syBase - ((syBase - syTop) * p.count) / sparkMax,
  ]);
  const sparkLine = sparkPts.map(([x, y], i) => `${i ? "L" : "M"} ${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const sparkArea = sparkPts.length
    ? `${sparkLine} L ${sparkPts[sparkPts.length - 1][0].toFixed(1)} ${syBase} L ${sparkPts[0][0].toFixed(1)} ${syBase} Z`
    : "";
  let sparkLen = 0;
  for (let i = 1; i < sparkPts.length; i++) sparkLen += Math.hypot(sparkPts[i][0] - sparkPts[i - 1][0], sparkPts[i][1] - sparkPts[i - 1][1]);
  const lastPt = sparkPts[sparkPts.length - 1] || [sx1, syBase];

  const liveX = L.x + L.w - 24 - 62, liveY = L.y + 21;
  const leftSvg =
    `<rect x="${L.x}" y="${L.y}" width="${L.w}" height="${L.h}" rx="16" fill="url(#tileBg)" stroke="#252c36" stroke-width="1"/>` +
    `<rect x="${L.x}" y="${L.y}" width="${L.w}" height="${L.h}" rx="16" fill="url(#heroTint)"/>` +
    `<g class="chipg">` +
      `<rect x="${L.x + 24}" y="${L.y + 18}" width="30" height="30" rx="9" fill="#ff3b30" fill-opacity="0.10" stroke="#ff3b30" stroke-opacity="0.35" stroke-width="1"/>` +
      `<g transform="translate(${L.x + 39} ${L.y + 33})" fill="none" stroke="${C.WARM}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">` +
        `<path d="M -10.5 0 C -6.6 -6 6.6 -6 10.5 0 C 6.6 6 -6.6 6 -10.5 0 Z"/>` +
        `<circle r="3.3"/>` +
        `<circle r="1.2" fill="${C.WARM}" stroke="none"/>` +
      `</g>` +
    `</g>` +
    `<text class="lbl" x="${L.x + 64}" y="${L.y + 38}" font-family="${MONO}" font-size="12.5" font-weight="700" letter-spacing="2.1" fill="${C.MUTED}">README VIEWS</text>` +
    `<g class="livepill">` +
      `<rect x="${liveX}" y="${liveY}" width="62" height="24" rx="12" fill="#ff3b30" fill-opacity="0.08" stroke="#ff3b30" stroke-opacity="0.35" stroke-width="1"/>` +
      `<circle class="livehalo" cx="${liveX + 14}" cy="${liveY + 12}" r="3.2" fill="none" stroke="${C.RED}" stroke-width="1.2"/>` +
      `<circle class="livedot" cx="${liveX + 14}" cy="${liveY + 12}" r="3" fill="${C.RED}"/>` +
      `<text x="${liveX + 23}" y="${liveY + 15.8}" font-family="${MONO}" font-size="10.5" font-weight="700" letter-spacing="1.2" fill="${C.WARM}">LIVE</text>` +
    `</g>` +
    `<text class="total" x="${L.x + 23}" y="${L.y + 106}" font-family="${MONO}" font-size="64" font-weight="700" fill="url(#heroNum)">${nfmt(stats.total)}</text>` +
    `<text class="lbl2" x="${L.x + 25}" y="${L.y + 129}" font-family="${MONO}" font-size="12.5" letter-spacing="0.8" fill="${C.MUTED}">${esc(sinceLine)}</text>` +
    `<path class="sparkarea" d="${sparkArea}" fill="url(#sparkFill)"/>` +
    `<path class="sparkglow" d="${sparkLine}" fill="none" stroke="${C.RED}" stroke-opacity="0.55" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${sparkLen.toFixed(1)}" filter="url(#sparkGlow)"/>` +
    `<path class="sparkline" d="${sparkLine}" fill="none" stroke="url(#sparkStroke)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${sparkLen.toFixed(1)}"/>` +
    `<g class="enddot">` +
      `<circle cx="${lastPt[0].toFixed(1)}" cy="${lastPt[1].toFixed(1)}" r="8" fill="${C.RED}" fill-opacity="0.18"/>` +
      `<circle cx="${lastPt[0].toFixed(1)}" cy="${lastPt[1].toFixed(1)}" r="3.6" fill="${C.RED}" stroke="${C.BG}" stroke-width="1.8"/>` +
    `</g>` +
    `<text class="lbl3" x="${L.x + 25}" y="${L.y + 204}" font-family="${MONO}" font-size="10.5" font-weight="700" letter-spacing="1.4" fill="${C.MUTED}">LAST 14 DAYS</text>` +
    `<text class="lbl3" x="${L.x + L.w - 25}" y="${L.y + 204}" text-anchor="end" font-family="${MONO}" font-size="10.5" font-weight="700" letter-spacing="1.4" fill="${C.MUTED}">PEAK ${nfmt(sparkPeak)}</text>`;

  // ---------- right side: 3 x 2 modern stat tiles ----------
  const R = { x: 532, y: 84, w: 640, h: 216 }, GAP = 12;
  const TW = (R.w - GAP * 2) / 3, TH = (R.h - GAP) / 2;
  const star = (R1, r1) => {
    const pts = [];
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (Math.PI / 5) * k;
      const rad = k % 2 === 0 ? R1 : r1;
      pts.push(`${(rad * Math.cos(a)).toFixed(1)},${(rad * Math.sin(a)).toFixed(1)}`);
    }
    return pts.join(" ");
  };
  const icons = {
    today: `<circle r="5.6"/><path d="M 0 -3.2 V 0 L 2.6 1.5"/>`,
    week: `<rect x="-6" y="-5" width="12" height="11" rx="2"/><line x1="-3.2" y1="-6.6" x2="-3.2" y2="-4"/><line x1="3.2" y1="-6.6" x2="3.2" y2="-4"/><line x1="-6" y1="-1.8" x2="6" y2="-1.8"/>`,
    month: `<rect x="-6.2" y="-5.4" width="12.4" height="11.4" rx="2"/><line x1="-6.2" y1="-1.8" x2="6.2" y2="-1.8"/><circle cx="-2.8" cy="1.8" r="0.9" fill="${C.WARM}" stroke="none"/><circle cx="0.6" cy="1.8" r="0.9" fill="${C.WARM}" stroke="none"/><circle cx="4" cy="1.8" r="0.9" fill="${C.WARM}" stroke="none"/>`,
    bestDay: `<polygon points="${star(6.4, 2.9)}" fill="${C.WARM}" stroke="none"/>`,
    bestWeek: `<polyline points="-6.2,3.6 -1.8,-1.4 1.6,1.2 6.2,-4"/><polyline points="2.6,-4.2 6.2,-4.2 6.2,-0.6"/>`,
    bestMonth: `<path d="M 0 -6.4 L 1.6 -1.6 L 6.4 0 L 1.6 1.6 L 0 6.4 L -1.6 1.6 L -6.4 0 L -1.6 -1.6 Z" fill="${C.WARM}" stroke="none"/>`,
  };
  const cells = [
    { key: "today", label: "TODAY", value: stats.todayCount, sub: fmtDay(stats.today), best: false },
    { key: "week", label: "THIS WEEK", value: stats.weekCount, sub: fmtWeek(stats.weekStart), best: false },
    { key: "month", label: "THIS MONTH", value: stats.monthCount, sub: fmtMonth(stats.monthKey), best: false },
    { key: "bestDay", label: "BEST DAY", value: stats.bestDay.count, sub: stats.bestDay.day ? fmtDayYear(stats.bestDay.day) : "—", best: true },
    { key: "bestWeek", label: "BEST WEEK", value: stats.bestWeek.count, sub: fmtWeek(stats.bestWeek.start), best: true },
    { key: "bestMonth", label: "BEST MONTH", value: stats.bestMonth.count, sub: fmtMonth(stats.bestMonth.month), best: true },
  ];
  let rightSvg = "";
  cells.forEach((cell, idx) => {
    const col = idx % 3, row = Math.floor(idx / 3);
    const tx = R.x + col * (TW + GAP), ty = R.y + row * (TH + GAP);
    const delay = (0.45 + idx * 0.06).toFixed(2);
    rightSvg +=
      `<g class="cell" style="--d:${delay}s">` +
        `<rect x="${tx.toFixed(1)}" y="${ty}" width="${TW.toFixed(1)}" height="${TH}" rx="14" fill="url(#tileBg)" stroke="#252c36" stroke-width="1"/>` +
        `<text x="${(tx + 16).toFixed(1)}" y="${ty + 27}" font-family="${MONO}" font-size="11" font-weight="700" letter-spacing="1.5" fill="${C.MUTED}">${cell.label}</text>` +
        `<g transform="translate(${(tx + TW - 21).toFixed(1)} ${ty + 23})" fill="none" stroke="${C.WARM}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.9">${icons[cell.key]}</g>` +
        `<text class="num" x="${(tx + 16).toFixed(1)}" y="${ty + 65}" font-family="${MONO}" font-size="30" font-weight="700" fill="${cell.best ? C.WARM : C.WHITE}">${nfmt(cell.value)}</text>` +
        `<text x="${(tx + 16).toFixed(1)}" y="${ty + 87}" font-family="${MONO}" font-size="12.5" letter-spacing="0.4" fill="${C.MUTED}">${esc(cell.sub)}</text>` +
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
    <linearGradient id="sparkStroke" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ff3b30"/>
      <stop offset="1" stop-color="#f3a89c"/>
    </linearGradient>
    <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ff3b30" stop-opacity="0.34"/>
      <stop offset="1" stop-color="#ff3b30" stop-opacity="0"/>
    </linearGradient>
    <filter id="sparkGlow" x="-20%" y="-60%" width="140%" height="220%">
      <feGaussianBlur stdDeviation="2.4"/>
    </filter>
  </defs>`;

  // Entrance choreography (CSS only) tweens each element in, holds, then replays every 15s - same
  // cadence as the statistics card. The LIVE dot/halo and ink stay calm-pulsing continuously.
  // Static and fully visible under prefers-reduced-motion.
  const CYCLE = 15;
  const pc = (sec) => `${((sec / CYCLE) * 100).toFixed(3)}%`;
  const styleSvg = `<style>
    @media (prefers-reduced-motion: no-preference) {
      .htitle { animation: fadein ${CYCLE}s ease-out 0.05s infinite both; }
      .hrule { transform-box: view-box; animation: growx ${CYCLE}s cubic-bezier(.2,.7,.2,1) 0.12s infinite both; }
      .chipg { transform-box: fill-box; transform-origin: center; animation: ringpop ${CYCLE}s cubic-bezier(.2,.8,.2,1) 0.18s infinite both; }
      .lbl { animation: fadein ${CYCLE}s ease-out 0.3s infinite both; }
      .livepill { animation: fadein ${CYCLE}s ease-out 0.24s infinite both; }
      .total { transform-box: fill-box; transform-origin: center; animation: totalpop ${CYCLE}s cubic-bezier(.2,.8,.2,1) 0.3s infinite both; }
      .lbl2 { animation: fadein ${CYCLE}s ease-out 0.46s infinite both; }
      .sparkarea { animation: sparkfade ${CYCLE}s ease-out 0.55s infinite both; }
      .sparkglow, .sparkline { animation: sparkdraw ${CYCLE}s cubic-bezier(.3,.7,.2,1) 0.5s infinite both; }
      .enddot { transform-box: fill-box; transform-origin: center; animation: endpop ${CYCLE}s cubic-bezier(.2,.8,.2,1) 1.2s infinite both; }
      .lbl3 { animation: fadein ${CYCLE}s ease-out 0.9s infinite both; }
      .cell { animation: cellin ${CYCLE}s cubic-bezier(.2,.7,.2,1) infinite both; animation-delay: var(--d); }
      .num { transform-box: fill-box; transform-origin: center; animation: numpop ${CYCLE}s cubic-bezier(.2,.8,.2,1) infinite both; animation-delay: calc(var(--d) + 0.12s); }
      .livedot { transform-box: fill-box; transform-origin: center; animation: livedot 2.2s ease-in-out infinite; }
      .livehalo { transform-box: fill-box; transform-origin: center; animation: livehalo 2.2s ease-out infinite; }
    }
    @keyframes fadein { 0% { opacity: 0; } ${pc(0.45)} { opacity: 1; } 100% { opacity: 1; } }
    @keyframes growx { 0% { transform: scaleX(0); } ${pc(0.55)} { transform: scaleX(1); } 100% { transform: scaleX(1); } }
    @keyframes ringpop { 0% { opacity: 0; transform: scale(0.7); } ${pc(0.4)} { opacity: 1; transform: scale(1); } 100% { opacity: 1; transform: scale(1); } }
    @keyframes totalpop { 0% { opacity: 0; transform: scale(0.86); } ${pc(0.45)} { opacity: 1; transform: scale(1); } 100% { opacity: 1; transform: scale(1); } }
    @keyframes sparkfade { 0% { opacity: 0; } ${pc(0.55)} { opacity: 1; } 100% { opacity: 1; } }
    @keyframes sparkdraw { 0% { stroke-dashoffset: ${sparkLen.toFixed(1)}; } ${pc(0.85)} { stroke-dashoffset: 0; } 100% { stroke-dashoffset: 0; } }
    @keyframes endpop { 0% { opacity: 0; transform: scale(0.2); } ${pc(0.22)} { opacity: 1; transform: scale(1.25); } ${pc(0.35)} { opacity: 1; transform: scale(1); } 100% { opacity: 1; transform: scale(1); } }
    @keyframes cellin { 0% { opacity: 0; transform: translateY(8px); } ${pc(0.45)} { opacity: 1; transform: none; } 100% { opacity: 1; transform: none; } }
    @keyframes numpop { 0% { opacity: 0; transform: scale(0.82); } ${pc(0.45)} { opacity: 1; transform: scale(1); } 100% { opacity: 1; transform: scale(1); } }
    @keyframes livedot { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.55; transform: scale(0.72); } }
    @keyframes livehalo { 0% { opacity: 0.7; transform: scale(0.6); } 70%, 100% { opacity: 0; transform: scale(2.4); } }
  </style>`;

  const aria = `Visitors card — ${nfmt(stats.total)} README views all time since ${fmtDayYear(stats.since)}; today ${nfmt(stats.todayCount)}; this week ${nfmt(stats.weekCount)}; this month ${nfmt(stats.monthCount)}; best day ${nfmt(stats.bestDay.count)}${stats.bestDay.day ? ` on ${fmtDayYear(stats.bestDay.day)}` : ""}; best week ${nfmt(stats.bestWeek.count)}${stats.bestWeek.start ? ` (${fmtWeek(stats.bestWeek.start)})` : ""}; best month ${nfmt(stats.bestMonth.count)}${stats.bestMonth.month ? ` (${fmtMonth(stats.bestMonth.month)})` : ""}. Counts approximate README image loads, not unique visitors.`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(aria)}">
  ${styleSvg}
  ${defsSvg}
  <rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="${C.BG}"/>
  ${headerSvg}
  ${leftSvg}
  ${rightSvg}
</svg>
`;
}

// ---------- Worker ----------
// 1x1 transparent GIF used as the counting pixel.
const PIXEL_GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));

function svgHeaders() {
  return {
    "Content-Type": "image/svg+xml; charset=utf-8",
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    "Pragma": "no-cache",
    "Expires": "0",
    "Access-Control-Allow-Origin": "*",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex",
  };
}

function gifHeaders() {
  return {
    "Content-Type": "image/gif",
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    "Pragma": "no-cache",
    "Expires": "0",
    "Access-Control-Allow-Origin": "*",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex",
  };
}

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj, null, 2) + "\n", {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "Access-Control-Allow-Origin": "*",
      "X-Robots-Tag": "noindex",
    },
  });
}

async function readRows(db) {
  try {
    const res = await db.prepare("SELECT day, count FROM visits ORDER BY day").all();
    return (res && res.results) || [];
  } catch (err) {
    const msg = String((err && err.message) || err);
    if (!/no such table/i.test(msg)) throw err;
    // fresh database: create the table even on read-only routes (/stats, ?nohit=1), then return zeros
    await db.prepare(SCHEMA_SQL).run();
    return [];
  }
}

async function recordHit(db, day) {
  try {
    await db.prepare(INSERT_SQL).bind(day).run();
  } catch (err) {
    const msg = String((err && err.message) || err);
    if (!/no such table/i.test(msg)) throw err;
    // first hit on a fresh database: create the table automatically, then retry
    await db.prepare(SCHEMA_SQL).run();
    await db.prepare(INSERT_SQL).bind(day).run();
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS", "Access-Control-Allow-Headers": "*" },
      });
    }
    const isCard = path === "/card.svg" || path === "/card" || path === "/views.svg" || path === "/views";
    const isHit = path === "/hit.gif" || path === "/pixel.gif" || path === "/track.gif";
    if (!isCard && !isHit && path !== "/stats") {
      return new Response("Profile visitors counter. GET /card.svg (display card, no count), GET /hit.gif (counts a view), GET /stats (JSON).\n", {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
    const db = env && env.DB;
    if (!db) {
      return new Response("Missing D1 binding DB. Check wrangler.toml and redeploy.\n", {
        status: 500,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
    const tz = offsetHours(env);
    const nowMs = Date.now();
    const { date: today } = localParts(nowMs, tz);
    try {
      if (path === "/stats") {
        const rows = await readRows(db);
        const s = computeStats(rows, nowMs, tz);
        return jsonResponse({
          timezoneOffsetHours: tz,
          updatedAt: new Date(nowMs).toISOString(),
          total: s.total,
          today: s.todayCount,
          thisWeek: s.weekCount,
          thisMonth: s.monthCount,
          since: s.since,
          bestDay: s.bestDay,
          bestWeek: s.bestWeek,
          bestMonth: s.bestMonth,
        });
      }
      // counting pixel: records one view, returns a 1x1 transparent GIF
      if (isHit) {
        if (request.method === "HEAD") return new Response(null, { status: 200, headers: gifHeaders() });
        if (request.method !== "GET") {
          return new Response("Method Not Allowed\n", {
            status: 405,
            headers: { "Content-Type": "text/plain; charset=utf-8", "Allow": "GET, HEAD, OPTIONS", "Cache-Control": "no-store" },
          });
        }
        await recordHit(db, today);
        return new Response(PIXEL_GIF, { status: 200, headers: gifHeaders() });
      }
      // card routes: /card.svg (display only, never counts), /views.svg (counts unless ?nohit=1)
      if (request.method === "HEAD") return new Response(null, { status: 200, headers: svgHeaders() });
      if (request.method !== "GET") {
        return new Response("Method Not Allowed\n", {
          status: 405,
          headers: { "Content-Type": "text/plain; charset=utf-8", "Allow": "GET, HEAD, OPTIONS", "Cache-Control": "no-store" },
        });
      }
      const nohit = path === "/card.svg" || path === "/card" || url.searchParams.get("nohit") === "1";
      if (!nohit) await recordHit(db, today);
      const rows = await readRows(db);
      const stats = computeStats(rows, nowMs, tz);
      return new Response(renderCard(stats), { status: 200, headers: svgHeaders() });
    } catch (err) {
      return new Response(JSON.stringify({ error: "visitors counter failed", detail: String((err && err.message) || err) }), {
        status: 500,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
  },
};
