/**
 * Where every wire of a diagram runs.
 *
 * A wire used to be drawn on its own, from the middle of one card's side to the
 * middle of another's — so five wires into one card were one line, a wire bound
 * to a port landed anywhere but there, and labels sat on top of each other or
 * under the cards. Those are questions about all the wires at once, and this
 * answers them once, for the canvas and the SVG export alike:
 *
 *   1. ends    a wire bound to a port lands on that port's socket; one with no
 *              port takes the side that makes the shortest clean route, and ends
 *              that share a side are spread along it in the order they leave
 *   2. route   around the cards (routed), a curve (floating) or a line (straight)
 *   3. lanes   runs that would lie on top of each other are moved apart; wires
 *              into the same port are allowed to join, because they do
 *   4. labels  each one on its own wire, clear of cards, names and other labels
 *
 * Pure geometry, no DOM.
 */
import { DIR, OPP, STUB, hits, routeSockets, simplify, step, toBeveledPath } from './router.js';
import { edgeInset } from './shapes.js';
import { portSpot, portsFoot, shapeOf } from './card.js';
import { fitText, textWidth } from './type.js';

/** How wires run when a document does not say: around the cards. */
export const EDGE_STYLE = 'routed';

const SIDES = ['right', 'left', 'bottom', 'top'];
const OUT = { right: DIR.E, left: DIR.W, bottom: DIR.S, top: DIR.N };
const beside = (s) => s === 'left' || s === 'right';
const FACING = { right: 'left', left: 'right', top: 'bottom', bottom: 'top' };

const SOCKET = 7;           // a wire stops this far from a socket's middle, at the edge of its bezel
const LANE = 8;             // between two wires running side by side
const CLEAR = 8;            // the least a moved wire keeps from a card
const HEAD = 11;            // a wire's head, and a little line to be the head of
const SPREAD = 20;          // between two ends on one side of a card
const RADIUS = 16;          // a wire's corners
const LABEL = { size: 10, h: 18, pad: 7 };

const mid = (a, b) => (a + b) / 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** What a wire's label says. */
export const wireText = (e) => [e.label, e.protocol].filter(Boolean).join(' · ');
export const labelSize = (text) => ({ w: Math.ceil(textWidth(text, 'syntax-400', LABEL.size)) + LABEL.pad * 2, h: LABEL.h });

/**
 * @param {any} scene   { nodes: [{ id, x, y, w, h, node }], edges, keep: rects labels stay off, style }
 *   `node` is the document's node: its kind and ports say where a wire may land
 * @param {any} [prev]  what this returned before, while cards are being dragged: only the wires of
 *   cards that moved are routed again, so a drag costs a handful of routes however big the diagram
 *   is; the rest settles when the card is put down
 * @returns {{ wires: Map<string, any>, sockets: Map<string, any>, box: Map<string, any> }}
 *   wires: id → { d, tip, ang, label, … } · sockets: node id → { port id: 'left' | 'right' | 'both' }
 */
export function layWires({ nodes, edges, keep = [], style = 'routed' }, prev = null) {
  const box = new Map(nodes.map((n) => [n.id, n]));
  const live = edges.filter((e) => box.has(e.source) && box.has(e.target));
  const by = (id) => { const a = prev?.box.get(id), b = box.get(id); return a && { x: b.x - a.x, y: b.y - a.y }; };
  // a wire between two cards that move together goes along with them, as it is
  const carried = (e) => { const p = by(e.source), q = by(e.target); return p && q && Math.abs(p.x - q.x) + Math.abs(p.y - q.y) < .5 ? p : null; };
  const again = (e) => !prev?.wires.has(e.id) || !carried(e);

  const plan = live.map((e) => ({ e, s: null, t: null, own: e.source === e.target }));
  for (const w of plan) choose(w, box.get(w.e.source), box.get(w.e.target), nodes, style);
  if (style === 'routed') spread(plan, box); else for (const w of plan) if (!w.own) borders(w, box);

  const wires = new Map();
  for (const w of plan) {
    if (!again(w.e)) { wires.set(w.e.id, shifted(prev.wires.get(w.e.id), carried(w.e))); continue; }
    wires.set(w.e.id, { id: w.e.id, s: w.s, t: w.t, ...(style === 'routed' || w.own ? { pts: route(w, nodes) } : curve(w, style)) });
  }
  const fresh = plan.filter((w) => again(w.e)).map((w) => wires.get(w.e.id));
  if (style === 'routed' && !prev) lanes([...wires.values()], nodes);
  const leaving = new Map();
  for (const { s } of wires.values()) if (s.port) leaving.set(`${s.node} ${s.port}`, (leaving.get(`${s.node} ${s.port}`) ?? 0) + 1);
  for (const w of fresh) if (w.pts) finish(w, !w.t.port && leaving.get(`${w.s.node} ${w.s.port}`) > 1);
  labels(live, wires, fresh, nodes, keep);

  const sockets = new Map();
  for (const { s, t } of wires.values()) for (const end of [s, t]) {
    if (!end.port) continue;
    const of = sockets.get(end.node) ?? sockets.set(end.node, {}).get(end.node);
    of[end.port] = of[end.port] && of[end.port] !== end.side ? 'both' : end.side;
  }
  return { wires, sockets, box };
}

const r2 = (v) => Math.round(v * 100) / 100;
/** a wire moved as it is */
function shifted(w, { x, y }) {
  if (!x && !y) return w;
  const by = (p) => ({ ...p, x: p.x + x, y: p.y + y });
  const along = w.along.map(by);
  return { ...w, s: by(w.s), t: by(w.t), tip: by(w.tip), along, ...(w.pts ? { pts: along } : {}), label: w.label && by(w.label), d: w.d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, a, b) => `${r2(+a + x)},${r2(+b + y)}`) };
}

// ---- 1. ends ---------------------------------------------------------------

/** the places a wire may take hold of a card */
function holds(b, portId) {
  const spot = portId ? portSpot(b.node, portId, b.w, b.h) : null;
  if (spot) return spot.sides.map((side) => ({ node: b.id, port: portId, side, x: side === 'left' ? b.x + spot.inset : b.x + b.w - spot.inset, y: b.y + spot.y, cost: side === spot.home ? 0 : 30 }));
  return SIDES.map((side) => ({ node: b.id, side, ...onSide(b, side, middle(b, side)), cost: 0 }));
}
/** the stretch of a side wires may use: clear of the corners, and of the ports, which are spoken for */
function range(b, side) {
  if (!beside(side)) return [b.x + 26, b.x + b.w - 26];
  const lo = b.y + 14, hi = b.y + b.h - Math.max(14, portsFoot(b.node, b.w) + 8);
  return hi > lo ? [lo, hi] : [mid(lo, hi), mid(lo, hi)];
}
const middle = (b, side) => mid(...range(b, side));
/** the point on the outline at coordinate `c` along a side */
function onSide(b, side, c) {
  const along = beside(side) ? c - b.y : c - b.x, off = edgeInset(shapeOf(b.node), side, b.w, b.h, along);
  if (side === 'left') return { x: b.x + off, y: c };
  if (side === 'right') return { x: b.x + b.w - off, y: c };
  return side === 'top' ? { x: c, y: b.y + off } : { x: c, y: b.y + b.h - off };
}

/** Pick the sides of a wire: the pair whose plain route is shortest, turns least and crosses fewest cards. */
function choose(w, a, b, nodes, style) {
  if (w.own) { w.s = holds(a, w.e.sourcePort)[0]; w.t = { node: b.id, side: 'top', ...onSide(b, 'top', b.x + b.w - 40) }; return; }
  let best = Infinity;
  for (const s of holds(a, w.e.sourcePort)) for (const t of holds(b, w.e.targetPort)) {
    const c = s.cost + t.cost + (style === 'routed' ? trial(s, t, nodes) : Math.hypot(s.x - t.x, s.y - t.y));
    if (c < best - .01) { best = c; w.s = s; w.t = t; }
  }
}

/** The price of the plainest route between two holds: length, corners, and every card it would have to go around. */
function trial(s, t, nodes) {
  const a = step(s, OUT[s.side], STUB), b = step(t, OUT[t.side], STUB);
  const out = OUT[s.side], into = OPP[OUT[t.side]];
  const mx = mid(a.x, b.x), my = mid(a.y, b.y);
  const ways = [[a, { x: b.x, y: a.y }, b], [a, { x: a.x, y: b.y }, b], [a, { x: mx, y: a.y }, { x: mx, y: b.y }, b], [a, { x: a.x, y: my }, { x: b.x, y: my }, b]];
  let best = Infinity;
  for (const way of ways) {
    let c = 0, dir = out;
    for (let i = 1; i < way.length; i++) {
      const p = way[i - 1], q = way[i], len = Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
      if (len < .5) continue;
      const d = p.y === q.y ? (q.x > p.x ? DIR.E : DIR.W) : q.y > p.y ? DIR.S : DIR.N;
      c += len + (d === dir ? 0 : d === OPP[dir] ? 260 : 45);
      if (c > best) break;
      for (const n of nodes) if (hits(p, q, n, 6)) c += 110;
      dir = d;
    }
    c += into === dir ? 0 : into === OPP[dir] ? 260 : 45;
    if (c < best) best = c;
  }
  return best;
}

/** Give the ends that share a side their own places on it, so that wires leave in the order they go. */
function spread(plan, box) {
  const sides = new Map();
  const put = (w, end, other) => {
    if (end.port || w.own) return;
    const b = box.get(end.node), k = beside(end.side) ? 'y' : 'x', [lo, hi] = range(b, end.side);
    // facing sides that overlap want the same line: a straight wire
    let want = mid(lo, hi);
    if (other.side === FACING[end.side]) {
      if (other.port) want = clamp(other[k], lo, hi);
      else { const [l2, h2] = range(box.get(other.node), other.side), a = Math.max(lo, l2), z = Math.min(hi, h2); if (z >= a) want = mid(a, z); }
    }
    const key = `${end.node} ${end.side}`;
    const o = box.get(other.node);
    (sides.get(key) ?? sides.set(key, []).get(key)).push({ end, want, k, lo, hi, toward: other.port ? other[k] : k === 'y' ? o.y + o.h / 2 : o.x + o.w / 2, far: Math.hypot(other.x - end.x, other.y - end.y) });
  };
  for (const w of plan) { put(w, w.s, w.t); put(w, w.t, w.s); }

  for (const list of sides.values()) {
    const { lo, hi } = list[0], n = list.length;
    list.sort((p, q) => p.want - q.want || p.toward - q.toward || p.far - q.far);
    if (n > 1) list.sort((p, q) => (Math.abs(p.want - q.want) < SPREAD ? p.toward - q.toward || p.far - q.far : p.want - q.want));
    const gap = Math.min(SPREAD, n > 1 ? (hi - lo) / (n - 1) : 0);
    // both passes keep the order and the gap; halfway between them moves everyone the least
    const up = list.map((i) => i.want), down = [...up];
    for (let i = 1; i < n; i++) up[i] = Math.max(up[i], up[i - 1] + gap);
    for (let i = n - 2; i >= 0; i--) down[i] = Math.min(down[i], down[i + 1] - gap);
    const at = up.map((v, i) => mid(v, down[i]));
    if (at[n - 1] > hi) { at[n - 1] = hi; for (let i = n - 2; i >= 0; i--) at[i] = Math.min(at[i], at[i + 1] - gap); }
    if (at[0] < lo) { at[0] = lo; for (let i = 1; i < n; i++) at[i] = Math.max(at[i], at[i - 1] + gap); }
    list.forEach((i, k) => Object.assign(i.end, onSide(box.get(i.end.node), i.end.side, at[k])));
  }

  // A step of a few px between two facing sides is a wobble, not a route: line one end up with the other.
  for (const w of plan) {
    if (w.own || w.t.side !== FACING[w.s.side]) continue;
    const k = beside(w.s.side) ? 'y' : 'x', d = Math.abs(w.s[k] - w.t[k]);
    if (d < .01 || d > SPREAD + 4) continue;
    for (const [end, to] of [[w.t, w.s], [w.s, w.t]]) {
      if (end.port) continue;
      const b = box.get(end.node), list = sides.get(`${end.node} ${end.side}`), [lo, hi] = range(b, end.side);
      const i = list.findIndex((x) => x.end === end), before = list[i - 1]?.end[k] ?? -Infinity, after = list[i + 1]?.end[k] ?? Infinity;
      if (to[k] < lo || to[k] > hi || to[k] < before + 12 || to[k] > after - 12) continue;
      Object.assign(end, onSide(b, end.side, to[k]));
      break;
    }
  }
}

/** Curved and straight wires leave a card where the line to the other end crosses its edge. */
function borders(w, box) {
  const centre = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
  const [a, b] = [box.get(w.s.node), box.get(w.t.node)];
  const edge = (from, to) => {
    const c = centre(from), dx = to.x - c.x, dy = to.y - c.y;
    if (!dx && !dy) return { side: 'top', x: c.x, y: from.y };
    const flat = Math.abs(dx) / from.w > Math.abs(dy) / from.h;
    const side = flat ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'bottom' : 'top';
    const k = flat ? from.w / 2 / Math.abs(dx) : from.h / 2 / Math.abs(dy);
    return { side, ...onSide(from, side, flat ? c.y + dy * k : c.x + dx * k) };
  };
  if (!w.s.port) Object.assign(w.s, edge(a, w.t.port ? w.t : centre(b)));
  if (!w.t.port) Object.assign(w.t, edge(b, w.s.port ? w.s : centre(a)));
}

// ---- 2. routes -------------------------------------------------------------

/** a wire stops at the rim of a socket, or on the card's edge when there is none */
const landing = (end) => (end.port ? step(end, OUT[end.side], SOCKET) : { x: end.x, y: end.y });

function route(w, nodes) {
  const walls = nodes.map((n) => ({ x: n.x, y: n.y, w: n.w, h: n.h, own: n.id === w.s.node || n.id === w.t.node }));
  // Searched from the edges of the two boxes, where the clearance is measured
  // from; the ends then go in to the outline and out to the socket's rim.
  const edge = (end) => { const b = nodes.find((n) => n.id === end.node); return { x: end.side === 'left' ? b.x : end.side === 'right' ? b.x + b.w : end.x, y: end.side === 'top' ? b.y : end.side === 'bottom' ? b.y + b.h : end.y }; };
  const pts = routeSockets(edge(w.s), edge(w.t), walls, OUT[w.s.side], OPP[OUT[w.t.side]]);
  pts[0] = { x: w.s.x, y: w.s.y }; pts[pts.length - 1] = landing(w.t);
  return pts;
}

const HEADING = [0, 180, 90, -90];       // degrees, by the direction a wire is moving in
function curve(w, style) {
  const a = { x: w.s.x, y: w.s.y }, b = landing(w.t);
  const r = r2;
  if (style === 'straight') return { d: `M${r(a.x)},${r(a.y)} L${r(b.x)},${r(b.y)}`, tip: b, ang: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, along: [a, b] };
  // handles stand off each side by half the distance, and swing wide when a wire has to double back
  const pull = (p, side, q) => {
    const d = OUT[side], dist = d === DIR.E ? q.x - p.x : d === DIR.W ? p.x - q.x : d === DIR.S ? q.y - p.y : p.y - q.y;
    return step(p, d, dist >= 0 ? dist / 2 : 6.25 * Math.sqrt(-dist));
  };
  const c = pull(a, w.s.side, b), e = pull(b, w.t.side, a);
  const along = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24, u = 1 - t, f = (k) => u * u * u * a[k] + 3 * u * u * t * c[k] + 3 * u * t * t * e[k] + t * t * t * b[k]; along.push({ x: f('x'), y: f('y') }); }
  return { d: `M${r(a.x)},${r(a.y)} C${r(c.x)},${r(c.y)} ${r(e.x)},${r(e.y)} ${r(b.x)},${r(b.y)}`, tip: b, ang: HEADING[OPP[OUT[w.t.side]]], along };
}
function finish(w, forward) {
  // Drawn from its head back to its tail, so the dashes of wires that join on
  // their way into one port fall on top of each other instead of filling in.
  w.d = toBeveledPath(forward ? w.pts : [...w.pts].reverse(), RADIUS); w.tip = w.pts[w.pts.length - 1]; w.along = w.pts;
  w.ang = HEADING[OPP[OUT[w.t.side]]];
}

// ---- 3. lanes --------------------------------------------------------------

/** wires that end in the same socket may run as one */
const joined = (a, b) => (a.t.port && a.t.node === b.t.node && a.t.port === b.t.port && a.t.side === b.t.side) || (a.s.port && a.s.node === b.s.node && a.s.port === b.s.port && a.s.side === b.s.side);

function lanes(wires, nodes) {
  // The upright runs first, then the level ones, whose ends moved with them.
  for (let pass = 0; pass < 2; pass++) for (const [c, m] of [['x', 'y'], ['y', 'x']]) {
    const runs = [];
    for (const w of wires) for (let i = 0; i < w.pts.length - 1; i++) {
      const p = w.pts[i], q = w.pts[i + 1];
      if (Math.abs(p[c] - q[c]) > .75) continue;
      const before = w.pts[i - 1], after = w.pts[i + 2];
      runs.push({ w, i, at: p[c], lo: Math.min(p[m], q[m]), hi: Math.max(p[m], q[m]), free: i > 0 && i < w.pts.length - 2,
        // where the wire comes from and goes to, across this run: decides who goes on which side
        turns: [before && { to: before[c], y: p[m] }, after && { to: after[c], y: q[m] }].filter(Boolean) });
    }
    runs.sort((a, b) => a.at - b.at);
    // runs closer than a lane that lie beside each other, taken together
    const seen = new Set();
    for (const first of runs) {
      if (seen.has(first)) continue;
      const group = [first]; seen.add(first);
      for (let k = 0; k < group.length; k++) for (const r of runs) {
        if (seen.has(r) || Math.abs(r.at - group[k].at) >= LANE - .5) continue;
        if (Math.min(r.hi, group[k].hi) - Math.max(r.lo, group[k].lo) > 1) { seen.add(r); group.push(r); }
      }
      if (group.length > 1 && group.some((r) => r.free)) part(group, c, m, nodes);
    }
  }
  for (const w of wires) w.pts = simplify(w.pts);
}

function part(group, c, m, nodes) {
  // one lane per bundle: wires that share a socket stay together
  const bundles = [];
  for (const r of group) {
    const b = bundles.find((b) => b.some((x) => x.w === r.w || joined(x.w, r.w)));
    if (b) b.push(r); else bundles.push([r]);
  }
  if (bundles.length < 2) { settle(bundles, c, m, nodes); return; }
  // crossings made by putting run a before run b
  const cross = (a, b) => a.turns.filter((t) => t.to > a.at + 1 && t.y >= b.lo && t.y <= b.hi).length + b.turns.filter((t) => t.to < b.at - 1 && t.y >= a.lo && t.y <= a.hi).length;
  const all = (a, b) => { let n = 0; for (const x of a) for (const y of b) n += cross(x, y); return n; };
  const order = [];
  for (const b of bundles) {
    let i = order.length;
    while (i > 0 && all(b, order[i - 1]) < all(order[i - 1], b)) i--;
    order.splice(i, 0, b);
  }
  settle(order, c, m, nodes);
}

function settle(order, c, m, nodes) {
  const size = c === 'x' ? 'w' : 'h', len = m === 'x' ? 'w' : 'h';
  const runs = order.flat(), free = runs.filter((r) => r.free);
  if (!free.length) return;
  // the room between the cards on either side of these runs
  const lo = Math.min(...free.map((r) => r.lo)), hi = Math.max(...free.map((r) => r.hi)), here = mid(Math.min(...free.map((r) => r.at)), Math.max(...free.map((r) => r.at)));
  let min = -Infinity, max = Infinity;
  const off = (from, to, gap) => { if (to <= here) min = Math.max(min, to + gap); else if (from >= here) max = Math.min(max, from - gap); };
  for (const n of nodes) if (n[m] < hi && n[m] + n[len] > lo) off(n[c], n[c] + n[size], CLEAR);
  // the last bend before a card leaves room for the head
  for (const r of free) if (r.i === r.w.pts.length - 3) { const tip = r.w.pts[r.i + 2][c]; off(tip, tip, HEAD); }
  // runs that never pass each other can use the same lane, one after the other
  const beside = (a, b) => a.some((r) => b.some((q) => Math.min(r.hi, q.hi) - Math.max(r.lo, q.lo) > -LANE));
  const slot = [];
  order.forEach((b, i) => { slot[i] = Math.max(0, ...order.slice(0, i).map((p, j) => (beside(p, b) ? slot[j] + 1 : 0))); });
  const last = Math.max(...slot), lane = Math.min(LANE, max > min && last ? (max - min) / last : LANE);
  // a run held by a socket stays, and the others line up with it as far as there is room
  const held = order.findIndex((b) => b.some((r) => !r.free));
  const want = held >= 0 ? order[held].find((r) => !r.free).at - slot[held] * lane : here - (last * lane) / 2;
  const base = clamp(want, min, Math.max(min, max - last * lane));
  order.forEach((b, i) => {
    for (const r of b) if (r.free) { const v = clamp(base + slot[i] * lane, min, max); r.w.pts[r.i][c] = v; r.w.pts[r.i + 1][c] = v; r.at = v; }
  });
}

// ---- 4. labels -------------------------------------------------------------

const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

function labels(edges, wires, fresh, nodes, keep) {
  const again = new Set(fresh), placed = [], todo = [];
  for (const e of edges) {
    const wire = wires.get(e.id), text = wireText(e);
    if (!again.has(wire)) { if (wire.label) placed.push(wire.label); continue; }
    wire.label = null;
    if (text) todo.push({ wire, text, brief: e.label && e.protocol ? e.protocol : fitText(text, 'syntax-400', LABEL.size, 74), len: length(wire.along) });
  }
  // The shortest wires have the least choice, so they choose first.
  todo.sort((p, q) => p.len - q.len);
  const runs = [...wires.values()].map((wire) => ({ wire, box: bounds(wire.along) }));
  const stand = (l, text) => {
    const size = labelSize(text);
    let best = null, least = Infinity;
    for (const spot of places(l.wire, size, l.len)) {
      const r = { x: spot.x - size.w / 2, y: spot.y - size.h / 2, ...size };
      const room = { x: r.x - 3, y: r.y - 3, w: r.w + 6, h: r.h + 6 };
      let bad = spot.cost;
      if (bad >= least) continue;
      let over = 0;
      for (const n of nodes) over += overlap(room, n);
      bad += over * 4;
      for (const o of placed) bad += overlap(room, o) * 5;
      for (const k of keep) bad += overlap(room, k) * 3;
      if (bad >= least) continue;
      for (const o of runs) if (o.wire !== l.wire && overlap(r, o.box) > 0) bad += through(r, o.wire.along) * 24;
      if (bad < least) { least = bad; best = { ...r, text, over }; }
    }
    return best;
  };
  for (const l of todo) {
    let label = stand(l, l.text);
    // Nowhere to stand but on a card: say the protocol alone, and the rest when the wire is looked at.
    if (label?.over > 60 && l.brief && l.brief !== l.text) { const brief = stand(l, l.brief); if (brief && brief.over < label.over) label = { ...brief, full: l.text }; }
    if (label) { l.wire.label = label; placed.push(label); }
  }
}
const length = (pts) => { let n = 0; for (let i = 1; i < pts.length; i++) n += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return n; };
const bounds = (pts) => { const x = pts.map((p) => p.x), y = pts.map((p) => p.y), a = Math.min(...x), b = Math.min(...y); return { x: a - 1, y: b - 1, w: Math.max(...x) - a + 2, h: Math.max(...y) - b + 2 }; };
/** how many pieces of a wire pass under a rectangle */
function through(r, pts) {
  let n = 0;
  for (let i = 1; i < pts.length; i++) if (overlap(r, bounds([pts[i - 1], pts[i]])) > 0) n++;
  return Math.min(n, 3);
}
/** Spots along a wire for a label of w × h, each with what it costs to stand there. */
function* places(wire, { w, h }, len) {
  const pts = wire.along, curved = pts.length > 8;
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (!seg) continue;
    const level = Math.abs(b.y - a.y) < Math.abs(b.x - a.x);
    const n = curved ? 1 : Math.max(1, Math.min(9, Math.floor(seg / 24)));
    for (let k = 0; k < n; k++) {
      const f = (k + .5) / n, at = run + seg * f;
      const left = Math.min(at, len - at) - (level ? w : h) / 2;      // what still shows between the label and the nearer end
      yield {
        x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f,
        // the middle is best; never over the arrowhead; a level run should show on both sides of it
        cost: Math.abs(at / len - .5) * 120 + (left < 14 ? (14 - left) * 4 : 0) + (!curved && level && seg < w + 12 ? 20 : 0),
      };
    }
    run += seg;
  }
}
