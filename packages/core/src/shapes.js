/**
 * The outline of each node kind, and the hardware drawn on it.
 *
 * Every kind is a small machine part — a browser window, a punched card, a
 * memory stick, a length of pipe — so a card can be told from across the canvas
 * before its label can be read. The outline carries that; the marks (title-bar
 * dots, contact pads, rack slots) finish it. Nothing here is a colour: the part
 * is the kind, colour stays free to say the state.
 *
 * Lives in core because two things draw it: the canvas card and the SVG
 * snapshot. If they each kept their own copy the exported picture would drift
 * from the one on screen, which is the whole point of exporting it.
 */
const r2 = (v) => Math.round(v * 100) / 100;

// How far a corner's Bézier handles reach towards the corner point. The kit's
// corners are continuous (a squircle): the edge starts to bend while it still
// looks straight. One cubic with its handles nine tenths of the way in is that
// curve; .55 would be a quarter circle.
const SQUIRCLE = .909, ROUND = .5523;

/** A closed polygon with softened corners. Each point is [x, y, radius = 0, curve = squircle]. */
function poly(pts) {
  const n = pts.length;
  return pts.map(([x, y, r = 0, k = SQUIRCLE], i) => {
    const cmd = i ? 'L' : 'M';
    if (!r) return `${cmd}${r2(x)},${r2(y)}`;
    const away = ([ax, ay]) => { const l = Math.hypot(ax - x, ay - y) || 1; return (reach) => `${r2(x + ((ax - x) / l) * reach)},${r2(y + ((ay - y) / l) * reach)}`; };
    const a = away(pts[(i + n - 1) % n]), b = away(pts[(i + 1) % n]);
    return `${cmd}${a(r)} C${a(r * (1 - k))} ${b(r * (1 - k))} ${b(r)}`;
  }).join(' ') + ' Z';
}
const box = (x, y, w, h, r, k) => poly([[x, y, r, k], [x + w, y, r, k], [x + w, y + h, r, k], [x, y + h, r, k]]);
const dot = (cx, cy, r) => `M${r2(cx - r)},${r2(cy)} a${r},${r} 0 1 0 ${2 * r},0 a${r},${r} 0 1 0 ${-2 * r},0 Z`;
const bar = (x, y, w, h) => { const r = Math.min(w, h) / 2; return box(x, y, w, h, r, ROUND); };

const R = 20;          // the card's corner: the kit's 10px radius, continuous
const DOME = 9;        // half the depth of a drum's lid and of a pipe's mouth
const POINT = 12;      // how far a hexagon's sides come to a point
const CAP = 30;        // the capsule's corner
const TAB = 88, LIP = 8;

/** What each part needs on top of a card's own padding: [top, right, bottom, left]. */
const INSET = {
  window: [15, 0, 0, 0], device: [6, 0, 7, 0], capsule: [1, 4, 1, 2], drum: [12, 0, 4, 0], memory: [0, 0, 9, 0],
  folder: [LIP, 0, 0, 0], pipe: [0, 16, 0, 7], hexagon: [0, 7, 0, 7], sidecar: [0, 0, 0, 12], rack: [0, 12, 0, 12],
};
const NONE = [0, 0, 0, 0];
export const shapeInset = (shape) => INSET[shape] ?? NONE;

/** The outline as one SVG path, for a card of w × h. */
export function shapePath(shape, w, h) {
  switch (shape) {
    // a phone: the roundest corners of the set
    case 'device': return box(0, 0, w, h, 34);
    // a surface others plug into: a capsule with straight sides
    case 'capsule': { const c = Math.min(CAP, h / 2); return box(0, 0, w, h, c, .62); }
    // a building brick: two studs on its top edge
    case 'brick': {
      const stud = (x) => [[x, 0], [x, -5, 2], [x + 26, -5, 2], [x + 26, 0]];
      return poly([[0, 0, R], ...stud(24), ...stud(60), [w, 0, R], [w, h, R], [0, h, R]]);
    }
    // a punched card: one corner cut, so it can only go in one way round
    case 'punchcard': return poly([[0, 0, 14], [w - 18, 0, 5], [w, 18, 5], [w, h, 14], [0, h, 14]]);
    // a gear rack: the card that keeps something turning
    case 'gear': {
      const n = 9, pitch = 16, x0 = w / 2 - (n * pitch - 8) / 2, teeth = [];
      for (let i = n - 1; i >= 0; i--) { const x = x0 + i * pitch; teeth.push([x + 9, h], [x + 7, h + 5, 1.5], [x + 1, h + 5, 1.5], [x - 1, h]); }
      return poly([[0, 0, R], [w, 0, R], [w, h, R], ...teeth, [0, h, R]]);
    }
    case 'drum': return `M0,${DOME} A${w / 2},${DOME} 0 0 1 ${w},${DOME} V${r2(h - DOME)} A${w / 2},${DOME} 0 0 1 0,${r2(h - DOME)} Z`;
    // a memory stick: contacts along the bottom, and the key notch between them
    case 'memory': { const x = r2(w * .4); return poly([[0, 0, 14], [w, 0, 14], [w, h, 8], [x + 9, h, 1], [x + 9, h - 7, 2], [x, h - 7, 2], [x, h, 1], [0, h, 8]]); }
    case 'folder': return poly([[0, 0, 14], [TAB, 0, 7], [TAB + LIP, LIP, 5], [w, LIP, R], [w, h, R], [0, h, R]]);
    // a length of pipe, its open end to the right
    case 'pipe': return `M${DOME},0 H${w - DOME} A${DOME},${r2(h / 2)} 0 0 1 ${w - DOME},${r2(h)} H${DOME} A${DOME},${r2(h / 2)} 0 0 1 ${DOME},0 Z`;
    case 'hexagon': return poly([[POINT, 0, 6], [w - POINT, 0, 6], [w, h / 2, 7], [w - POINT, h, 6], [POINT, h, 6], [0, h / 2, 7]]);
    // a smaller part clipped to the side of the card
    case 'sidecar': return `${poly([[0, 0, 9], [9, 0, 2], [9, h, 2], [0, h, 9]])} ${poly([[13, 0, 5], [w, 0, R], [w, h, R], [13, h, 5]])}`;
    case 'chip': return box(0, 0, w, h, 12);
    case 'rack': return box(0, 0, w, h, 8);
    // the window in a card that holds the kind's glyph
    case 'tile': return box(0, 0, w, h, 12);
    default: return box(0, 0, w, h, R);
  }
}

/**
 * The hardware on the outline, as paths with the way each is drawn:
 *   line  a printed line (control edge)    hair  a fainter one (structure)
 *   ink   a small filled part              cut   a hole through to the canvas
 */
export function shapeMarks(shape, w, h) {
  switch (shape) {
    case 'window': return [{ t: 'hair', d: `M0,15.5 H${w}` }, { t: 'ink', d: `${dot(13, 8, 2)} ${dot(20, 8, 2)} ${dot(27, 8, 2)}` }];
    case 'device': return [{ t: 'ink', d: `${bar(w / 2 - 20, 5.5, 40, 3)} ${bar(w / 2 - 34, h - 7.5, 68, 2.5)}` }];
    case 'punchcard': { let d = ''; for (let i = 0; i < 8; i++) if (i !== 2 && i !== 5) d += `${box(w - 78 + i * 6, 5, 2, 4.5, 0)} `; return [{ t: 'ink', d: d.trim() }]; }
    case 'drum': return [{ t: 'line', d: `M0,${DOME} A${w / 2},${DOME} 0 0 0 ${w},${DOME}` }];
    case 'memory': {
      const x = w * .4; let d = '';
      for (let i = 14; i < w - 14; i += 7) if (i + 4 < x - 3 || i > x + 12) d += `${box(i, h - 7.5, 3.5, 5, .8)} `;
      return [{ t: 'ink', d: d.trim() }];
    }
    case 'pipe': return [{ t: 'line', d: `M${w - DOME},0 A${DOME},${r2(h / 2)} 0 0 0 ${w - DOME},${r2(h)}` }];
    case 'sidecar': return [{ t: 'line', d: `M9,${r2(h * .5 - 7)} h4 M9,${r2(h * .5 + 7)} h4` }];
    // pins stand off the long edges, and leave the middle clear for a wire to land
    case 'chip': {
      let d = '';
      for (const y of [-4.5, h + .5]) for (let i = 0; i < 5; i++) d += `${box(22 + i * 11, y, 4, 4, .8)} ${box(w - 26 - i * 11, y, 4, 4, .8)} `;
      return [{ t: 'ink', d: `${d}${dot(w - 11, 10.5, 1.8)}` }];
    }
    case 'rack': return [
      { t: 'hair', d: `M12.5,0 V${r2(h)} M${w - 12.5},0 V${r2(h)}` },
      { t: 'cut', d: [4.5, w - 7.5].map((x) => `${bar(x, 11, 3, 8)} ${bar(x, 27, 3, 8)}`).join(' ') },
    ];
    default: return [];
  }
}

/**
 * How far inside the card's box the outline really is, where a wire comes in —
 * a pipe's mouth curves and a hexagon's sides slant, and a socket belongs on
 * the edge the eye sees. `along` runs down the side, or across the top.
 */
export function edgeInset(shape, side, w, h, along) {
  // a folded group has two plates behind it, down and to the right: a wire stops at the last one
  if (shape === 'stack') return side === 'right' || side === 'bottom' ? -10 : 0;
  if (shape === 'gear' && side === 'bottom') return Math.abs(along - w / 2) < 72 ? -5 : 0;
  if (side === 'left' || side === 'right') {
    const off = Math.min(1, Math.abs(along - h / 2) / (h / 2));
    if (shape === 'hexagon') return POINT * off;
    if (shape === 'pipe') return DOME * (1 - Math.sqrt(1 - off * off));
    if (shape === 'capsule') { const d = Math.min(along, h - along), c = Math.min(CAP, h / 2); return d >= c ? 0 : (c - Math.sqrt(c * c - (c - d) ** 2)) * .8; }
    return 0;
  }
  if (shape === 'drum') return DOME * (1 - Math.sqrt(Math.max(0, 1 - ((along - w / 2) / (w / 2)) ** 2)));
  if (shape === 'folder' && side === 'top') return along > TAB + LIP ? LIP : along > TAB ? along - TAB : 0;
  return 0;
}
