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
 */
import { normalize, estimateHeight, placeUnpositioned, NODE_W } from './model.js';
import { NODE_KINDS, STATUSES } from './catalog.js';
import { shapePath, shapeDetail } from './shapes.js';
import { routeOrthogonal, toBeveledPath, DIR, STUB, BEVEL } from './router.js';

// NeuronKit's dark palette, as the values a standalone file needs: an SVG
// pasted into a README cannot read the kit's CSS variables, so the tokens the
// viewer draws with are written out here. Same faces, same lit edge, same ink
// ladder — a snapshot should look like the canvas it came from.
const INK = {
  bg: '#161616', text: '#FAFAFA', muted: '#A1A1AA', dim: '#71717A', faint: '#52525B',
  line: '#2E2E2E', line2: '#3D3D3D',
  faceA: '#262626', faceB: '#212121', edgeA: '#333333', edgeB: '#292929',
  wire: '#71717A', wireImport: '#52525B',
};
// a kind's role picks one of the kit's data inks, used only on its printed label
const ROLE_INK = { client: '#6f9cef', compute: '#d99a6c', iface: '#52c4bf', code: '#c58be3', adapter: '#e36a9e', store: '#e4c36a', broker: '#f0736c', external: '#8a8f98', infra: '#52525B' };
const TONES = { neutral: '#52525B', amber: '#d99a6c', cyan: '#52c4bf', violet: '#c58be3', green: '#7dcb8f', rose: '#e36a9e' };
const LAMP = { ok: '#4bb894', warn: '#cf9f2e', crit: '#e6533f', info: '#5aa0d6', busy: '#5aa0d6', idle: '#52525B' };
const STATUS_TONE = { todo: 'idle', wip: 'busy', done: 'ok', blocked: 'warn', failed: 'crit', update: 'info' };
const SANS = "'Manrope', 'Segoe UI', system-ui, -apple-system, sans-serif";
const MONO = "'IBM Plex Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
const DASH = { async: '7 5', data: '2 4', deploy: '12 6', control: '8 4 2 4', import: '' };

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n2 = (v) => Math.round(v * 100) / 100;

/**
 * @param rawDoc  a DGV document; nodes may carry `master` (a folded frame)
 * @param opts    { padding, background, measured, labels, edgeStyle, colorBy }
 */
export function toSVG(rawDoc, opts = {}) {
  const { padding = 32, background = INK.bg, measured = {}, labels = true } = opts;
  // The canvas draws wires in the style the document records; an export that
  // ignored it would not be a picture of what is on screen.
  const style = opts.edgeStyle ?? rawDoc?.meta?.edgeStyle ?? 'floating';
  const colorBy = opts.colorBy ?? rawDoc?.meta?.colorBy ?? 'kind';
  // A document straight out of dgv_apply has no positions yet — everything
  // would stack on the origin. Place what is missing without moving anything
  // that already has a place, so an export of a saved layout is untouched.
  const raw = normalize(rawDoc);
  const bare = raw.nodes.some((n) => !n.position) || raw.frames.some((f) => !f.position || !f.size);
  const d = bare ? normalize(placeUnpositioned(raw).doc) : raw;
  const frameById = new Map(d.frames.map((f) => [f.id, f]));

  const size = (n) => (n.master
    ? { w: n.size?.width ?? NODE_W, h: n.size?.height ?? 76 }
    : { w: measured[n.id]?.w ?? NODE_W, h: measured[n.id]?.h ?? estimateHeight(n) });
  const at = (x) => x.position ?? { x: 0, y: 0 };
  const boxes = new Map(d.nodes.map((n) => [n.id, { ...at(n), ...size(n) }]));

  // ---- crop to the content ---------------------------------------------
  const rects = [
    ...d.frames.map((f) => ({ x: at(f).x, y: at(f).y, w: f.size?.width ?? 360, h: f.size?.height ?? 200 })),
    ...[...boxes.values()],
  ];
  const minX = rects.length ? Math.min(...rects.map((r) => r.x)) : 0;
  const minY = rects.length ? Math.min(...rects.map((r) => r.y)) : 0;
  const maxX = rects.length ? Math.max(...rects.map((r) => r.x + r.w)) : 200;
  const maxY = rects.length ? Math.max(...rects.map((r) => r.y + r.h)) : 120;
  const W = Math.round(maxX - minX + padding * 2), H = Math.round(maxY - minY + padding * 2);
  const ox = padding - minX, oy = padding - minY;

  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${SANS}">`);
  out.push(`<title>${esc(d.meta.title ?? 'diagram')}</title>`);
  out.push(`<rect class="bg" fill="${background}" width="${W}" height="${H}"/>`);
  out.push(`<defs><linearGradient id="face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${INK.faceA}"/><stop offset="1" stop-color="${INK.faceB}"/></linearGradient><linearGradient id="edge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${INK.edgeA}"/><stop offset="1" stop-color="${INK.edgeB}"/></linearGradient><filter id="lift" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="5" stdDeviation="4.5" flood-color="#000" flood-opacity=".32"/></filter></defs>`);

  // ---- frames, deepest last so a child sits on its parent ---------------
  const depth = (f) => { let n = 0, p = f.parent, seen = new Set([f.id]); while (p && frameById.has(p) && !seen.has(p)) { seen.add(p); p = frameById.get(p).parent; n++; } return n; };
  for (const f of [...d.frames].sort((a, b) => depth(a) - depth(b))) {
    const p = at(f), w = f.size?.width ?? 360, h = f.size?.height ?? 200;
    const tone = TONES[f.tone] ?? TONES.neutral;
    out.push(`<g data-frame="${esc(f.id)}">`);
    out.push(`<rect x="${n2(p.x + ox + .5)}" y="${n2(p.y + oy + .5)}" width="${n2(w - 1)}" height="${n2(h - 1)}" rx="14" fill="#000" fill-opacity=".22" stroke="${INK.line}" stroke-width="1"/>`);
    // the name is printed inside the top edge, after the frame's tone lamp
    const lx = p.x + ox + 14, ly = p.y + oy + 21;
    out.push(`<rect x="${n2(lx)}" y="${n2(ly - 8)}" width="6" height="6" rx="1.5" fill="${tone}"/>`);
    out.push(`<text x="${n2(lx + 14)}" y="${n2(ly - 1)}" font-family="${MONO}" font-size="9.5" font-weight="500" letter-spacing="2.1" fill="${INK.muted}">${esc(String(f.label ?? '').toUpperCase())}</text>`);
    out.push('</g>');
  }

  // ---- wires, under the cards -------------------------------------------
  // routed wires steer around the cards, exactly as on the canvas
  const walls = style === 'routed' ? [...boxes.values()].map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h })) : [];
  for (const e of d.edges) {
    const s0 = boxes.get(e.source), t0 = boxes.get(e.target);
    if (!s0 || !t0) continue;
    const kind = e.kind ?? 'sync';
    const stroke = kind === 'import' ? INK.wireImport : INK.wire;
    const width = kind === 'data' ? 2 : kind === 'import' ? 1 : 1.5;
    const dash = DASH[kind] ? ` stroke-dasharray="${DASH[kind]}"` : '';

    const w = wire(s0, t0, style, walls, ox, oy);
    out.push(`<g data-edge="${esc(e.id)}">`);
    out.push(`<path d="${w.d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"${dash}/>`);
    out.push(arrow(w.tip, w.ang, stroke));
    const text = [e.label, e.protocol].filter(Boolean).join(' · ');
    if (labels && text) {
      // a printed tag set into the wire: the canvas behind it so the line stops, a hairline around it
      const tw = text.length * 5.7 + 14;
      out.push(`<rect x="${n2(w.mid.x - tw / 2)}" y="${n2(w.mid.y - 8.5)}" width="${n2(tw)}" height="17" rx="2" fill="${background}" stroke="${INK.line}"/>`);
      out.push(`<text x="${n2(w.mid.x)}" y="${n2(w.mid.y + 3.2)}" text-anchor="middle" font-family="${MONO}" font-size="9.5" fill="${INK.muted}">${esc(text)}</text>`);
    }
    out.push('</g>');
  }

  // ---- cards -------------------------------------------------------------
  for (const n of d.nodes) {
    const b = boxes.get(n.id);
    out.push(`<g data-node="${esc(n.id)}" transform="translate(${n2(b.x + ox)} ${n2(b.y + oy)})">`);
    out.push(n.master ? masterCard(n, b, background) : nodeCard(n, b, colorBy));
    out.push('</g>');
  }

  out.push('</svg>');
  return out.join('\n');
}

const label = (s) => String(s ?? '').length;

/** One wire, in the style the canvas would draw it. */
function wire(s, t, style, walls, ox, oy) {
  const shift = (p) => ({ x: p.x + ox, y: p.y + oy });
  if (style === 'routed') {
    const p = sidePoint(s, t), q = sidePoint(t, s);
    const eo = STEP[p.dir], ao = STEP[q.dir === DIR.E ? DIR.W : q.dir === DIR.W ? DIR.E : q.dir === DIR.S ? DIR.N : DIR.S];
    const pts = routeOrthogonal({ x: p.x + eo.x, y: p.y + eo.y }, { x: q.x + ao.x, y: q.y + ao.y }, walls, p.dir, arriveOf(q.dir));
    const full = [{ x: p.x, y: p.y }, ...pts, { x: q.x, y: q.y }].map(shift);
    return { d: toBeveledPath(full, BEVEL), tip: full[full.length - 1], mid: midOf(full), ang: ARROW_ANGLE[q.dir] };
  }
  const a = shift(border(s, t)), b = shift(border(t, s));
  return { d: `M${n2(a.x)},${n2(a.y)} L${n2(b.x)},${n2(b.y)}`, tip: b, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    ang: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
}

const STEP = { [DIR.E]: { x: STUB, y: 0 }, [DIR.W]: { x: -STUB, y: 0 }, [DIR.S]: { x: 0, y: STUB }, [DIR.N]: { x: 0, y: -STUB } };
/** the heading a wire must be travelling in to ENTER a socket facing `d` */
const arriveOf = (d) => (d === DIR.E ? DIR.W : d === DIR.W ? DIR.E : d === DIR.S ? DIR.N : DIR.S);

/** Midpoint of the side facing the other box — the canvas's routed sockets. */
function sidePoint(from, to) {
  const cx = from.x + from.w / 2, cy = from.y + from.h / 2;
  const dx = to.x + to.w / 2 - cx, dy = to.y + to.h / 2 - cy;
  if (Math.abs(dx) / (from.w / 2) > Math.abs(dy) / (from.h / 2)) {
    return dx > 0 ? { x: cx + from.w / 2, y: cy, dir: DIR.E } : { x: cx - from.w / 2, y: cy, dir: DIR.W };
  }
  return dy > 0 ? { x: cx, y: cy + from.h / 2, dir: DIR.S } : { x: cx, y: cy - from.h / 2, dir: DIR.N };
}

/** Midpoint of a polyline by length — where a label sits on a routed wire. */
function midOf(pts) {
  let total = 0; const seg = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); seg.push(l); total += l; }
  let acc = 0;
  for (let i = 0; i < seg.length; i++) {
    if (acc + seg[i] >= total / 2) { const f = (total / 2 - acc) / (seg[i] || 1); return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * f, y: pts[i].y + (pts[i + 1].y - pts[i].y) * f }; }
    acc += seg[i];
  }
  return pts[Math.floor(pts.length / 2)];
}

/** Where the centre-to-centre line leaves a box — the canvas's floating wires. */
function border(from, to) {
  const cx = from.x + from.w / 2, cy = from.y + from.h / 2;
  const tx = to.x + to.w / 2, ty = to.y + to.h / 2;
  const dx = tx - cx, dy = ty - cy;
  if (!dx && !dy) return { x: cx, y: cy };
  const sx = from.w / 2, sy = from.h / 2;
  const scale = 1 / Math.max(Math.abs(dx) / sx, Math.abs(dy) / sy);
  return { x: cx + dx * scale, y: cy + dy * scale };
}

/** The head points INTO the card, along the side the wire lands on — the same
 *  triangle the canvas draws, placed the same way. */
const ARROW_ANGLE = { [DIR.W]: 0, [DIR.E]: 180, [DIR.N]: 90, [DIR.S]: -90 };
function arrow(tip, ang, color) {
  return `<polygon points="0,0 -9,-4 -9,4" fill="${color}" transform="translate(${n2(tip.x)} ${n2(tip.y)}) rotate(${n2(ang)})"/>`;
}

/** Greedy word wrap, the way the card's own text wraps at its inner width. */
function wrap(text, max) {
  const lines = []; let cur = '';
  for (const w of text.split(/\s+/)) {
    if (cur && (cur + ' ' + w).length > max) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}
const tint = (c) => mix(c, INK.edgeB, .7);
/** c over base, by the share `t` — what the viewer does with color-mix() for a ring */
function mix(c, base, t) {
  const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const [a, b] = [h(c), h(base)];
  return '#' + a.map((v, i) => Math.round(v * t + b[i] * (1 - t)).toString(16).padStart(2, '0')).join('');
}

function nodeCard(n, b, colorBy = 'kind') {
  const k = NODE_KINDS[n.kind] ?? { shape: 'rect', label: n.kind, role: '' };
  const tone = n.status ? STATUS_TONE[n.status] ?? 'idle' : null;
  // the edge is the kit's lit metal; in "colour by status" a tone rings the face
  const ring = colorBy === 'status' && tone && tone !== 'idle' ? tint(LAMP[tone]) : null;
  const edge = ring ?? 'url(#edge)';
  const ink = colorBy === 'status' ? INK.dim : ROLE_INK[k.role] ?? INK.muted;
  const g = [];
  g.push(`<path d="${shapePath(k.shape, b.w, b.h)}" fill="url(#face)" stroke="${edge}" stroke-width="${ring ? 1.6 : k.shape === 'thin' ? 1 : 1.25}"${k.shape === 'dashed' ? ' stroke-dasharray="6 4"' : ''} filter="url(#lift)"/>`);
  const detail = shapeDetail(k.shape, b.w, b.h);
  if (detail) g.push(`<path d="${detail}" fill="none" stroke="${ring ?? INK.line2}" stroke-width="1.25"/>`);
  if (k.shape === 'window') g.push(`<line x1="0" y1="20" x2="${n2(b.w)}" y2="20" stroke="${INK.line}"/><circle cx="11" cy="10" r="2.5" fill="${INK.faint}"/><circle cx="20" cy="10" r="2.5" fill="${INK.faint}" opacity=".55"/>`);
  if (k.shape === 'device') g.push(`<rect x="${n2(b.w / 2 - 22)}" y="6" width="44" height="4" rx="2" fill="${INK.faint}"/><rect x="${n2(b.w / 2 - 16)}" y="${n2(b.h - 8)}" width="32" height="3" rx="1.5" fill="${INK.faint}" opacity=".7"/>`);

  const padTop = k.shape === 'cylinder' || k.shape === 'folder' ? 24 : k.shape === 'window' ? 32 : 16;
  let y = padTop + 9;
  const kindLabel = String(k.label ?? n.kind).toUpperCase();
  g.push(`<text x="12" y="${y}" font-family="${MONO}" font-size="9.5" font-weight="500" letter-spacing="1.7" fill="${ink}">${esc(kindLabel)}</text>`);
  // the tech string yields to the status, as it does on the canvas (it ellipsizes; the status never does)
  const statusW = n.status && STATUSES[n.status] ? String(STATUSES[n.status].label).length * 6.1 + 22 : 0;
  if (n.tech) {
    const x0 = 12 + kindLabel.length * 7.2 + 8, room = Math.max(0, Math.floor((b.w - 12 - statusW - x0) / 5.7));
    const t = String(n.tech), shown = t.length <= room ? t : room > 1 ? t.slice(0, room - 1) + '…' : '';
    if (shown) g.push(`<text x="${n2(x0)}" y="${y}" font-family="${MONO}" font-size="9.5" fill="${INK.dim}">${esc(shown)}</text>`);
  }
  if (n.status && STATUSES[n.status]) {
    const word = String(STATUSES[n.status].label).toUpperCase();
    const tw = word.length * 6.1;
    g.push(`<rect x="${n2(b.w - 12 - tw - 11)}" y="${y - 6}" width="5" height="5" rx="1" fill="${LAMP[tone]}"/>`);
    g.push(`<text x="${n2(b.w - 12)}" y="${y}" text-anchor="end" font-family="${MONO}" font-size="9.5" font-weight="500" letter-spacing="0.8" fill="${INK.muted}">${esc(word)}</text>`);
  }
  y += 17;
  g.push(`<text x="12" y="${y}" font-family="${SANS}" font-size="13" font-weight="600" fill="${INK.text}">${esc(n.label)}</text>`);
  if (n.sublabel) {
    // wrapped at the width the canvas wraps it, so the card is as tall as estimateHeight says
    wrap(String(n.sublabel), 40).forEach((line, i) => { y += i ? 16 : 16; g.push(`<text x="12" y="${y}" font-family="${SANS}" font-size="11.5" fill="${INK.dim}">${esc(line)}</text>`); });
  }
  // ports: printed tags with a socket pin — a ring for what comes in, a filled dot for what goes out
  let px = 12;
  for (const p of n.ports ?? []) {
    const word = `${p.id}${p.protocol ? ':' + p.protocol : ''}`;
    const tw = word.length * 5.7 + 24;
    if (px + tw > b.w - 8) { px = 12; y += 22; }
    if (y + 12 > b.h - 4 && px === 12) break;
    const ty = y + 10;
    g.push(`<rect x="${n2(px + .5)}" y="${n2(ty + .5)}" width="${n2(tw - 1)}" height="17" rx="2" fill="none" stroke="${INK.line2}"/>`);
    g.push(p.dir === 'out'
      ? `<circle cx="${n2(px + 9.5)}" cy="${n2(ty + 9)}" r="2.5" fill="${INK.dim}"/>`
      : `<circle cx="${n2(px + 9.5)}" cy="${n2(ty + 9)}" r="1.9" fill="none" stroke="${INK.dim}" stroke-width="1.25"/>`);
    g.push(`<text x="${n2(px + 17)}" y="${n2(ty + 12.2)}" font-family="${MONO}" font-size="9.5" fill="${INK.muted}">${esc(word)}</text>`);
    px += tw + 4;
  }
  return g.join('\n');
}

function masterCard(n, b, background) {
  const m = n.master;
  const tone = TONES[m.tone] ?? TONES.neutral;
  const g = [];
  const r = 10, bw = n2(b.w), bh = n2(b.h);
  // two plates behind the card: the group has thickness, same as on canvas
  g.push(`<rect x="10" y="10" width="${bw}" height="${bh}" rx="${r}" fill="#1C1C1C" stroke="${INK.line}" opacity="0.6"/>`);
  g.push(`<rect x="5" y="5" width="${bw}" height="${bh}" rx="${r}" fill="#1C1C1C" stroke="${INK.line}"/>`);
  g.push(`<rect width="${bw}" height="${bh}" rx="${r}" fill="url(#face)" stroke="url(#edge)" stroke-width="1.25" filter="url(#lift)"/>`);
  g.push(`<rect x="14" y="17" width="6" height="6" rx="1.5" fill="${tone}"/>`);
  g.push(`<text x="27" y="23" font-family="${MONO}" font-size="9.5" font-weight="500" letter-spacing="1.7" fill="${INK.muted}">GROUP</text>`);
  const inside = [
    m.nodes ? `${m.nodes} node${m.nodes > 1 ? 's' : ''}` : '',
    m.frames ? `${m.frames} frame${m.frames > 1 ? 's' : ''}` : '',
  ].filter(Boolean).join(' · ') || 'empty';
  g.push(`<text x="72" y="23" font-family="${MONO}" font-size="9.5" fill="${INK.dim}">${esc(inside)}</text>`);
  g.push(`<text x="14" y="45" font-family="${SANS}" font-size="13" font-weight="600" fill="${INK.text}">${esc(n.label)}</text>`);
  // the kinds inside, drawn as the shapes themselves — the canvas shows glyphs
  // here, and a row of words in their place is a different card
  let cx = 14;
  for (const k of (m.kinds ?? []).slice(0, 5)) {
    const kd = NODE_KINDS[k.kind] ?? { shape: 'rect' };
    g.push(`<g transform="translate(${n2(cx)} 54)"><path d="${shapePath(kd.shape, 18, 11)}" fill="none" stroke="${INK.dim}" stroke-width="1.2"/></g>`);
    cx += 22;
    if (k.n > 1) { g.push(`<text x="${n2(cx)}" y="63" font-family="${MONO}" font-size="9.5" fill="${INK.dim}">${k.n}</text>`); cx += 9; }
    cx += 6;
  }
  return g.join('\n');
}
