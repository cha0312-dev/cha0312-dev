// Builds assets/tech-stack.svg — a dark card with a tracked "TECH STACK" header, the Devicon logos
// (inlined, ids namespaced) and their names in two rows of eight. No dependencies.
// Run: node scripts/make-tech-stack.mjs
// Optional env: STYLE=duotone|brand|tiles (default duotone), OUT_FILE=assets/...
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STYLE = process.env.STYLE || "duotone"; // "brand" | "duotone" | "tiles"
const outFile = process.env.OUT_FILE ? resolve(root, process.env.OUT_FILE) : resolve(root, "assets/tech-stack.svg");

const W = 1200, H = 292;
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const ICON = 48;
const ICON_TILE = 40;
const SPACING = 132;
const ROW_YS = [102, 204];
const ROWS = 2;
const COLS = 8;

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

// row 1: languages, frameworks, mobile & markup · row 2: styles, data, backend, tools & community
const stack = [
  { key: "php", label: "PHP" },
  { key: "laravel", label: "Laravel" },
  { key: "python", label: "Python" },
  { key: "javascript", label: "JavaScript" },
  { key: "typescript", label: "TypeScript" },
  { key: "react", label: "React" },
  { key: "flutter", label: "Flutter" },
  { key: "html5", label: "HTML5" },
  { key: "css3", label: "CSS3" },
  { key: "tailwindcss", label: "Tailwind CSS" },
  { key: "mysql", label: "MySQL" },
  { key: "firebase", label: "Firebase" },
  { key: "git", label: "Git" },
  { key: "github", label: "GitHub" },
  { key: "figma", label: "Figma" },
  { key: "discord", label: "Discord" },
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
    // GitHub's mark is near-black and maps to the dimmest ramp step; keep it light/legible on the dark card.
    if (key === "github") inner = inner.replace(new RegExp(RAMP[0].hx, "gi"), RAMP[3].hx);
  }
  return inner.trim();
}

const cx = W / 2;
const startX = cx - ((COLS - 1) * SPACING) / 2;
const iconSize = STYLE === "tiles" ? ICON_TILE : ICON;
const scale = iconSize / 128;

let icons = "";
stack.forEach((s, i) => {
  const col = i % COLS, row = Math.floor(i / COLS);
  const x = startX + col * SPACING;
  const rowY = ROW_YS[row];
  const nameY = rowY + ICON / 2 + 28;
  if (STYLE === "tiles") {
    icons += `<rect x="${(x - 31).toFixed(1)}" y="${(rowY - 31).toFixed(1)}" width="62" height="62" rx="15" fill="#11161d" stroke="#30363d" stroke-width="1.2"/>`;
  }
  icons += `<g transform="translate(${(x - iconSize / 2).toFixed(1)} ${(rowY - iconSize / 2).toFixed(1)}) scale(${scale})">${inlineIcon(s.key)}</g>` +
    `<text x="${x.toFixed(1)}" y="${nameY}" text-anchor="middle" font-family="${MONO}" font-size="16" letter-spacing="1.1" fill="#8b949e">${s.label}</text>`;
});

const HEAD_Y = 44;
const HEAD_FS = 20;
const HEAD_LS = 6;
// rough half-width of the tracked header to place the flanking rules
const headText = "TECH STACK";
const headHalf = Math.round((headText.length * (HEAD_FS * 0.62 + HEAD_LS)) / 2);
const ruleL0 = (cx - headHalf - 96).toFixed(1), ruleL1 = (cx - headHalf - 22).toFixed(1);
const ruleR0 = (cx + headHalf + 22).toFixed(1), ruleR1 = (cx + headHalf + 96).toFixed(1);
const ruleY = HEAD_Y + 7;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Tech stack: ${stack.map((s) => s.label).join(", ")}">
  <rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="#0d1117"/>
  <line x1="${ruleL0}" y1="${ruleY}" x2="${ruleL1}" y2="${ruleY}" stroke="#30363d" stroke-width="1.5"/>
  <line x1="${ruleR0}" y1="${ruleY}" x2="${ruleR1}" y2="${ruleY}" stroke="#30363d" stroke-width="1.5"/>
  <text x="${cx}" y="${HEAD_Y + 14}" text-anchor="middle" font-family="${MONO}" font-size="${HEAD_FS}" font-weight="700" letter-spacing="${HEAD_LS}" fill="#f0f6fc">TECH STACK</text>
  ${icons}
</svg>
`;

writeFileSync(outFile, svg, "utf8");
console.log(`wrote ${outFile} (${svg.length} bytes) - style=${STYLE}, ${stack.length} icons in ${ROWS}x${COLS}, ${W}x${H}`);
