// Builds the four "FIND ME" social badges: assets/social/{github,linkedin,gmail,portfolio}.svg
// Style: duotone ring badge (red ring, coral glyph) + tracked mono caption, same language as the
// STATISTICS icon badges. No dependencies. Run: node scripts/make-social-badges.mjs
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
const CAPTION = "#8b949e";

const W = 116, H = 82;
const CX = 58, CY = 32, R = 24;

async function fetchIcon(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} -> ${r.status}`);
  const t = await r.text();
  const m = t.match(/<svg[^>]*>([\s\S]*)<\/svg>/);
  return (m ? m[1] : t).trim();
}

// GitHub mark (Devicon, recoloured coral)
const ghInner = (await fetchIcon("https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/github/github-original.svg"))
  .replace(/fill="#[0-9a-fA-F]{3,6}"/g, `fill="${GLYPH}"`);
const ghGlyph = `<g transform="translate(${CX - 14} ${CY - 14}) scale(${28 / 128})">${ghInner}</g>`;

// LinkedIn mark (Devicon): coral rounded square, ink "in"
const liInner = (await fetchIcon("https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/linkedin/linkedin-original.svg"))
  .replace(/fill="#0076b2"/gi, `fill="${GLYPH}"`)
  .replace(/fill="#fff"/gi, `fill="${INK}"`);
const liGlyph = `<g transform="translate(${CX - 15} ${CY - 15}) scale(${30 / 128})">${liInner}</g>`;

// hand-drawn line glyphs
const mailGlyph = `<g fill="none" stroke="${GLYPH}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" transform="translate(${CX} ${CY})">
  <rect x="-11.5" y="-8" width="23" height="16" rx="2.4"/>
  <polyline points="-11.5,-7.4 0,2.4 11.5,-7.4"/>
</g>`;
const globeGlyph = `<g fill="none" stroke="${GLYPH}" stroke-width="2" stroke-linecap="round" transform="translate(${CX} ${CY})">
  <circle r="11"/>
  <ellipse rx="4.8" ry="11"/>
  <line x1="-11" y1="0" x2="11" y2="0"/>
</g>`;

const badges = [
  { file: "github", caption: "GITHUB", glyph: ghGlyph },
  { file: "linkedin", caption: "LINKEDIN", glyph: liGlyph },
  { file: "gmail", caption: "GMAIL", glyph: mailGlyph },
  { file: "portfolio", caption: "PORTFOLIO", glyph: globeGlyph },
];

for (const b of badges) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${b.caption}">
  <circle cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="${RING}" stroke-opacity="0.62" stroke-width="2.4"/>
  ${b.glyph}
  <text x="${CX}" y="${H - 9}" text-anchor="middle" font-family="${MONO}" font-size="12.5" letter-spacing="1.6" fill="${CAPTION}">${b.caption}</text>
</svg>
`;
  writeFileSync(resolve(outDir, `${b.file}.svg`), svg, "utf8");
  console.log(`wrote assets/social/${b.file}.svg (${svg.length} bytes)`);
}
