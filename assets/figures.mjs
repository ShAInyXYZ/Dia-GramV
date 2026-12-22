// Generates assets/kinds.svg and assets/how-it-fits.svg. Run: node assets/figures.mjs
// Every node kind is drawn with the catalog's own shapePath() as the viewer draws it — NeuronKit's
// machined face and lit edge, the kind in its role ink — and every wire kind with its dash. Fonts
// are embedded as subsets: an <img> SVG cannot fetch web fonts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NODE_KINDS, EDGE_KINDS } from '@dgv/core';
import { shapePath, shapeDetail } from '../packages/core/src/shapes.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const b64 = (f) => fs.readFileSync(path.join(here, 'fonts', f)).toString('base64');

const BG = '#161616', TEXT = '#FAFAFA', MUTED = '#A1A1AA', DIM = '#71717A', FAINT = '#52525B', LINE = '#2E2E2E', LINE2 = '#3D3D3D';
const ACCENT = '#79D7B5', OK = '#4bb894';
const ROLE_INK = { client: '#6f9cef', compute: '#d99a6c', iface: '#52c4bf', code: '#c58be3', adapter: '#e36a9e', store: '#e4c36a', broker: '#f0736c', external: '#8a8f98', infra: '#8a8f98' };
const MONO = "'Plex', ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
const SANS = "'Manrope', 'Segoe UI', system-ui, -apple-system, sans-serif";
const DASH = { sync: '', async: '7 5', data: '2 4', deploy: '12 6', control: '8 4 2 4', import: '' };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const defs = `
  <style>
    @font-face { font-family: 'Manrope'; src: url(data:font/woff2;base64,${b64('manrope-sub.woff2')}) format('woff2'); font-weight: 200 800; }
    @font-face { font-family: 'Plex'; src: url(data:font/woff2;base64,${b64('plexmono-sub.woff2')}) format('woff2'); font-weight: 400; }
    @font-face { font-family: 'Plex'; src: url(data:font/woff2;base64,${b64('plexmono-med-sub.woff2')}) format('woff2'); font-weight: 500; }
  </style>
  <defs>
    <linearGradient id="face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#262626"/><stop offset="1" stop-color="#212121"/></linearGradient>
    <linearGradient id="edge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#333333"/><stop offset="1" stop-color="#292929"/></linearGradient>
    <filter id="lift" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="4" stdDeviation="3.5" flood-color="#000" flood-opacity=".3"/></filter>
  </defs>`;

const label = (x, y, s, o = {}) => `<text x="${x}" y="${y}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''} font-family="${MONO}" font-size="${o.size ?? 10.5}" font-weight="${o.weight ?? 400}" letter-spacing="${o.ls ?? 0}" fill="${o.fill ?? DIM}">${esc(s)}</text>`;

/** a silhouette as the canvas draws it, with its printed kind label centred in it */
function kindCard(k, id, x, y, w, h) {
  const d = shapeDetail(k.shape, w, h);
  const top = k.shape === 'window' ? 14 : k.shape === 'cylinder' ? 6 : 0;
  return `
<g transform="translate(${x} ${y})">
  <path d="${shapePath(k.shape, w, h)}" fill="url(#face)" stroke="url(#edge)" stroke-width="1.25"${k.shape === 'dashed' ? ' stroke-dasharray="6 4"' : ''} filter="url(#lift)"/>
  ${d ? `<path d="${d}" fill="none" stroke="${LINE2}" stroke-width="1.25"/>` : ''}
  ${k.shape === 'window' ? `<line x1="0" y1="${h * .4}" x2="${w}" y2="${h * .4}" stroke="${LINE}"/><circle cx="7" cy="${h * .2}" r="1.8" fill="${FAINT}"/><circle cx="13" cy="${h * .2}" r="1.8" fill="${FAINT}" opacity=".55"/>` : ''}
  ${k.shape === 'device' ? `<rect x="${w / 2 - 16}" y="4" width="32" height="3" rx="1.5" fill="${FAINT}"/><rect x="${w / 2 - 11}" y="${h - 7}" width="22" height="2.5" rx="1.2" fill="${FAINT}" opacity=".7"/>` : ''}
  ${label(w / 2, h / 2 + 4 + top / 2, k.label.toUpperCase(), { anchor: 'middle', size: 10.5, weight: 500, ls: 1.9, fill: ROLE_INK[k.role] ?? MUTED })}
  ${label(w / 2, h + 20, id, { anchor: 'middle', size: 10.5, fill: DIM })}
</g>`;
}

// ---- kinds.svg -----------------------------------------------------------
function kinds() {
  const W = 1300, ids = Object.keys(NODE_KINDS), cols = 8, cw = 142, ch = 50, gx = 14, gy = 52, x0 = 34;
  const rows = Math.ceil(ids.length / cols);
  const nodeBlock = ids.map((id, i) => kindCard(NODE_KINDS[id], id, x0 + (i % cols) * (cw + gx), 60 + Math.floor(i / cols) * (ch + gy), cw, ch)).join('');
  const wy = 60 + rows * (ch + gy) + 20;
  const eids = Object.keys(EDGE_KINDS), ew = (W - 2 * x0) / eids.length;
  const edgeBlock = eids.map((id, i) => {
    const x = x0 + i * ew, w = ew - 40, y = wy + 40, sw = id === 'import' ? 1 : id === 'data' ? 2 : 1.5, col = id === 'import' ? FAINT : '#71717A';
    return `
<g transform="translate(${x} ${y})">
  <line x1="0" y1="0" x2="${w - 9}" y2="0" stroke="${col}" stroke-width="${sw}"${DASH[id] ? ` stroke-dasharray="${DASH[id]}"` : ''}/>
  <polygon points="${w},0 ${w - 10},-4.2 ${w - 10},4.2" fill="${col}"/>
  ${label(0, 26, EDGE_KINDS[id].label, { size: 12, fill: MUTED, weight: 500 })}
  ${label(0, 42, id, { size: 10.5, fill: DIM })}
</g>`;
  }).join('');
  const H = wy + 96;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Every node kind with its shape, and every wire kind with its dash">
<!-- generated by assets/figures.mjs — do not edit by hand -->${defs}
<rect width="${W}" height="${H}" fill="${BG}"/>
${label(x0, 34, 'NODE KINDS · THE SILHOUETTE IS THE KIND', { size: 10.5, weight: 500, ls: 2.2, fill: MUTED })}
${nodeBlock}
${label(x0, wy, 'WIRE KINDS · THE LINE IS THE CONTRACT', { size: 10.5, weight: 500, ls: 2.2, fill: MUTED })}
${edgeBlock}
</svg>
`;
}

// ---- how-it-fits.svg -----------------------------------------------------
function fits() {
  const W = 1280, H = 250;
  const box = (x, y, w, h, ink, tag, title, lines, mono = false) => `
<g transform="translate(${x} ${y})">
  <rect width="${w}" height="${h}" rx="10" fill="url(#face)" stroke="url(#edge)" stroke-width="1.25" filter="url(#lift)"/>
  ${label(18, 28, tag, { size: 10.5, weight: 500, ls: 1.9, fill: ink })}
  <text x="18" y="54" font-family="${mono ? MONO : SANS}" font-size="16" font-weight="${mono ? 500 : 600}" fill="${TEXT}">${esc(title)}</text>
  ${lines.map((l, i) => `<text x="18" y="${78 + i * 19}" font-family="${SANS}" font-size="12.5" fill="${DIM}">${esc(l)}</text>`).join('')}
</g>`;
  const wire = (x1, x2, y, text, dotted) => {
    const dir = x2 > x1 ? 1 : -1, col = dotted ? OK : '#71717A', tw = text.length * 6.3 + 16;
    return `
<line x1="${x1}" y1="${y}" x2="${x2 - dir * 9}" y2="${y}" stroke="${col}" stroke-width="${dotted ? 2 : 1.5}"${dotted ? ' stroke-dasharray="2 4"' : ''}/>
<polygon points="0,0 -9,-4.2 -9,4.2" fill="${col}" transform="translate(${x2} ${y}) rotate(${dir > 0 ? 0 : 180})"/>
<rect x="${(x1 + x2) / 2 - tw / 2}" y="${y - 9}" width="${tw}" height="18" rx="2" fill="${BG}" stroke="${LINE}"/>
${label((x1 + x2) / 2, y + 3.5, text, { anchor: 'middle', size: 10.5, fill: MUTED })}`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="The agent reaches the file through MCP; you reach it through the viewer; nothing else holds state">
<!-- generated by assets/figures.mjs — do not edit by hand -->${defs}
<rect width="${W}" height="${H}" fill="${BG}"/>
${box(50, 78, 210, 92, ROLE_INK.code, 'YOUR AGENT', 'Claude Code', ['via the dgv MCP server'])}
${box(1020, 78, 210, 92, ROLE_INK.client, 'YOU', 'Browser', ['viewer on :7710'])}
${box(480, 56, 320, 136, ROLE_INK.compute, 'THE FILE · IN YOUR REPO', 'dgv/<name>.dgv.json', ['frames · nodes with kinds and ports', 'edges with kinds, protocols, target ports'], true)}
${wire(260, 480, 108, 'apply · read · layout · export', false)}
${wire(480, 260, 140, 'lint report on every write', true)}
${wire(1020, 800, 108, 'edit · drag · Ctrl+S', false)}
${wire(800, 1020, 140, 'reloads when the file changes', true)}
${label(640, 226, 'both sides read and write the same file · nothing else holds state', { anchor: 'middle', size: 11, ls: 1, fill: DIM })}
</svg>
`;
}

fs.writeFileSync(path.join(here, 'kinds.svg'), kinds());
fs.writeFileSync(path.join(here, 'how-it-fits.svg'), fits());
console.log('kinds.svg, how-it-fits.svg');
