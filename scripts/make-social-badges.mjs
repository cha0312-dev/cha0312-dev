// Builds the four "FIND ME" social pills: assets/social/{github,linkedin,gmail,portfolio}.svg
// Each pill is a single horizontal line: ring icon + tracked mono label, dark rounded capsule.
// No dependencies. Run: node scripts/make-social-badges.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "assets/social");
mkdirSync(outDir, { recursive: true });

const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const RING = "#ff3b30";
const GLYPH = "#f3a89c";
const INK = "#7c231e";
const LABEL = "#c9d1d9";
const PILL_BG = "#11161d";
const PILL_LINE = "#30363d";

const H = 40;
const CX = 24, CY = H / 2, R = 12.5;
const TEXT_X = 44;
const TEXT_FS = 11;
const TEXT_LS = 1;
const PAD_R = 12;
const GLYPH_BOX = 14;

async function fetchIcon(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} -> ${r.status}`);
  const t = await r.text();
  const m = t.match(/<svg[^>]*>([\s\S]*)<\/svg>/);
  return (m ? m[1] : t).trim();
}

const ghInner = (await fetchIcon("https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/github/github-original.svg"))
  .replace(/fill="#[0-9a-fA-F]{3,6}"/g, `fill="${GLYPH}"`);
const ghGlyph = `<g transform="translate(${CX - GLYPH_BOX / 2} ${CY - GLYPH_BOX / 2}) scale(${GLYPH_BOX / 128})">${ghInner}</g>`;

const liInner = (await fetchIcon("https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/linkedin/linkedin-original.svg"))
  .replace(/fill="#0076b2"/gi, `fill="${GLYPH}"`)
  .replace(/fill="#fff"/gi, `fill="${INK}"`);
const liGlyph = `<g transform="translate(${CX - 7.5} ${CY - 7.5}) scale(${15 / 128})">${liInner}</g>`;

const mailGlyph = `<g fill="none" stroke="${GLYPH}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" transform="translate(${CX} ${CY})">
  <rect x="-7.5" y="-5" width="15" height="10" rx="1.8"/>
  <polyline points="-7.5,-4.6 0,1.4 7.5,-4.6"/>
</g>`;
const globeGlyph = `<g fill="none" stroke="${GLYPH}" stroke-width="1.7" stroke-linecap="round" transform="translate(${CX} ${CY})">
  <circle r="7.2"/>
  <ellipse rx="3.1" ry="7.2"/>
  <line x1="-7.2" y1="0" x2="7.2" y2="0"/>
</g>`;

const badges = [
  { file: "github", caption: "GITHUB", glyph: ghGlyph },
  { file: "linkedin", caption: "LINKEDIN", glyph: liGlyph },
  { file: "gmail", caption: "GMAIL", glyph: mailGlyph },
  { file: "portfolio", caption: "PORTFOLIO", glyph: globeGlyph },
];

for (const b of badges) {
  const textW = b.caption.length * (TEXT_FS * 0.62 + TEXT_LS);
  const W = Math.ceil(TEXT_X + textW + PAD_R);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${b.caption}">
  <rect x="0.6" y="0.6" width="${W - 1.2}" height="${H - 1.2}" rx="${(H - 1.2) / 2}" fill="${PILL_BG}" stroke="${PILL_LINE}" stroke-width="1.2"/>
  <circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="${RING}" stroke-opacity="0.65" stroke-width="2"/>
  ${b.glyph}
  <text x="${TEXT_X}" y="${CY + 4}" font-family="${MONO}" font-size="${TEXT_FS}" letter-spacing="${TEXT_LS}" fill="${LABEL}">${b.caption}</text>
</svg>
`;
  writeFileSync(resolve(outDir, `${b.file}.svg`), svg, "utf8");
  console.log(`wrote assets/social/${b.file}.svg (${svg.length} bytes, ${W}x${H})`);
}
