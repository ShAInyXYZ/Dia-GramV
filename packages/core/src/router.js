/**
 * Orthogonal edge router — direction-aware A* around the cards.
 *
 * Gives a right-angled path from one socket to another that keeps clear of
 * every card, so a wire never slices behind one. The lattice is made of the
 * lines that matter (the padded edges of the obstacles, the two ends, the
 * middle between them) rather than a pixel grid, which keeps it small; the
 * search state is a crossing plus the heading it was entered with, so a corner
 * has a price and turning back on itself is not allowed at all.
 *
 * The same geometry as NeuronKit's Adaptive edge (js/edge-router.js, same
 * author): it lives in core because the SVG snapshot has to route wires exactly
 * the way the canvas does.
 *
 * Pure geometry — no DOM, no framework. Headings: E(+x) W(−x) S(+y) N(−y).
 */
export const DIR = { E: 0, W: 1, S: 2, N: 3 };
export const OPP = [1, 0, 3, 2];
/** clearance kept between a wire and the cards it passes, and what it settles for when they stand closer than that */
const PADS = [20, 12, 6];
export const PAD = PADS[0];
/** straight run off each socket before the first turn; more than the clearance, so both ends of the search sit outside every padded card */
const stubFor = (pad) => pad + 4;
export const STUB = stubFor(PAD);
const TURN_COST = 36;       // a corner costs as much as this many px, so long straight runs win
const MAX_LINES = 72;       // lattice lines per axis: a guard for enormous diagrams
const ALIGN = 1.5;          // measured sockets are fractional; anything under this is the same line
const REACH = 260;          // cards further than this from the box around both ends cannot matter to a sane route

const alongX = (d) => d === DIR.E || d === DIR.W;
const forward = (d) => d === DIR.E || d === DIR.S;
export const step = (p, d, by) => (alongX(d) ? { x: p.x + (d === DIR.E ? by : -by), y: p.y } : { x: p.x, y: p.y + (d === DIR.S ? by : -by) });

/** does the segment a→b pass through r with `pad` around it? Running exactly along the padded edge is allowed: that is how a wire hugs a card. */
export function hits(a, b, r, pad = PAD) {
  const x0 = r.x - pad, y0 = r.y - pad, x1 = r.x + r.w + pad, y1 = r.y + r.h + pad;
  if (a.y === b.y) return a.y > y0 && a.y < y1 && Math.max(a.x, b.x) > x0 && Math.min(a.x, b.x) < x1;
  return a.x > x0 && a.x < x1 && Math.max(a.y, b.y) > y0 && Math.min(a.y, b.y) < y1;
}
const inside = (p, r, pad) => p.x > r.x - pad && p.x < r.x + r.w + pad && p.y > r.y - pad && p.y < r.y + r.h + pad;

/** sorted lattice lines: the obstacles' (thinned when there are too many) and the ends', which are never dropped */
function axis(lines, keep) {
  let s = [...new Set(lines.map(Math.round))].sort((a, b) => a - b);
  if (s.length > MAX_LINES) { const every = Math.ceil(s.length / MAX_LINES); s = s.filter((_, i) => i % every === 0 || i === s.length - 1); }
  return [...new Set([...s, ...keep.map(Math.round)])].sort((a, b) => a - b);
}

/** Drop repeated points and merge runs that carry on in a line. */
export function simplify(pts) {
  const out = [];
  for (const p of pts) {
    const a = out[out.length - 1];
    if (a && Math.abs(a.x - p.x) < .5 && Math.abs(a.y - p.y) < .5) continue;
    const z = out[out.length - 2];
    if (z && ((Math.abs(z.x - a.x) < .5 && Math.abs(a.x - p.x) < .5) || (Math.abs(z.y - a.y) < .5 && Math.abs(a.y - p.y) < .5))) out.pop();
    out.push(p);
  }
  return out.length > 1 ? out : pts.slice(0, 2);
}

/** The cheapest right-angled path from `source`, leaving with heading `exit`, to `target`, entered with heading `arrive`; null when there is none. */
export function routeOrthogonal(source, target, obstacles, exit = DIR.E, arrive = DIR.E, pad = PAD) {
  const stub = stubFor(pad), ox = [], oy = [];
  for (const r of obstacles) { ox.push(r.x - pad, r.x + r.w + pad); oy.push(r.y - pad, r.y + r.h + pad); }
  const X = axis(ox, [source.x, target.x, source.x + stub, source.x - stub, target.x + stub, target.x - stub, (source.x + target.x) / 2]);
  const Y = axis(oy, [source.y, target.y, source.y + stub, source.y - stub, target.y + stub, target.y - stub, (source.y + target.y) / 2]);
  const W = X.length, H = Y.length;
  const at = (arr, v) => arr.indexOf(Math.round(v));
  const sx = at(X, source.x), sy = at(Y, source.y), gx = at(X, target.x), gy = at(Y, target.y);

  // Only the crossings the search touches are tested, and each only once.
  const shut = new Int8Array(W * H).fill(-1);
  const isShut = (ix, iy) => {
    const c = iy * W + ix;
    if (shut[c] < 0) { const p = { x: X[ix], y: Y[iy] }; shut[c] = obstacles.some((r) => inside(p, r, pad)) ? 1 : 0; }
    return shut[c] === 1;
  };
  const cost = new Float64Array(W * H * 4).fill(Infinity), came = new Int32Array(W * H * 4).fill(-1), done = new Uint8Array(W * H * 4);
  const guess = (ix, iy) => Math.abs(X[ix] - X[gx]) + Math.abs(Y[iy] - Y[gy]);

  // a binary heap of [f, state]
  const heap = [];
  const push = (f, k) => {
    heap.push([f, k]);
    for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
      }
    }
    return top;
  };

  const first = (sy * W + sx) * 4 + exit;
  cost[first] = 0; push(guess(sx, sy), first);
  let goal = -1;
  while (heap.length) {
    const k = pop()[1];
    if (done[k]) continue;
    done[k] = 1;
    const d = k & 3, cell = k >> 2, ix = cell % W, iy = (cell - ix) / W;
    if (ix === gx && iy === gy) { goal = k; break; }
    for (let nd = 0; nd < 4; nd++) {
      if (nd === OPP[d]) continue;                       // no turning back: that is what curls at a socket
      const nx = ix + (nd === DIR.E ? 1 : nd === DIR.W ? -1 : 0), ny = iy + (nd === DIR.S ? 1 : nd === DIR.N ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const nk = (ny * W + nx) * 4 + nd;
      if (done[nk]) continue;
      // the two ends may stand in a neighbour's padding
      const last = nx === gx && ny === gy;
      if (last && nd === OPP[arrive]) continue;
      if (!last && !(nx === sx && ny === sy) && isShut(nx, ny)) continue;
      const a = { x: X[ix], y: Y[iy] }, b = { x: X[nx], y: Y[ny] };
      if (obstacles.some((r) => hits(a, b, r, pad))) continue;
      // a wire may turn on the last point, straight into the socket's own run
      const g = cost[k] + Math.abs(b.x - a.x) + Math.abs(b.y - a.y) + (nd === d ? 0 : TURN_COST) + (last && nd !== arrive ? TURN_COST : 0);
      if (g < cost[nk]) { cost[nk] = g; came[nk] = k; push(g + guess(nx, ny), nk); }
    }
  }
  if (goal < 0) return null;
  const pts = [];
  for (let k = goal; k >= 0; k = came[k]) { const cell = k >> 2, ix = cell % W; pts.push({ x: X[ix], y: Y[(cell - ix) / W] }); }
  return simplify(pts.reverse());
}

/**
 * From socket to socket: the straight run off each one, and the route between.
 * `exit` is the heading a wire leaves the source with; `arrive` the heading it
 * is moving in when it enters the target.
 */
export function routeSockets(source, target, obstacles, exit = DIR.E, arrive = DIR.E) {
  // Two sockets facing each other need no search when nothing is between them,
  // and in a gap narrower than both stubs a search would have to loop around
  // to recover the heading it wants.
  if (exit === arrive) {
    const [main, cross] = alongX(exit) ? ['x', 'y'] : ['y', 'x'];
    const gap = (forward(exit) ? 1 : -1) * (target[main] - source[main]);
    const aligned = Math.abs(target[cross] - source[cross]) < ALIGN;
    if (gap > 0 && (aligned || gap <= 2 * STUB)) {
      const mid = (source[main] + target[main]) / 2;
      const a = { ...source, [main]: mid }, b = { ...target, [main]: mid };
      const clear = obstacles.every((r) => r.own || (!hits(source, a, r, 2) && !hits(a, b, r, 2) && !hits(b, target, r, 2)));
      if (clear) return aligned ? [source, { ...target, [cross]: source[cross] }] : [source, a, b, target];
    }
  }
  let pts = null;
  for (const pad of PADS) {
    const s = step(source, exit, stubFor(pad)), t = step(target, OPP[arrive], stubFor(pad));
    const x0 = Math.min(s.x, t.x) - REACH, x1 = Math.max(s.x, t.x) + REACH, y0 = Math.min(s.y, t.y) - REACH, y1 = Math.max(s.y, t.y) + REACH;
    const near = obstacles.filter((r) => r.x < x1 && r.x + r.w > x0 && r.y < y1 && r.y + r.h > y0);
    pts = routeOrthogonal(s, t, near, exit, arrive, pad) ?? (near.length < obstacles.length ? routeOrthogonal(s, t, obstacles, exit, arrive, pad) : null);
    if (pts) break;
  }
  // boxed in on every side: a plain mid-split, never nothing
  if (!pts) { const m = (source.x + target.x) / 2; return simplify([source, { x: m, y: source.y }, { x: m, y: target.y }, target]); }
  // The search works on whole pixels; put its ends back on the sockets' own lines, so the runs into them stay straight.
  const snap = (list, q, dir) => { const c = alongX(dir) ? 'y' : 'x', v = Math.round(q[c]); for (const p of list) { if (p[c] !== v) break; p[c] = q[c]; } };
  snap(pts, source, exit); snap([...pts].reverse(), target, arrive);
  return simplify([source, ...pts, target]);
}

/**
 * The path with softened corners. A step to one side that is too small for two
 * of them is taken as one slow bend instead of a kink. A joint that is not a
 * right angle — straight through, back on itself, or slightly off because a
 * measured socket is fractional — is left as a plain point.
 */
export function toBeveledPath(pts, radius = 14) {
  if (pts.length < 2) return '';
  const f = (v) => Math.round(v * 100) / 100, at = (p) => `${f(p.x)},${f(p.y)}`, sgn = (v) => (Math.abs(v) < ALIGN ? 0 : Math.sign(v));
  const len = (a, b) => Math.hypot(b.x - a.x, b.y - a.y), way = (a, b) => [sgn(b.x - a.x), sgn(b.y - a.y)];
  const right = ([ax, ay], [bx, by]) => (ax === 0) !== (ay === 0) && (bx === 0) !== (by === 0) && (ax === 0) !== (bx === 0);
  let d = `M${at(pts[0])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], p = pts[i], b = pts[i + 1], z = pts[i + 2];
    const from = way(a, p), to = way(p, b);
    if (!right(from, to)) { d += ` L${at(p)}`; continue; }
    if (z && len(p, b) < radius * 1.5) {
      const on = way(b, z);
      if (on[0] === from[0] && on[1] === from[1]) {
        const r = Math.min(radius, len(a, p) / 2, len(b, z) / 2), s = { x: p.x - from[0] * r, y: p.y - from[1] * r }, e = { x: b.x + from[0] * r, y: b.y + from[1] * r };
        d += ` L${at(s)} C${at(p)} ${at(b)} ${at(e)}`; i++; continue;
      }
    }
    const r = Math.min(radius, len(a, p) / 2, len(p, b) / 2);
    d += ` L${f(p.x - from[0] * r)},${f(p.y - from[1] * r)} Q${at(p)} ${f(p.x + to[0] * r)},${f(p.y + to[1] * r)}`;
  }
  return `${d} L${at(pts[pts.length - 1])}`;
}
