/**
 * The layout of a node card, in numbers.
 *
 * The canvas lays a card out with CSS and the SVG export places the same card
 * by hand; both take their measures from here, so the two agree on where the
 * name starts, where a line breaks and — what matters to the wires — where each
 * port is. It also answers how tall a card will be before anything is drawn.
 *
 *   ┌──────┐  Name
 *   │ tile │  KIND  tech                 lamp
 *   └──────┘
 *   what it does, wrapped
 *   note, three lines at most
 *   ──────────────────────────────────────
 *   ○ port in                    port out ●
 */
import { NODE_KINDS, STATUSES } from './catalog.js';
import { shapeInset, edgeInset } from './shapes.js';
import { textWidth, wrapText, fitText } from './type.js';

export const NODE_W = 260;

export const CARD = {
  pad: 12, tile: 34, gap: 10,
  name: { size: 14, line: 18 },
  meta: { size: 9.5, line: 14, up: 2, track: .12 },
  body: { size: 11.5, line: 16, gap: 8, note: 6, noteLines: 3 },
  port: { size: 10.5, row: 22, gap: 9, foot: 6, text: 12 },
};

/** Baseline from the top of a line box, as a browser sets it (the faces' ascent and descent). */
export const baseline = (face, size, line) => {
  const [asc, desc] = face.startsWith('forma') ? [1.05, .35] : [1.025, .275];
  return (line - (asc + desc) * size) / 2 + asc * size;
};

/**
 * Status is a lamp; it gets a word only when there is something to say. Done is
 * lit, to do is not lit yet — the words would be the same on most cards of a
 * diagram, and the one that says BLOCKED would be lost among them.
 */
const QUIET = new Set(['done', 'todo']);
export const statusWord = (s) => (s && !QUIET.has(s) ? String(STATUSES[s]?.label ?? s) : '');

const portText = (p) => (p.protocol && p.protocol !== p.id ? `${p.id} ${p.protocol}` : String(p.id));
const portWidth = (p) => textWidth(portText(p), 'syntax-400', CARD.port.size) + 4;

/**
 * Ports as rows across the foot of the card: what comes in on the left, what
 * goes out on the right, two to a row when both fit. A port alone in its row
 * may be wired from either end; two sharing one keep to their own.
 */
export function portRows(ports, w = NODE_W) {
  const rows = [];
  for (const p of ports ?? []) {
    const side = p.dir === 'out' ? 'right' : 'left';
    const share = p.dir === 'both' ? null : rows.find((r) => !r.both && !r[side] && portWidth(r.left ?? r.right) + portWidth(p) <= w - CARD.port.text * 2 - 16);
    if (share) share[side] = p; else rows.push(p.dir === 'both' ? { left: p, both: true } : { [side]: p });
  }
  return rows;
}
const portsHeight = (rows) => (rows.length ? CARD.port.gap + rows.length * CARD.port.row + CARD.port.foot : 0);
/** the middle of port row `i`, measured from the foot up: the foot is the end that never moves with the text */
const rowY = (rows, i, h, foot) => h - foot - CARD.port.foot - (rows.length - i) * CARD.port.row + CARD.port.row / 2;

/**
 * How a row stands once the wires are known: the side each port's name is on,
 * and its sockets, lit where a wire has landed. A port alone in its row moves to
 * the end its wire came to, so the name is always beside the plug.
 *
 * @param {any} row  one of portRows()
 * @param {Record<string, string>} [wired]  port id → the side a wire is on: 'left' | 'right' | 'both'
 * @returns {{ port: any, side: string, sockets: [string, boolean][] }[]}
 */
export function portEnds(row, wired = {}) {
  const of = (port, home) => {
    const at = wired[port.id];
    if (row.left && row.right) return { port, side: home, sockets: [[home, !!at]] };
    if (row.both || at === 'both') return { port, side: 'left', sockets: [['left', at === 'left' || at === 'both'], ['right', at === 'right' || at === 'both']] };
    return { port, side: at ?? home, sockets: [[at ?? home, !!at]] };
  };
  return [row.left && of(row.left, 'left'), row.right && of(row.right, 'right')].filter(Boolean);
}

/** Where a port is on its card: the height of its socket, and the sides a wire may take. */
export function portSpot(n, portId, w, h) {
  const rows = portRows(n.ports, w);
  const i = rows.findIndex((r) => r.left?.id === portId || r.right?.id === portId);
  if (i < 0) return null;
  const row = rows[i], shape = shapeOf(n);
  const y = rowY(rows, i, h, shapeInset(shape)[2]);
  const p = row.left?.id === portId ? row.left : row.right;
  const paired = row.left && row.right;
  const home = p.dir === 'out' ? 'right' : 'left';
  return { y, home, sides: paired ? [home] : ['left', 'right'], inset: edgeInset(shape, 'left', w, h, y) };
}
/** how much of a card's foot its ports take: a wire with no port keeps to the part above it */
export const portsFoot = (n, w = NODE_W) => { const rows = portRows(n.ports, w); return rows.length ? portsHeight(rows) + shapeInset(shapeOf(n))[2] : 0; };

export const shapeOf = (n) => (n.master ? 'stack' : NODE_KINDS[n.kind]?.shape ?? 'rect');

/** "4 nodes · 2 frames", or "empty": what a folded group stands for */
export const insideOf = (m) => [[m.nodes, 'node'], [m.frames, 'frame']].filter(([n]) => n).map(([n, w]) => `${n} ${w}${n > 1 ? 's' : ''}`).join(' · ') || 'empty';

/** Every line and part of a card, placed. `h` is given when the canvas has measured one. */
export function cardLayout(n, w = NODE_W, h) {
  const { pad, tile, gap, name, meta, body } = CARD;
  const shape = shapeOf(n), [it, ir, ib, il] = shapeInset(shape);
  const x0 = pad + il, x1 = w - pad - ir, tx = x0 + tile + gap;
  let y = pad + it;
  const names = wrapText(n.label ?? n.id, 'forma-600', name.size, x1 - tx);
  const head = { tile: { x: x0, y, s: tile }, name: { x: tx, y, lines: names } };
  const metaY = y + names.length * name.line + meta.up;
  y = Math.max(y + tile, metaY + meta.line);

  const kind = n.master ? 'GROUP' : String(NODE_KINDS[n.kind]?.label ?? n.kind ?? '').toUpperCase();
  const says = n.master ? insideOf(n.master) : n.tech;
  const word = statusWord(n.status).toUpperCase();
  const lamp = n.status ? 6 : 0;
  const right = lamp ? lamp + (word ? textWidth(word, 'syntax-600', meta.size, .08) + 5 : 0) + 8 : 0;
  const techX = tx + textWidth(kind, 'syntax-600', meta.size, meta.track) + 6;
  const tech = says ? fitText(says, 'syntax-400', meta.size + .5, x1 - right - techX) : '';

  const wide = x1 - x0 - 2;
  let sub = null, note = null;
  if (n.sublabel) { const lines = wrapText(n.sublabel, 'forma-400', body.size, wide); y += body.gap; sub = { x: x0 + 1, y, lines }; y += lines.length * body.line; }
  if (n.note && !n.master) {
    let lines = wrapText(n.note, 'forma-400', body.size, wide);
    if (lines.length > body.noteLines) { lines = lines.slice(0, body.noteLines); lines[2] = fitText(`${lines[2]} …………`, 'forma-400', body.size, wide).replace(/[\s…]*$/, '…'); }
    y += sub ? body.note : body.gap; note = { x: x0 + 1, y, lines }; y += lines.length * body.line;
  }
  // a folded group shows what it holds: each kind's glyph, and how many
  let kinds = null;
  if (n.master?.kinds?.length) {
    let x = x0 + 1; const items = [];
    for (const k of n.master.kinds) {
      const wide = 16 + (k.n > 1 ? 4 + textWidth(k.n, 'syntax-400', meta.size + .5) : 0);
      if (x + wide > x1 - 24 && items.length < n.master.kinds.length - 1) { items.push({ more: n.master.kinds.length - items.length, x }); break; }
      items.push({ ...k, x }); x += wide + 11;
    }
    y += body.gap; kinds = { y, items }; y += 16;
  }
  const rows = portRows(n.ports, w);
  const H = h ?? Math.round(y + (rows.length ? portsHeight(rows) : pad) + ib);
  // a row's height, how far in the outline is there, and where a name starts at either end of it
  const ports = rows.map((r, i) => { const y = rowY(rows, i, H, ib), inset = edgeInset(shape, 'left', w, H, y); return { ...r, y, inset, text: [Math.max(inset + CARD.port.text, x0 + 1), Math.min(w - inset - CARD.port.text, x1 - 1)] }; });
  return {
    w, h: H, shape, x0, x1, ...head,
    meta: { x: tx, y: metaY, kind, techX, tech, word, lamp: lamp > 0 },
    sub, note, kinds, ports, rule: rows.length ? ports[0].y - CARD.port.row / 2 - 1 : null,
  };
}

/** How tall a card is, before anything is drawn. */
export const estimateHeight = (n) => cardLayout(n).h;

/**
 * The same card seen from afar, where its small print cannot be read: the glyph
 * and the name, the name as large as the card has room for.
 */
export function cardFromAfar(n, w = NODE_W, h = estimateHeight(n)) {
  const [it, ir, ib, il] = shapeInset(shapeOf(n)), label = String(n.label ?? n.id), words = label.match(/[^\s-]*-+|[^\s-]+/g) ?? [];
  const x0 = il + 12, x1 = w - ir - 12 - (n.status ? 14 : 0), top = it + 6, room = h - ib - 6 - top;
  const s = Math.min(46, Math.round(room * .8)), x = x0 + s + 11;
  const line = (size) => Math.round(size * 1.15), set = (size) => wrapText(label, 'forma-600', size, x1 - x);
  // whole words, on as many lines as there is height for
  const size = [30, 28, 26, 24, 22, 20, 18, 16].find((v) => set(v).length * line(v) <= room && words.every((word) => textWidth(word, 'forma-600', v) <= x1 - x)) ?? 14;
  const lines = set(size);
  return { tile: { x: x0, y: top + (room - s) / 2, s }, name: { x, y: top + (room - lines.length * line(size)) / 2, size, line: line(size), lines } };
}
