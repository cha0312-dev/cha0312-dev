// Builds the FIND ME contact tiles: assets/find-{github,linkedin,gmail,portfolio}.svg
// Style: dark rounded tile, red-ringed line icon on the left, tracked mono platform label + account name on the right.
// Each tile is 232x54 with an 8px transparent gutter on the right and bottom so the README can lay them out
// as linked inline images (two per row) with an even ~12px gap.
// No dependencies. Run: node scripts/make-find-me.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const outDir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "assets");

const W = 240, H = 62;           // canvas incl. gutter
const CARD_W = 232, CARD_H = 54; // visible tile
const CX = 29, CY = 27, R = 15;
const TX = 54;

const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const ACCENT = "#ff3b30";
const WARM = "#f3a89c";
const FG = "#f0f6fc";
const MUTED = "#8b949e";
const BG = "#0d1117";
const LINE = "#30363d";

// line icons drawn around (0,0), rendered inside the ring
const icons = {
  github: () =>
    `<path transform="translate(-8.4 -8.4) scale(1.05)" fill="${WARM}" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/>`,
  linkedin: () =>
    `<circle cx="-4.6" cy="-5.6" r="1.55" fill="${WARM}" stroke="none"/><path d="M -4.6 -2.3 V 6.2 M -0.4 -2.3 V 6.2 M -0.4 0.9 C -0.4 -1 0.7 -2.45 2.7 -2.45 C 4.8 -2.45 5.9 -1 5.9 1.3 V 6.2"/>`,
  gmail: () =>
    `<rect x="-8.4" y="-5.7" width="16.8" height="11.4" rx="1.8"/><path d="M -8.4 -4.2 L 0 2.3 L 8.4 -4.2"/>`,
  portfolio: () =>
    `<circle r="8.2"/><ellipse rx="3.6" ry="8.2"/><line x1="-8.2" y1="0" x2="8.2" y2="0"/>`,
};

const links = [
  { id: "github", label: "GITHUB", name: "cha0312-dev" },
  { id: "linkedin", label: "LINKEDIN", name: "Charly Domingo" },
  { id: "gmail", label: "GMAIL", name: "charlydomingo281@gmail.com", size: 10.5 },
  { id: "portfolio", label: "PORTFOLIO", name: "charl-portfolio" },
];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

for (const { id, label, name, size = 13 } of links) {
  const aria = `${label} — ${name}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(aria)}">
  <title>${esc(aria)}</title>
  <rect x="0.75" y="0.75" width="${CARD_W - 1.5}" height="${CARD_H - 1.5}" rx="13" fill="${BG}" stroke="${LINE}" stroke-width="1.5"/>
  <g transform="translate(${CX} ${CY})">
    <circle r="${R}" fill="${ACCENT}" fill-opacity="0.07" stroke="${ACCENT}" stroke-width="2.2"/>
    <g fill="none" stroke="${WARM}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[id]()}</g>
  </g>
  <text x="${TX}" y="21.5" font-family="${MONO}" font-size="9.5" font-weight="700" letter-spacing="1.4" fill="${MUTED}">${esc(label)}</text>
  <text x="${TX}" y="38" font-family="${MONO}" font-size="${size}" font-weight="600" fill="${FG}">${esc(name)}</text>
</svg>
`;
  const outFile = resolve(outDir, `find-${id}.svg`);
  writeFileSync(outFile, svg, "utf8");
  console.log(`wrote ${outFile} (${svg.length} bytes)`);
}
