// Builds assets/tech-stack.svg — TECH STACK card with pixel chrome (stepped pixel corners, dotted pixel
// grid, chunky pixel-font header, pixel-dash rules) around the seven original Devicon logos + names.
// No dependencies. Run: node scripts/make-tech-stack.mjs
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

// ---- pixel chrome: stepped (notched) card outline ----
const S = 4, N = 3, C = S * N; // 4px stair cells, 3 steps -> 12px notched corner
const OFF = [[0, C], [S, C], [S, C - S], [2 * S, C - S], [2 * S, C - 2 * S], [3 * S, C - 2 * S], [3 * S, 0]];
const tr = OFF.slice().reverse().map(([x, y]) => [W - x, y]);         // (W-12,0) .. (W,12)
const br = OFF.map(([x, y]) => [W - x, H - y]);                        // (W,H-12) .. (W-12,H)
const bl = OFF.slice().reverse().map(([x, y]) => [x, H - y]);          // (12,H) .. (0,H-12)
const pts = [...OFF, ...tr, ...br, ...bl];
const cardPath = "M " + pts.map(([x, y]) => `${x} ${y}`).join(" L ") + " Z";

// ---- 5x7 pixel font for the header ----
const FONT = {
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  C: [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
};
const PX = 4;                 // pixel cell size
const HEAD_TEXT = "TECH STACK";
const HEAD_TOP = 30;
// measure
let cellsW = 0;
for (const ch of HEAD_TEXT) { cellsW += (ch === " " ? 2 : 5) + 1; }
cellsW -= 1;
const headW = cellsW * PX;
const headX = Math.round((W - headW) / 2);
let px = headX, pixRects = "";
for (const ch of HEAD_TEXT) {
  if (ch === " ") { px += (2 + 1) * PX; continue; }
  const glyph = FONT[ch];
  for (let r = 0; r < 7; r++) {
    let c = 0;
    while (c < 5) {
      if (glyph[r][c] === "#") {
        let run = 1;
        while (c + run < 5 && glyph[r][c + run] === "#") run++;
        pixRects += `<rect x="${px + c * PX}" y="${HEAD_TOP + r * PX}" width="${run * PX}" height="${PX}"/>`;
        c += run;
      } else c++;
    }
  }
  px += (5 + 1) * PX;
}

// ---- pixel-dash rules flanking the header ----
const dashMid = HEAD_TOP + Math.floor((7 * PX) / 2) - 1;
function dashRun(x0, x1) {
  let s = "";
  for (let x = x0; x + 8 <= x1; x += 14) s += `<rect x="${x}" y="${dashMid}" width="8" height="2"/>`;
  return s;
}
const gap = 26;
const leftEnd = headX - gap, leftStart = leftEnd - 104;
const rightStart = headX + headW + gap, rightEnd = rightStart + 104;
const dashes = dashRun(leftStart, leftEnd) + dashRun(rightStart, rightEnd);
const accentY = dashMid - 2;
const accentL = `<rect x="${leftEnd - 14}" y="${accentY}" width="6" height="6" fill="#ff3b30"/>`;
const accentR = `<rect x="${rightStart + 8}" y="${accentY}" width="6" height="6" fill="#ff3b30"/>`;

// ---- icons ----
const cx = W / 2;
const startX = cx - ((stack.length - 1) * SPACING) / 2;
const scale = ICON / 128;
let icons = "";
stack.forEach((s, i) => {
  const x = startX + i * SPACING;
  icons += `<g transform="translate(${(x - ICON / 2).toFixed(1)} ${(ROW_Y - ICON / 2).toFixed(1)}) scale(${scale})">${inlineIcon(s.key)}</g>` +
    `<text x="${x.toFixed(1)}" y="${NAME_Y}" text-anchor="middle" font-family="${MONO}" font-size="17" letter-spacing="1.2" fill="#8b949e">${s.label}</text>`;
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Tech stack: PHP, MySQL, Flutter, HTML5, CSS3, TypeScript, Python">
  <defs>
    <pattern id="dotgrid" width="24" height="24" patternUnits="userSpaceOnUse">
      <rect x="0" y="0" width="2.4" height="2.4" fill="#ffffff" fill-opacity="0.045"/>
    </pattern>
  </defs>
  <path d="${cardPath}" fill="#0d1117"/>
  <path d="${cardPath}" fill="url(#dotgrid)"/>
  <path d="${cardPath}" fill="none" stroke="#1f2937" stroke-width="2"/>
  <g fill="#30363d">${dashes}</g>
  ${accentL}${accentR}
  <g fill="#f0f6fc">${pixRects}</g>
  ${icons}
</svg>
`;

writeFileSync(outFile, svg, "utf8");
console.log(`wrote ${outFile} (${svg.length} bytes) - header ${headW}x${7 * PX}, ${stack.length} icons`);
