// Builds assets/stack-timeline.svg — vertical timeline of the tech stack (ringed icon badges on a dotted red spine).
// No dependencies. Run: node scripts/make-stack-timeline.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const outFile = resolve(dirname(fileURLToPath(import.meta.url)), "..", "assets/stack-timeline.svg");

const W = 472, H = 318;
const CX = 44, R = 14;
const TOP = 42, STEP = 46;
const TX = CX + R + 16;
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const ACCENT = "#ff3b30";
const WARM = "#f3a89c";
const FG = "#f0f6fc";
const MUTED = "#8b949e";
const BG = "#0d1117";

// gear: small line icons drawn around (0,0)
const icons = {
  code: (c) => `<path d="M -6.5 -4.5 L -11 0 L -6.5 4.5"/><path d="M 6.5 -4.5 L 11 0 L 6.5 4.5"/><path d="M 2.5 -6 L -2.5 6"/>`,
  db: (c) => `<ellipse cx="0" cy="-5" rx="7.5" ry="2.6"/><path d="M -7.5 -5 V 5.2 C -7.5 8.1 7.5 8.1 7.5 5.2 V -5"/><path d="M -7.5 0.1 C -7.5 3 7.5 3 7.5 0.1"/>`,
  phone: (c) => `<rect x="-5.5" y="-8.5" width="11" height="17" rx="2"/><line x1="-1.6" y1="5.6" x2="1.6" y2="5.6"/>`,
  braces: (c) => `<path d="M -2 -8 C -5 -8 -5 -6 -5 -4 L -5 -2 C -5 -0.8 -6 -0.4 -7.5 0 C -6 0.4 -5 0.8 -5 2 L -5 4 C -5 6 -5 8 -2 8"/><path d="M 2 -8 C 5 -8 5 -6 5 -4 L 5 -2 C 5 -0.8 6 -0.4 7.5 0 C 6 0.4 5 0.8 5 2 L 5 4 C 5 6 5 8 2 8"/>`,
  term: (c) => `<path d="M -7 -4.5 L -2.5 0 L -7 4.5"/><line x1="-0.5" y1="4.5" x2="7" y2="4.5"/>`,
  window: (c) => `<rect x="-8" y="-6.5" width="16" height="13" rx="2"/><line x1="-8" y1="-2.3" x2="8" y2="-2.3"/><circle cx="-4.9" cy="-4.5" r="0.95" fill="${c}" stroke="none"/><circle cx="-1.8" cy="-4.5" r="0.95" fill="${c}" stroke="none"/>`,
};

const stack = [
  { title: "PHP", sub: "server-rendered pages & APIs", icon: "code", accent: true },
  { title: "MySQL", sub: "schemas, queries, phpMyAdmin", icon: "db" },
  { title: "Flutter", sub: "mobile apps with Firebase", icon: "phone" },
  { title: "TypeScript", sub: "typed front-ends", icon: "braces" },
  { title: "Python", sub: "scripts & automation", icon: "term" },
  { title: "HTML · CSS", sub: "static sites, always live", icon: "window" },
];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const yOf = (i) => TOP + i * STEP;
const first = yOf(0), last = yOf(stack.length - 1);

let nodes = "";
stack.forEach((s, i) => {
  const y = yOf(i);
  const col = s.accent ? ACCENT : WARM;
  nodes += `<g transform="translate(${CX} ${y})">` +
    `<circle r="${R}" fill="${BG}" stroke="${col}" stroke-width="2.4"/>` +
    `<g fill="none" stroke="${col}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[s.icon](col)}</g>` +
    `</g>` +
    `<text x="${TX}" y="${y - 1}" font-family="${MONO}" font-size="15.5" font-weight="700" letter-spacing="0.4" fill="${FG}">${esc(s.title)}</text>` +
    `<text x="${TX}" y="${y + 14}" font-family="${MONO}" font-size="12.5" fill="${MUTED}">${esc(s.sub)}</text>`;
});

const spineTop = first + R + 6;
const spineBot = last - R - 6;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Tech stack timeline: PHP, MySQL, Flutter, TypeScript, Python, HTML and CSS">
  <rect x="0" y="0" width="${W}" height="${H}" rx="22" fill="${BG}"/>
  <line x1="${CX}" y1="${spineTop}" x2="${CX}" y2="${spineBot}" stroke="#e0312b" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="1.8 7.2"/>
  ${nodes}
</svg>
`;

writeFileSync(outFile, svg, "utf8");
console.log(`wrote ${outFile} (${svg.length} bytes) - ${stack.length} nodes, ${W}x${H}`);
