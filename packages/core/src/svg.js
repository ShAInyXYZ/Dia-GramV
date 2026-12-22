/**
 * Render a diagram as a standalone SVG — for a README, a docs page, a PR.
 *
 * Self-contained on purpose: no external fonts, no images, no scripts, and it
 * paints its own background so it reads the same on a light or a dark page.
 * The box is cropped to the content, so it drops into a document without a
 * margin of empty canvas around it.
 *
 * It draws from the model rather than scraping the live DOM: the same input
 * gives the same file every time, which is what makes it reviewable in a diff.
 * The card, its outline and the wires come from the modules the canvas uses, so
 * this is the picture on screen and not one like it.
 */
import { normalize } from './model.js';
import { arrange } from './layout.js';
import { NODE_KINDS } from './catalog.js';
import { shapePath, shapeMarks, edgeInset } from './shapes.js';
import { glyphOf } from './glyphs.js';
import { CARD, NODE_W, baseline, cardLayout, estimateHeight, portEnds } from './card.js';
import { EDGE_STYLE, layWires } from './wires.js';
import { textWidth } from './type.js';

// NeuronKit's palettes, as the values a standalone file needs: an SVG pasted
// into a README cannot read the kit's CSS variables, so the tokens the viewer
// draws with are written out here. Same faces, same lit edge, same ink ladder.
export const PALETTE = {
  dark: {
    bg: '#161616', text: '#FAFAFA', soft: '#DCDCDE', muted: '#A1A1AA', wire: '#71717A', faint: '#52525B', line: '#2E2E2E', line2: '#3D3D3D',
    face: ['#262626', '#212121'], edge: ['#333333', '#292929'], well: ['#171717', '#1C1C1C'], wellEdge: ['#0C0C0C', '#2E2E2E'], shell: ['#303030', '#1E1E1E'], shellEdge: ['#414141', '#292929'],
    frame: .22, shadow: .32, port: '#8A8F98', off: '#3A3A3A',
    ink: { client: '#6F9CEF', compute: '#D99A6C', iface: '#52C4BF', code: '#C58BE3', adapter: '#E36A9E', store: '#E4C36A', broker: '#F0736C', external: '#A1A1AA', infra: '#A1A1AA' },
    tone: { neutral: '#52525B', amber: '#D99A6C', cyan: '#52C4BF', violet: '#C58BE3', green: '#7DCB8F', rose: '#E36A9E' },
    lamp: { ok: '#4BB894', warn: '#CF9F2E', crit: '#E6533F', info: '#5AA0D6', busy: '#5AA0D6' },
  },
  light: {
    bg: '#EDEDED', text: '#161616', soft: '#26262A', muted: '#4B4B52', wire: '#6E6E76', faint: '#A6A6AD', line: '#DCDCDC', line2: '#CACACA',
    face: ['#FFFFFF', '#F4F4F4'], edge: ['#E4E4E4', '#CDCDCD'], well: ['#E9E9E9', '#F2F2F2'], wellEdge: ['#C4C4C4', '#FFFFFF'], shell: ['#FFFFFF', '#EAEAEA'], shellEdge: ['#DADADA', '#BDBDBD'],
    frame: .05, shadow: .1, port: '#6E6E76', off: '#C9C9C9',
    ink: { client: '#3A62B0', compute: '#8F5426', iface: '#1B6F6B', code: '#7B459A', adapter: '#A3325F', store: '#7A5F12', broker: '#A83E38', external: '#4B4B52', infra: '#4B4B52' },
    tone: { neutral: '#A6A6AD', amber: '#C27B45', cyan: '#2F9F9A', violet: '#A164C4', green: '#4FA463', rose: '#C94C80' },
    lamp: { ok: '#23946E', warn: '#B0800E', crit: '#D13F2B', info: '#2F7FC2', busy: '#2F7FC2' },
  },
};
export const STATUS_TONE = { todo: 'idle', wip: 'busy', done: 'ok', blocked: 'warn', failed: 'crit', update: 'info' };
/** How an edge kind is drawn, on the canvas and here. */
export const WIRE_DASH = { sync: '', async: '7 5', data: '2 4', deploy: '12 6', control: '8 4 2 4', import: '' };
export const WIRE_WIDTH = { data: 2, import: 1 };
const SANS = "'Neuron Forma', Poppins, 'Segoe UI', system-ui, -apple-system, sans-serif";
const MONO = "'Neuron Syntax', 'IBM Plex Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
const FACE = { 'forma-400': [SANS, 400], 'forma-600': [SANS, 600], 'syntax-400': [MONO, 400], 'syntax-600': [MONO, 600] };

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n2 = (v) => Math.round(v * 100) / 100;

/**
 * One line of text, `y` its baseline. It carries the width it was laid out for,
 * so on a machine without the kit's fonts it is set in another face and still
 * ends where it should.
 */
function type(x, y, text, face, size, fill, { track = 0, anchor } = {}) {
  const [family, weight] = FACE[face], w = textWidth(text, face, size, track);
  if (!text) return '';
  return `<text x="${n2(x)}" y="${n2(y)}"${anchor ? ` text-anchor="${anchor}"` : ''}${family === SANS ? '' : ` font-family="${MONO}"`} font-size="${size}"${weight === 400 ? '' : ` font-weight="${weight}"`}${track ? ` letter-spacing="${n2(track * size)}"` : ''} textLength="${n2(w)}" lengthAdjust="spacingAndGlyphs" fill="${fill}">${esc(text)}</text>`;
}

/**
 * @param rawDoc  a DGV document; nodes may carry `master` (a folded frame)
 * @param opts    { padding, background, measured, labels, edgeStyle, colorBy, theme: 'dark' | 'light' }
 */
export function toSVG(rawDoc, opts = {}) {
  const P = PALETTE[opts.theme] ?? PALETTE.dark;
  const { padding = 32, background = P.bg, measured = {}, labels = true } = opts;
  // The canvas draws wires in the style the document records; an export that
  // ignored it would not be a picture of what is on screen.
  const style = opts.edgeStyle ?? rawDoc?.meta?.edgeStyle ?? EDGE_STYLE;
  const colorBy = opts.colorBy ?? rawDoc?.meta?.colorBy ?? 'kind';
  // A document written by hand may not say where things go: place what is
  // missing without moving what has a place, so a saved layout is untouched.
  const raw = normalize(rawDoc);
  const bare = raw.nodes.some((n) => !n.position) || raw.frames.some((f) => !f.position || !f.size);
  const d = bare ? normalize(arrange(raw)) : raw;
  const frameById = new Map(d.frames.map((f) => [f.id, f]));

  const at = (x) => x.position ?? { x: 0, y: 0 };
  const cards = d.nodes.map((n) => ({ id: n.id, node: n, ...at(n), w: measured[n.id]?.w ?? n.size?.width ?? NODE_W, h: measured[n.id]?.h ?? (n.master && n.size?.height) ?? estimateHeight(n) }));
  const rooms = d.frames.map((f) => ({ f, x: at(f).x, y: at(f).y, w: f.size?.width ?? 360, h: f.size?.height ?? 200 }));

  // ---- crop to the content ---------------------------------------------
  const rects = [...rooms, ...cards];
  const minX = rects.length ? Math.min(...rects.map((r) => r.x)) : 0;
  const minY = rects.length ? Math.min(...rects.map((r) => r.y)) : 0;
  const maxX = rects.length ? Math.max(...rects.map((r) => r.x + r.w)) : 200;
  const maxY = rects.length ? Math.max(...rects.map((r) => r.y + r.h)) : 120;
  const cw = Math.round(maxX - minX + padding * 2), ch = Math.round(maxY - minY + padding * 2);
  for (const r of rects) { r.x += padding - minX; r.y += padding - minY; }

  // ---- wires first: one that swings wide of the cards, or its label, widens the picture ---
  const keep = rooms.map(({ f, x, y }) => frameTitle(f, x, y));
  const { wires, sockets } = layWires({ nodes: cards, edges: d.edges, keep, style });
  const reach = [...wires.values()].flatMap((w) => [...w.along, ...(labels && w.label ? [w.label, { x: w.label.x + w.label.w, y: w.label.y + w.label.h }] : [])]);
  const past = (k) => reach.map((p) => p[k]), room = padding / 2;
  const x0 = Math.floor(Math.min(0, ...past('x').map((v) => v - room))), y0 = Math.floor(Math.min(0, ...past('y').map((v) => v - room)));
  const W = Math.ceil(Math.max(cw, ...past('x').map((v) => v + room))) - x0, H = Math.ceil(Math.max(ch, ...past('y').map((v) => v + room))) - y0;

  const grad = (id, [a, b]) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${x0} ${y0} ${W} ${H}" font-family="${SANS}">`,
    `<title>${esc(d.meta.title ?? 'diagram')}</title>`,
    `<rect class="bg" fill="${background}"${x0 || y0 ? ` x="${x0}" y="${y0}"` : ''} width="${W}" height="${H}"/>`,
    `<defs>${grad('face', P.face)}${grad('edge', P.edge)}${grad('well', P.well)}${grad('well-edge', P.wellEdge)}${grad('shell', P.shell)}${grad('shell-edge', P.shellEdge)}<filter id="lift" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="5" stdDeviation="4.5" flood-color="#000" flood-opacity="${P.shadow}"/></filter></defs>`,
  ];

  // ---- frames, deepest last so a child sits on its parent ---------------
  const depth = (f) => { let n = 0, p = f.parent, seen = new Set([f.id]); while (p && frameById.has(p) && !seen.has(p)) { seen.add(p); p = frameById.get(p).parent; n++; } return n; };
  for (const { f, x, y, w, h } of [...rooms].sort((a, b) => depth(a.f) - depth(b.f))) {
    out.push(`<g data-frame="${esc(f.id)}">`);
    out.push(`<rect x="${n2(x + .5)}" y="${n2(y + .5)}" width="${n2(w - 1)}" height="${n2(h - 1)}" rx="14" fill="#000" fill-opacity="${P.frame}" stroke="${P.line}" stroke-width="1"/>`);
    // the name is printed inside the top edge, after the frame's tone lamp
    out.push(`<rect x="${n2(x + 16)}" y="${n2(y + 18)}" width="6" height="6" rx="1.5" fill="${P.tone[f.tone] ?? P.tone.neutral}"/>`);
    out.push(type(x + 31, y + 25, String(f.label ?? '').toUpperCase(), 'syntax-600', 11.5, P.muted, { track: .12 }));
    out.push('</g>');
  }

  // ---- wires, under the cards -------------------------------------------
  for (const e of d.edges) {
    const w = wires.get(e.id);
    if (!w) continue;
    const kind = e.kind ?? 'sync', stroke = kind === 'import' ? P.faint : P.wire;
    out.push(`<g data-edge="${esc(e.id)}"><path d="${w.d}" fill="none" stroke="${stroke}" stroke-width="${WIRE_WIDTH[kind] ?? 1.5}" stroke-linejoin="round"${WIRE_DASH[kind] ? ` stroke-dasharray="${WIRE_DASH[kind]}"` : ''}/><path d="${ARROW}" fill="${stroke}" transform="translate(${n2(w.tip.x)} ${n2(w.tip.y)}) rotate(${n2(w.ang)})"/></g>`);
  }

  // ---- cards -------------------------------------------------------------
  for (const c of cards) out.push(`<g data-node="${esc(c.id)}" transform="translate(${n2(c.x)} ${n2(c.y)})">`, card(c, P, colorBy, sockets.get(c.id) ?? {}), '</g>');

  // ---- labels, over everything: printed tags set into their wires ---------
  if (labels) for (const w of wires.values()) if (w.label) {
    const { x, y, w: lw, h: lh, text } = w.label;
    out.push(`<rect x="${n2(x)}" y="${n2(y)}" width="${n2(lw)}" height="${lh}" rx="3" fill="${background === 'transparent' ? P.bg : background}" stroke="${P.line}"/>`, type(x + lw / 2, y + baseline('syntax-400', 10, lh), text, 'syntax-400', 10, P.muted, { anchor: 'middle' }));
  }

  out.push('</svg>');
  return out.filter(Boolean).join('\n');
}

/** A wire's head: a small dart, pointing along +x with its tip on the origin. */
export const ARROW = 'M0,0 L-9,-4 L-7.5,0 L-9,4 Z';
/** Where a frame prints its name — the one part of a frame a label must not cover. */
export const frameTitle = (f, x, y) => ({ x: x + 12, y: y + 10, w: textWidth(String(f.label ?? '').toUpperCase(), 'syntax-600', 11.5, .12) + 24, h: 22 });

/** c over base, by the share `t` — what the viewer does with color-mix() for a ring */
function mix(c, base, t) {
  const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const [a, b] = [h(c), h(base)];
  return '#' + a.map((v, i) => Math.round(v * t + b[i] * (1 - t)).toString(16).padStart(2, '0')).join('');
}
const glyph = (kind, x, y, s, ink, width = 1.7) => `<path d="${glyphOf(kind)}" transform="translate(${n2(x)} ${n2(y)}) scale(${n2(s / 24)})" fill="none" stroke="${ink}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** One card, drawn at its own origin. */
function card({ node: n, w, h }, P, colorBy, wired) {
  const L = cardLayout(n, w, h), g = [];
  const role = NODE_KINDS[n.kind]?.role;
  const tone = n.status ? STATUS_TONE[n.status] ?? 'idle' : null;
  const byStatus = colorBy === 'status';
  // the edge is the kit's lit metal; in "colour by status" a tone that is not simply done or not started rings the face
  const ring = byStatus && L.meta.word ? mix(P.lamp[tone] ?? P.faint, P.edge[1], .7) : null;
  const ink = n.master ? P.tone[n.master.tone] ?? P.tone.neutral : byStatus ? P.muted : P.ink[role] ?? P.muted;
  const outline = shapePath(L.shape, w, h);

  if (n.master) for (const by of [10, 5]) g.push(`<path d="${outline}" transform="translate(${by} ${by})" fill="${P.bg}" stroke="${P.line}"/>`);
  g.push(L.shape === 'dashed'
    ? `<path d="${outline}" fill="${P.bg}" stroke="${ring ?? P.faint}" stroke-width="1.25" stroke-dasharray="5 4"/>`
    : `<path d="${outline}" fill="url(#face)" stroke="${ring ?? 'url(#edge)'}" stroke-width="${ring ? 1.6 : 1.25}" filter="url(#lift)"/>`);
  for (const m of shapeMarks(L.shape, w, h)) g.push(m.t === 'ink' ? `<path d="${m.d}" fill="${P.faint}"/>` : m.t === 'cut' ? `<path d="${m.d}" fill="${P.bg}" stroke="${P.line2}" stroke-width=".75"/>` : `<path d="${m.d}" fill="none" stroke="${m.t === 'line' ? ring ?? P.line2 : P.line}" stroke-width="${m.t === 'line' ? 1.25 : 1}"/>`);

  // the tile: a small lit window with the kind's glyph in it
  const { tile, name, meta } = L;
  g.push(`<path d="${shapePath('tile', tile.s, tile.s)}" transform="translate(${tile.x} ${tile.y})" fill="url(#well)" stroke="url(#well-edge)"/>`, glyph(n.master ? 'master' : n.kind, tile.x + 7, tile.y + 7, 20, ink));

  name.lines.forEach((line, i) => g.push(type(name.x, name.y + i * CARD.name.line + baseline('forma-600', CARD.name.size, CARD.name.line), line, 'forma-600', CARD.name.size, P.text)));
  const my = meta.y + baseline('syntax-600', CARD.meta.size, CARD.meta.line);
  g.push(type(name.x, my, meta.kind, 'syntax-600', CARD.meta.size, n.master ? P.muted : ink, { track: CARD.meta.track }), type(meta.techX, my, meta.tech, 'syntax-400', CARD.meta.size + .5, P.muted));
  if (meta.lamp) {
    const x = L.x1 - 2 - (meta.word ? textWidth(meta.word, 'syntax-600', CARD.meta.size, .08) + 5 : 0);
    if (meta.word) g.push(type(L.x1 - 2, my, meta.word, 'syntax-600', CARD.meta.size, P.muted, { track: .08, anchor: 'end' }));
    g.push(tone === 'idle' ? `<rect x="${n2(x - 5.4)}" y="${n2(meta.y + 4.6)}" width="4.8" height="4.8" rx="1.2" fill="none" stroke="${P.port}" stroke-width="1.2"/>` : `<rect x="${n2(x - 6)}" y="${n2(meta.y + 4)}" width="6" height="6" rx="1.5" fill="${P.lamp[tone]}"/>`);
  }
  for (const part of [L.sub, L.note]) part?.lines.forEach((line, i) => g.push(type(part.x, part.y + i * CARD.body.line + baseline('forma-400', CARD.body.size, CARD.body.line), line, 'forma-400', CARD.body.size, P.muted)));
  for (const k of L.kinds?.items ?? []) {
    if (k.more) { g.push(type(k.x, L.kinds.y + 11.5, `+${k.more}`, 'syntax-400', 10, P.muted)); continue; }
    g.push(glyph(k.kind, k.x, L.kinds.y, 16, P.ink[NODE_KINDS[k.kind]?.role] ?? P.muted, 1.9));
    if (k.n > 1) g.push(type(k.x + 20, L.kinds.y + 11.5, String(k.n), 'syntax-400', 10, P.muted));
  }

  if (L.ports.length) {
    const side = edgeInset(L.shape, 'left', w, h, L.rule);
    g.push(`<path d="M${n2(side)},${n2(L.rule)} H${n2(w - side)}" stroke="${P.line}"/>`);
    for (const row of L.ports) for (const { port, side, sockets } of portEnds(row, wired)) {
      const base = row.y - CARD.port.row / 2 + baseline('syntax-400', CARD.port.size, CARD.port.row);
      const more = port.protocol && port.protocol !== port.id ? port.protocol : '';
      const idW = textWidth(port.id, 'syntax-400', CARD.port.size), moreW = more ? textWidth(more, 'syntax-400', CARD.port.size) + 5 : 0;
      const tx = side === 'right' ? row.text[1] - idW - moreW : row.text[0];
      g.push(type(tx, base, port.id, 'syntax-400', CARD.port.size, P.soft), type(tx + idW + 5, base, more, 'syntax-400', CARD.port.size, P.muted));
      for (const [at, lit] of sockets) {
        const cx = at === 'left' ? row.inset : w - row.inset;
        g.push(`<circle cx="${n2(cx)}" cy="${n2(row.y)}" r="5.5" fill="url(#shell)" stroke="url(#shell-edge)"/>`, lit ? `<circle cx="${n2(cx)}" cy="${n2(row.y)}" r="3" fill="${P.port}"/>` : `<circle cx="${n2(cx)}" cy="${n2(row.y)}" r="2.25" fill="none" stroke="${P.port}" stroke-width="1.5"/>`);
      }
    }
  }
  return g.filter(Boolean).join('\n');
}
