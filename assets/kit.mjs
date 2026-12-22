// What the README's pictures share: the export's own palette, outlines and
// glyphs, and the kit's fonts as subsets. The fonts are embedded because an SVG
// shown by <img> cannot fetch any.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NODE_KINDS, PALETTE, STATUS_TONE, shapePath, shapeMarks, shapeInset, glyphOf } from '@dgv/core';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const P = PALETTE.dark;
export const ACCENT = '#79D7B5';   // Mint, the one accent
export const SANS = "'Neuron Forma', Poppins, 'Segoe UI', system-ui, -apple-system, sans-serif";
export const MONO = "'Neuron Syntax', 'IBM Plex Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** @font-face rules for the faces a picture uses: 'forma-600', 'syntax-400'… */
export const fonts = (...faces) => `<style>${faces.map((f) => {
  const [name, weight] = f.split('-');
  return `@font-face{font-family:'Neuron ${name === 'forma' ? 'Forma' : 'Syntax'}';font-weight:${weight};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(here, 'fonts', `${f}.woff2`)).toString('base64')}) format('woff2')}`;
}).join('')}</style>`;

const grad = (id, [a, b]) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
export const defs = `<defs>${grad('face', P.face)}${grad('edge', P.edge)}${grad('well', P.well)}${grad('well-edge', P.wellEdge)}<filter id="lift" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="5" stdDeviation="4.5" flood-color="#000" flood-opacity="${P.shadow}"/></filter></defs>`;

export const text = (x, y, s, { face = 'syntax-400', size = 11, fill = P.muted, track = 0, anchor } = {}) => {
  const [family, weight] = face.split('-');
  return `<text x="${x}" y="${y}"${anchor ? ` text-anchor="${anchor}"` : ''} font-family="${family === 'forma' ? SANS : MONO}" font-size="${size}" font-weight="${weight}"${track ? ` letter-spacing="${track}"` : ''} fill="${fill}">${esc(s)}</text>`;
};

/** A card at any size: the kind's outline, its glyph, a name and a line under it. */
export function plate({ kind, x, y, w, h, name, under, status, mono = false }) {
  const shape = NODE_KINDS[kind].shape, d = shapePath(shape, w, h), ink = P.ink[NODE_KINDS[kind].role] ?? P.muted;
  const marks = shapeMarks(shape, w, h).map((m) => m.t === 'ink' ? `<path d="${m.d}" fill="${P.faint}"/>` : m.t === 'cut' ? `<path d="${m.d}" fill="${P.bg}" stroke="${P.line2}" stroke-width=".75"/>` : `<path d="${m.d}" fill="none" stroke="${m.t === 'line' ? P.line2 : P.line}"/>`).join('');
  const [it, , ib] = shapeInset(shape), s = 36, cy = Math.round((it + h - ib) / 2), ty = cy - s / 2, tone = status && STATUS_TONE[status];
  return `<g transform="translate(${x} ${y})"><path d="${d}" fill="url(#face)" stroke="url(#edge)" stroke-width="1.25" filter="url(#lift)"/>${marks}
<path d="${shapePath('tile', s, s)}" transform="translate(14 ${ty})" fill="url(#well)" stroke="url(#well-edge)"/><path d="${glyphOf(kind)}" transform="translate(22 ${ty + 8}) scale(${20 / 24})" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
${text(62, cy - 2, name, { face: mono ? 'syntax-600' : 'forma-600', size: 15, fill: P.text })}${text(62, cy + 14, under, { face: 'syntax-600', size: 9.5, track: 1.1, fill: ink })}
${tone ? (tone === 'idle' ? `<rect x="${w - 20}" y="${cy + 6.6}" width="4.8" height="4.8" rx="1.2" fill="none" stroke="${P.port}" stroke-width="1.2"/>` : `<rect x="${w - 21}" y="${cy + 6}" width="6" height="6" rx="1.5" fill="${P.lamp[tone]}"/>`) : ''}</g>`;
}
export const write = (name, svg) => { fs.writeFileSync(path.join(here, name), svg); console.log(name, `${Math.round(svg.length / 1024)} kB`); };
