// The drawing: where wires run and end, what labels may cover, and that a card
// says its name at any size. Checked on the diagrams this repository ships, so a
// change to the router that makes one of them worse is caught here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NODE_KINDS, NODE_W, PALETTE, arrange, cardFromAfar, cardLayout, estimateHeight, frameTitle, hits, layWires, layout, normalize, textWidth, toSVG } from '../src/index.js';

const root = new URL('../../../', import.meta.url);
const read = (f) => normalize(JSON.parse(fs.readFileSync(new URL(f, root), 'utf8')));
const DOCS = ['examples/shop-platform', 'examples/notes-app', 'examples/local-ai-harness', 'dgv/dia-gramv'].map((f) => [f, arrange(read(`${f}.dgv.json`))]);
const scene = (d, style = 'routed') => ({
  nodes: d.nodes.map((n) => ({ id: n.id, ...n.position, w: NODE_W, h: estimateHeight(n), node: n })),
  edges: d.edges, keep: d.frames.map((f) => frameTitle(f, f.position.x, f.position.y)), style,
});
const meet = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;

for (const [name, d] of DOCS) for (const [how, doc] of [['as saved', d], ['laid out down', layout(d)], ['laid out across', layout(d, {}, { direction: 'LR' })]]) {
  test(`${name}, ${how}: no wire runs under a card, no label covers one`, () => {
    const s = scene(doc), { wires } = layWires(s);
    assert.equal(wires.size, doc.edges.length, 'every wire is drawn');
    const said = [];
    for (const w of wires.values()) {
      for (let i = 1; i < w.pts.length; i++) for (const n of s.nodes) assert.ok(!hits(w.pts[i - 1], w.pts[i], n, -8), `${w.id} runs under ${n.id}`);
      if (!w.label) continue;
      for (const n of s.nodes) assert.ok(!meet(w.label, n), `the label of ${w.id} covers ${n.id}`);
      for (const [id, other] of said) assert.ok(!meet(w.label, other), `the labels of ${w.id} and ${id} overlap`);
      said.push([w.id, w.label]);
    }
  });
}

test('a wire that names a port ends on that port’s row, in every style', () => {
  const [, d] = DOCS[0];
  for (const style of ['routed', 'floating', 'straight']) {
    const s = scene(d, style), { wires } = layWires(s);
    let bound = 0;
    for (const e of d.edges) {
      if (!e.targetPort) continue;
      const n = s.nodes.find((x) => x.id === e.target), row = cardLayout(n.node, n.w, n.h).ports.find((r) => r.left?.id === e.targetPort || r.right?.id === e.targetPort);
      assert.ok(row, `${e.target} has a row for ${e.targetPort}`);
      assert.ok(Math.abs(wires.get(e.id).t.y - (n.y + row.y)) < 1, `${style}: ${e.id} ends at the height of ${e.target}.${e.targetPort}`);
      bound++;
    }
    assert.ok(bound > 10, 'the example binds most of its wires');
  }
});

test('while cards are dragged, the wires between them go along and the rest stay', () => {
  const [, d] = DOCS[0], s = scene(d), before = layWires(s), moved = new Set(['orders', 'payments']);
  const after = layWires({ ...s, nodes: s.nodes.map((n) => (moved.has(n.id) ? { ...n, x: n.x + 36, y: n.y + 24 } : n)) }, before);
  for (const e of d.edges) {
    const a = before.wires.get(e.id), b = after.wires.get(e.id), ends = [e.source, e.target].filter((id) => moved.has(id)).length;
    if (ends === 0) assert.equal(b.d, a.d, `${e.id} has nothing to do with it`);
    if (ends === 2) { assert.deepEqual(b.along.map((p) => [p.x, p.y]), a.along.map((p) => [p.x + 36, p.y + 24])); assert.notEqual(b.d, a.d); }
  }
});

test('a document that says nothing about places is laid out; one that does is left alone', () => {
  const bare = read('examples/shop-platform.dgv.json');
  for (const x of [...bare.nodes, ...bare.frames]) { delete x.position; delete x.size; }
  const placed = arrange(bare), cards = scene(placed).nodes;
  cards.forEach((a, i) => cards.slice(i + 1).forEach((b) => assert.ok(!meet(a, b), `${a.id} and ${b.id} overlap`)));
  const [, saved] = DOCS[0];
  assert.deepEqual(arrange(saved).nodes.map((n) => n.position), saved.nodes.map((n) => n.position));
});

test('from afar a card still says its whole name, inside itself', () => {
  for (const kind of Object.keys(NODE_KINDS)) for (const label of ['API', 'Payments adapter', 'Write-ahead-log shipper', 'Recommender', 'Services that talk to the outside world']) {
    const n = { id: 'n', kind, label, status: 'wip' }, h = estimateHeight(n), { name, tile } = cardFromAfar(n, NODE_W, h);
    assert.equal(name.lines.join('').replace(/\s/g, ''), label.replace(/\s/g, ''), `${kind}: nothing of "${label}" is lost`);
    for (const line of name.lines) assert.ok(name.x + textWidth(line, 'forma-600', name.size) <= NODE_W, `${kind}: "${line}" fits`);
    assert.ok(name.y >= 0 && name.y + name.lines.length * name.line <= h && tile.y >= 0, `${kind}: "${label}" fits in height`);
    assert.ok(name.size > 14 || label.length > 30, `${kind}: "${label}" is readable, not ${name.size}px`);
  }
});

test('a label that sticks out of the last card is still in the picture', () => {
  const box = (svg) => svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  const node = (id, y) => ({ id, kind: 'service', label: id, position: { x: 0, y } });
  const d = { dgv: 1, meta: { title: 't' }, frames: [], nodes: [node('a', 0), node('b', 200), node('c', 400)], edges: [{ id: 'e', source: 'a', target: 'c', label: 'a rather long thing that is said here', protocol: 'https' }] };
  const { wires } = layWires(scene(normalize(d))), l = wires.get('e').label, [x, , w] = box(toSVG(d));
  // the picture starts 32 to the left of the first card
  assert.ok(l.x + 32 >= x && l.x + l.w + 32 <= x + w, 'the label is inside the crop');
});

test('an export wears the kit’s own colours', () => {
  const css = fs.readFileSync(new URL('packages/viewer/vendor/neuronkit/css/tokens.css', root), 'utf8');
  const light = css.indexOf('[data-theme="light"] {'), of = (part, k) => part.match(new RegExp(`--${k}:\\s*(#[0-9A-Fa-f]{6})`))?.[1].toUpperCase();
  const face = (part) => part.match(/--face: linear-gradient\((#\w+), (#\w+)\) padding-box, linear-gradient\((#\w+), (#\w+)\)/).slice(1).map((c) => c.toUpperCase());
  for (const [theme, part] of [['dark', css.slice(0, light)], ['light', css.slice(light)]]) {
    const P = PALETTE[theme], up = (c) => c.toUpperCase();
    for (const [key, token] of [['bg', 'bg'], ['text', 'text'], ['muted', 'muted'], ['wire', 'dim'], ['faint', 'faint'], ['line', 'line'], ['line2', 'line2']]) assert.equal(up(P[key]), of(part, token), `${theme} ${key} is the kit's --${token}`);
    assert.deepEqual([...P.face, ...P.edge].map(up), face(part), `${theme} face and lit edge`);
  }
});

test('the vendored kit asks for nothing by a versioned address', () => {
  // `@import "x.css?v=12"` is how the kit busts its own caches; bundled, it doubles or loses the file
  const dir = new URL('packages/viewer/vendor/neuronkit/css/', root);
  for (const f of fs.readdirSync(dir, { recursive: true })) if (String(f).endsWith('.css')) assert.ok(!/\?v=/.test(fs.readFileSync(new URL(String(f), dir), 'utf8')), `${f} has a ?v= address`);
});
