// Generates assets/banner.svg. Run: node assets/banner.mjs
// The cards are the real catalog shapes (core/shapes.js) drawn as the viewer draws
// them — NeuronKit's machined face and lit edge, the kind in its role ink, a lamp
// for the build status; the red wire is a real diagnostic (kind/store-initiates).
// Fonts are embedded as subsets so GitHub renders them — an <img> SVG cannot fetch web fonts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NODE_KINDS } from '@dgv/core';
import { shapePath, shapeDetail } from '../packages/core/src/shapes.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const b64 = (f) => fs.readFileSync(path.join(here, 'fonts', f)).toString('base64');

const W = 1280, H = 300;
const BG = '#161616', TEXT = '#FAFAFA', MUTED = '#A1A1AA', DIM = '#71717A', HAIR = '#3D3D3D';
const ACCENT = '#79D7B5';          // Mint — the one accent in the whole banner
const RED = '#e6533f';
const ROLE_INK = { client: '#6f9cef', iface: '#52c4bf', store: '#e4c36a' };
const LAMP = { ok: '#4bb894', busy: '#5aa0d6', idle: '#52525B' };
const MONO = "'Plex', ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
const SANS = "'Manrope', Inter, ui-sans-serif, -apple-system, 'Segoe UI', sans-serif";

// ---- geometry: one row of three cards, centred in the band between the corner captions
const CW = 150, CH = 64, GAP = 56, ROW_Y = 84;
const cards = [
  { kind: 'ui', label: 'Panel', status: 'DONE', tone: 'ok' },
  { kind: 'api', label: 'HTTP API', status: 'WIP', tone: 'busy' },
  { kind: 'db', label: 'Postgres', status: 'TODO', tone: 'idle' },
];
const DIAG_W = CW * 3 + GAP * 2;                      // 558
const TITLE_W = 500, COL_GAP = 84;
const MARGIN = Math.round((W - (DIAG_W + COL_GAP + TITLE_W)) / 2);   // equal margins either side of the whole composition
const TX = MARGIN;                                    // title column on the left
const LEFT = TX + TITLE_W + COL_GAP;                  // diagram on the right

function card(i) {
  const c = cards[i], k = NODE_KINDS[c.kind];
  const x = LEFT + i * (CW + GAP), y = ROW_Y;
  const detail = shapeDetail?.(k.shape, CW, CH) ?? '';
  const padTop = k.shape === 'window' ? 33 : k.shape === 'cylinder' ? 25 : 19;
  const ink = ROLE_INK[k.role] ?? MUTED;
  return `
  <g transform="translate(${x},${y})">
    <path d="${shapePath(k.shape, CW, CH)}" fill="url(#face)" stroke="url(#edge)" stroke-width="1.25" filter="url(#lift)"/>
    ${k.shape === 'window' ? `<line x1="0" y1="20" x2="${CW}" y2="20" stroke="#2E2E2E"/><circle cx="11" cy="10" r="2.5" fill="#52525B"/><circle cx="20" cy="10" r="2.5" fill="#52525B" opacity=".55"/>` : detail ? `<path d="${detail}" fill="none" stroke="${HAIR}" stroke-width="1.25"/>` : ''}
    <text x="16" y="${padTop + (k.shape === 'window' ? 4 : 0)}" font-family="${MONO}" font-weight="500" font-size="10" letter-spacing="1.8" fill="${ink}">${k.label.toUpperCase()}</text>
    <rect x="${CW - 16 - c.status.length * 6.4 - 11}" y="${padTop + (k.shape === 'window' ? 4 : 0) - 6}" width="5" height="5" rx="1" fill="${LAMP[c.tone]}"/>
    <text x="${CW - 16}" y="${padTop + (k.shape === 'window' ? 4 : 0)}" text-anchor="end" font-family="${MONO}" font-weight="500" font-size="10" letter-spacing=".8" fill="${MUTED}">${c.status}</text>
    <text x="16" y="${padTop + (k.shape === 'window' ? 4 : 0) + 20}" font-family="${SANS}" font-weight="600" font-size="15" fill="${TEXT}">${c.label}</text>
  </g>`;
}
const mid = ROW_Y + CH / 2;
const wire = (i, label) => {
  const x1 = LEFT + i * (CW + GAP) + CW, x2 = x1 + GAP;
  return `
  <line x1="${x1 + 2}" y1="${mid}" x2="${x2 - 10}" y2="${mid}" stroke="${HAIR}" stroke-width="1.5"/>
  <polygon points="${x2 - 2},${mid} ${x2 - 11},${mid - 4} ${x2 - 11},${mid + 4}" fill="${HAIR}"/>
  <text x="${(x1 + x2) / 2}" y="${mid - 9}" text-anchor="middle" font-family="${MONO}" font-size="11" fill="${DIM}">${label}</text>`;
};
// the caught wire: the database calling back into the API — routed below the row, orthogonal, red
const apiX = LEFT + (CW + GAP), dbX = LEFT + 2 * (CW + GAP);
const ax = apiX + CW / 2, dx = dbX + CW / 2, by = ROW_Y + CH + 40;
const caught = `
  <path d="M${dx},${ROW_Y + CH + 1} V${by - 10} Q${dx},${by} ${dx - 10},${by} H${ax + 10} Q${ax},${by} ${ax},${by - 10} V${ROW_Y + CH + 12}" fill="none" stroke="${RED}" stroke-width="1.8" stroke-linejoin="round"/>
  <polygon points="${ax},${ROW_Y + CH + 2} ${ax - 4.5},${ROW_Y + CH + 12} ${ax + 4.5},${ROW_Y + CH + 12}" fill="${RED}"/>
  <circle cx="${(ax + dx) / 2}" cy="${by}" r="10" fill="${BG}" stroke="${RED}" stroke-width="1.6"/>
  <text x="${(ax + dx) / 2}" y="${by + 4.5}" text-anchor="middle" font-family="${MONO}" font-weight="500" font-size="13" fill="${RED}">!</text>
  <text x="${(ax + dx) / 2}" y="${by + 30}" text-anchor="middle" font-family="${MONO}" font-size="12" fill="${RED}">kind/store-initiates</text>`;

// ---- mark + wordmark, vertically centred on the same band as the diagram
const CY = 154;                                        // band centre
const D_PATH = 'M5.8 3.2H12.2C17.3 3.2 21 6.9 21 12C21 17.1 17.3 20.8 12.2 20.8H5.8C4.29 20.8 3.2 19.71 3.2 18.2V5.8C3.2 4.29 4.29 3.2 5.8 3.2Z';
const mark = (x, y, s) => `
  <g transform="translate(${x},${y}) scale(${s / 24})">
    <path d="${D_PATH}" fill="${ACCENT}" mask="url(#cut)"/>
  </g>`;
const MS = 72;
const title = `
  ${mark(TX - 6, CY - 26 - 26 - MS / 2, MS)}
  <text x="${TX + MS + 8}" y="${CY - 26}" font-family="${SANS}" font-weight="800" font-size="72" letter-spacing="-2" fill="${TEXT}">Dia<tspan fill="${ACCENT}">-</tspan>GramV</text>
  <text x="${TX}" y="${CY + 22}" font-family="${SANS}" font-weight="500" font-size="21" fill="${MUTED}">Plan the architecture before you write the code.</text>
  <text x="${TX}" y="${CY + 52}" font-family="${MONO}" font-size="13" letter-spacing=".6" fill="${DIM}">typed nodes · ports on edges · lint that tells you the fix</text>`;

const corners = `
  <text x="34" y="46" font-family="${MONO}" font-size="13" letter-spacing="1.2" fill="${DIM}">MCP · Svelte Flow · dagre</text>
  <text x="${W - 34}" y="46" text-anchor="end" font-family="${MONO}" font-weight="500" font-size="13" letter-spacing="1.4" fill="${ACCENT}">dgv/&lt;name&gt;.dgv.json</text>
  <text x="34" y="274" font-family="${MONO}" font-size="13" letter-spacing="1.2" fill="${DIM}">MIT · Node 20.19+ · local only</text>
  <text x="${W - 34}" y="274" text-anchor="end" font-family="${MONO}" font-size="13" letter-spacing="1.2" fill="${DIM}">No accounts · No cloud · No telemetry</text>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <!-- generated by assets/banner.mjs — do not edit by hand -->
  <style>
    @font-face { font-family: 'Manrope'; src: url(data:font/woff2;base64,${b64('manrope-sub.woff2')}) format('woff2'); font-weight: 200 800; }
    @font-face { font-family: 'Plex'; src: url(data:font/woff2;base64,${b64('plexmono-sub.woff2')}) format('woff2'); font-weight: 400; }
    @font-face { font-family: 'Plex'; src: url(data:font/woff2;base64,${b64('plexmono-med-sub.woff2')}) format('woff2'); font-weight: 500; }
  </style>
  <defs>
    <linearGradient id="face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#262626"/><stop offset="1" stop-color="#212121"/></linearGradient>
    <linearGradient id="edge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#333333"/><stop offset="1" stop-color="#292929"/></linearGradient>
    <filter id="lift" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="5" stdDeviation="4.5" flood-color="#000" flood-opacity=".32"/></filter>
    <mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="#fff"/><g fill="#000"><rect x="5.8" y="5.5" width="4.4" height="4.4" rx="1.3"/><rect x="13.8" y="5.5" width="4.4" height="4.4" rx="1.3"/><circle cx="12" cy="16.3" r="2.3"/></g><path d="M8 9.9V11.5L12 15.5L16 11.5V9.9" fill="none" stroke="#000" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></mask>
  </defs>
  <rect width="${W}" height="${H}" fill="${BG}"/>
  ${corners}
  ${cards.map((_, i) => card(i)).join('')}
  ${wire(0, 'http')}${wire(1, 'sql')}
  ${caught}
  ${title}
</svg>
`;
fs.writeFileSync(path.join(here, 'banner.svg'), svg);
console.log(`banner.svg ${(svg.length / 1024).toFixed(0)} kB`);
