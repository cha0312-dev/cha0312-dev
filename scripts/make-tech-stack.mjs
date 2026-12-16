// Builds assets/tech-stack.svg — a modern bento card: tracked "TECH STACK" header with flanking rules,
// then seven elevated tiles (icon well + tech name + role caption). Original Devicon logos are inlined
// and recoloured into the profile's red/coral/cream duotone ramp.
// No dependencies. Run: node scripts/make-tech-stack.mjs
// Optional env: STYLE=duotone|brand (default duotone), OUT_FILE=assets/...
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STYLE = process.env.STYLE || "duotone"; // "duotone" recolours to the profile ramp; "brand" keeps original colours
const outFile = process.env.OUT_FILE ? resolve(root, process.env.OUT_FILE) : resolve(root, "assets/tech-stack.svg");

const W = 1200, H = 240;
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const C_BG = "#0d1117", C_PANEL = "#30363d", C_MUTED = "#8b949e", C_WHITE = "#f0f6fc";
const C_WARM = "#f3a89c";
const C_TILE_STROKE = "#252c36";

// duotone ramp (deep red -> red -> coral -> cream), matched to the hannya cutout / blossom hero
const RAMP = ["#7c231e", "#d0392f", "#f3a89c", "#f6e7da"].map((hx) => {
  const r = parseInt(hx.slice(1, 3), 16), g = parseInt(hx.slice(3, 5), 16), b = parseInt(hx.slice(5, 7), 16);
  return { hx, y: 0.2126 * r + 0.7152 * g + 0.0722 * b };
});
function normHex(h) {
  h = h.toLowerCase();
  if (h.length === 4) h = "#" + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  return h;
}
function mapDuo(h) {
  h = normHex(h);
  const r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16);
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  let best = RAMP[0], bd = 1e9;
  for (const c of RAMP) { const d = Math.abs(y - c.y); if (d < bd) { bd = d; best = c; } }
  return best.hx;
}

const stack = [
  { key: "php", label: "PHP", role: "SERVER-SIDE" },
  { key: "mysql", label: "MySQL", role: "DATABASE" },
  { key: "flutter", label: "Flutter", role: "MOBILE APPS" },
  { key: "html5", label: "HTML5", role: "MARKUP" },
  { key: "css3", label: "CSS3", role: "STYLING" },
  { key: "typescript", label: "TypeScript", role: "TYPED JS" },
  { key: "python", label: "Python", role: "SCRIPTING" },
];

function inlineIcon(key) {
  let s = readFileSync(resolve(root, `assets/tech/${key}.svg`), "utf8");
  s = s.replace(/<\?xml[^>]*\?>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  const m = s.match(/<svg[^>]*>([\s\S]*)<\/svg>/);
  let inner = m ? m[1] : s;
  inner = inner.replace(/id="([^"]+)"/g, (_, id) => `id="${key}-${id}"`);
  inner = inner.replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${key}-${id})`);
  inner = inner.replace(/href="#([^"]+)"/g, (_, id) => `href="#${key}-${id}"`);
  if (STYLE === "duotone") {
    inner = inner.replace(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g, (h) => mapDuo(h));
  }
  return inner.trim();
}

// header: tracked "TECH STACK" + flanking rules (same recipe as the STATISTICS / VISITORS cards)
const cx = W / 2;
const HEAD_FS = 20, HEAD_LS = 6, HEAD_BASE = 58;
const headHalf = Math.round(("TECH STACK".length * (HEAD_FS * 0.62 + HEAD_LS)) / 2);
const ruleY = HEAD_BASE - 7;
const headerSvg =
  `<line class="hrule" style="transform-origin:${cx - headHalf - 22}px ${ruleY}px" x1="${cx - headHalf - 96}" y1="${ruleY}" x2="${cx - headHalf - 22}" y2="${ruleY}" stroke="${C_PANEL}" stroke-width="1.5"/>` +
  `<line class="hrule" style="transform-origin:${cx + headHalf + 22}px ${ruleY}px" x1="${cx + headHalf + 22}" y1="${ruleY}" x2="${cx + headHalf + 96}" y2="${ruleY}" stroke="${C_PANEL}" stroke-width="1.5"/>` +
  `<text class="htitle" x="${cx}" y="${HEAD_BASE}" text-anchor="middle" font-family="${MONO}" font-size="${HEAD_FS}" font-weight="700" letter-spacing="${HEAD_LS}" fill="${C_WHITE}">TECH STACK</text>`;

// seven elevated tiles in a row: 32px side padding, 12px gaps -> 152px each
const PAD = 32, GAP = 12, TW = 152, TH = 128, TY = 84, WELL = 60, ICON = 40;
const tileSvg = stack.map((s, i) => {
  const tx = PAD + i * (TW + GAP);
  const mid = tx + TW / 2;
  const wy = TY + 16; // icon well top
  const wcy = wy + WELL / 2;
  const delay = (0.25 + i * 0.06).toFixed(2);
  return `<g class="tile" style="--d:${delay}s">` +
    `<rect x="${tx}" y="${TY}" width="${TW}" height="${TH}" rx="14" fill="url(#tileBg)" stroke="${C_TILE_STROKE}" stroke-width="1"/>` +
    `<rect x="${tx + 1}" y="${TY + 1}" width="${TW - 2}" height="64" rx="13" fill="url(#tileSheen)"/>` +
    `<g class="chipg" style="--d:${delay}s">` +
      `<rect x="${mid - WELL / 2}" y="${wy}" width="${WELL}" height="${WELL}" rx="16" fill="url(#wellBg)" stroke="#2c3644" stroke-width="1"/>` +
      `<g transform="translate(${(mid - ICON / 2).toFixed(1)} ${wcy - ICON / 2}) scale(${ICON / 128})">${inlineIcon(s.key)}</g>` +
    `</g>` +
    `<text x="${mid}" y="${TY + 99}" text-anchor="middle" font-family="${MONO}" font-size="15" font-weight="700" letter-spacing="0.8" fill="${C_WHITE}">${s.label}</text>` +
    `<text x="${mid}" y="${TY + 116}" text-anchor="middle" font-family="${MONO}" font-size="10" font-weight="700" letter-spacing="1.2" fill="${C_MUTED}">${s.role}</text>` +
  `</g>`;
}).join("");

// Entrance choreography (CSS only - README embeds the card as an <img>, so it starts on page load,
// not on scroll). Tiles rise in staggered, icon wells pop; the whole entrance replays every 15s
// to match the STATISTICS and VISITORS cards. Static and fully visible under prefers-reduced-motion.
const CYCLE = 15;
const pc = (sec) => `${((sec / CYCLE) * 100).toFixed(3)}%`;
const styleSvg = `<style>
    @media (prefers-reduced-motion: no-preference) {
      .htitle { animation: fadein ${CYCLE}s ease-out 0.05s infinite both; }
      .hrule { transform-box: view-box; animation: growx ${CYCLE}s cubic-bezier(.2,.7,.2,1) 0.12s infinite both; }
      .tile { animation: tilein ${CYCLE}s cubic-bezier(.2,.7,.2,1) infinite both; animation-delay: var(--d); }
      .chipg { transform-box: fill-box; transform-origin: center; animation: ringpop ${CYCLE}s cubic-bezier(.2,.8,.2,1) infinite both; animation-delay: calc(var(--d) + 0.08s); }
    }
    @keyframes fadein { 0% { opacity: 0; } ${pc(0.45)} { opacity: 1; } 100% { opacity: 1; } }
    @keyframes growx { 0% { transform: scaleX(0); } ${pc(0.55)} { transform: scaleX(1); } 100% { transform: scaleX(1); } }
    @keyframes tilein { 0% { opacity: 0; transform: translateY(8px); } ${pc(0.45)} { opacity: 1; transform: none; } 100% { opacity: 1; transform: none; } }
    @keyframes ringpop { 0% { opacity: 0; transform: scale(0.7); } ${pc(0.4)} { opacity: 1; transform: scale(1); } 100% { opacity: 1; transform: scale(1); } }
  </style>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Tech stack: PHP (server-side), MySQL (database), Flutter (mobile apps), HTML5 (markup), CSS3 (styling), TypeScript (typed JS), Python (scripting)">
  ${styleSvg}
  <defs>
    <linearGradient id="tileBg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#161c24"/>
      <stop offset="1" stop-color="#10151c"/>
    </linearGradient>
    <linearGradient id="tileSheen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.035"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="wellBg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1d2632"/>
      <stop offset="1" stop-color="#11161d"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="${C_BG}"/>
  ${headerSvg}
  ${tileSvg}
</svg>
`;

writeFileSync(outFile, svg, "utf8");
console.log(`wrote ${outFile} (${svg.length} bytes) - style=${STYLE}, ${stack.length} tiles, ${W}x${H}`);
