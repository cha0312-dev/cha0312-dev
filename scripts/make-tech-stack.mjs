// Builds assets/tech-stack.svg — a dark card with a tracked "TECH STACK" header, the seven original
// Devicon logos (inlined, ids namespaced) and their names. No dependencies.
// Run: node scripts/make-tech-stack.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outFile = resolve(root, "assets/tech-stack.svg");

const W = 1200, H = 216;
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const ICON = 64;
const SPACING = 134;
const ROW_Y = 110;
const NAME_Y = ROW_Y + ICON / 2 + 30;

const stack = [
  { key: "php", label: "PHP" },
  { key: "mysql", label: "MySQL" },
  { key: "flutter", label: "Flutter" },
  { key: "html5", label: "HTML5" },
  { key: "css3", label: "CSS3" },
  { key: "typescript", label: "TypeScript" },
  { key: "python", label: "Python" },
];

function inlineIcon(key) {
  let s = readFileSync(resolve(root, `assets/tech/${key}.svg`), "utf8");
  s = s.replace(/<\?xml[^>]*\?>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  const m = s.match(/<svg[^>]*>([\s\S]*)<\/svg>/);
  let inner = m ? m[1] : s;
  inner = inner.replace(/id="([^"]+)"/g, (_, id) => `id="${key}-${id}"`);
  inner = inner.replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${key}-${id})`);
  inner = inner.replace(/href="#([^"]+)"/g, (_, id) => `href="#${key}-${id}"`);
  return inner.trim();
}

const cx = W / 2;
const startX = cx - ((stack.length - 1) * SPACING) / 2;
const scale = ICON / 128;

let icons = "";
stack.forEach((s, i) => {
  const x = startX + i * SPACING;
  icons += `<g transform="translate(${(x - ICON / 2).toFixed(1)} ${(ROW_Y - ICON / 2).toFixed(1)}) scale(${scale})">${inlineIcon(s.key)}</g>` +
    `<text x="${x.toFixed(1)}" y="${NAME_Y}" text-anchor="middle" font-family="${MONO}" font-size="17" letter-spacing="1.2" fill="#8b949e">${s.label}</text>`;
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

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Tech stack: PHP, MySQL, Flutter, HTML5, CSS3, TypeScript, Python">
  <rect x="0" y="0" width="${W}" height="${H}" rx="26" fill="#0d1117"/>
  <line x1="${ruleL0}" y1="${ruleY}" x2="${ruleL1}" y2="${ruleY}" stroke="#30363d" stroke-width="1.5"/>
  <line x1="${ruleR0}" y1="${ruleY}" x2="${ruleR1}" y2="${ruleY}" stroke="#30363d" stroke-width="1.5"/>
  <text x="${cx}" y="${HEAD_Y + 14}" text-anchor="middle" font-family="${MONO}" font-size="${HEAD_FS}" font-weight="700" letter-spacing="${HEAD_LS}" fill="#f0f6fc">TECH STACK</text>
  ${icons}
</svg>
`;

writeFileSync(outFile, svg, "utf8");
console.log(`wrote ${outFile} (${svg.length} bytes) - ${stack.length} icons, ${W}x${H}`);
