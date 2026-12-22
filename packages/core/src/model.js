/**
 * Pure helpers over a DGV document. No IO, no DOM — shared by MCP + viewer.
 */
import { NODE_KINDS } from './catalog.js';
import { describeChange } from './history.js';

export const NODE_W = 260;          // card width the viewer renders
export const NODE_H_MIN = 64;       // card with only a label

export function emptyDiagram(title, description = '') {
  return {
    dgv: 1,
    meta: { title, description, updated: today(), colorBy: 'kind' },
    frames: [],
    nodes: [],
    edges: [],
  };
}

export function today() { return new Date().toISOString().slice(0, 10); }

/** Fill defaults so every consumer can rely on arrays + kinds existing. */
export function normalize(doc) {
  const d = { dgv: 1, meta: { title: 'Untitled', ...(doc.meta ?? {}) }, frames: [], nodes: [], edges: [], ...doc };
  d.frames = (d.frames ?? []).map((f) => ({ tone: 'neutral', ...f }));
  d.nodes = (d.nodes ?? []).map((n) => ({ ports: [], tags: [], ...n }));
  d.edges = (d.edges ?? []).map((e) => ({ kind: e.kind ?? defaultEdgeKind(e), ...e }));
  return d;
}

function defaultEdgeKind(e) {
  const p = (e.protocol ?? '').toLowerCase();
  if (['sql', 'redis', 's3', 'fs', 'smb'].includes(p)) return 'data';
  if (['kafka', 'nats', 'amqp', 'mqtt', 'sse', 'ws'].includes(p)) return 'async';
  if (p === 'import') return 'import';
  return 'sync';
}

/** Padding the viewer gives a card, top + bottom, by silhouette (a dome or a header needs more). */
const PAD_V = { cylinder: 38, hexagon: 28, skew: 28, diamond: 28, window: 44, tab: 34, folder: 36, chevron: 28, device: 42 };

/**
 * Card height before the viewer has measured it: the card's own padding, the
 * kind row, the label, then a line of sublabel, the port tags (which wrap) and
 * the note — each at the height the viewer's type gives it. Measured heights
 * replace this on the canvas; it matters wherever nothing has been drawn yet
 * (the first layout, `dgv export`, a snapshot of a file straight from the agent).
 */
export function estimateHeight(n) {
  const shape = NODE_KINDS[n.kind]?.shape;
  let h = (PAD_V[shape] ?? 28) + 16 + 17;       // padding · kind row · label
  if (n.sublabel) h += 2 + 16 * Math.max(1, Math.ceil(String(n.sublabel).length / 40));
  if (n.ports?.length) {
    // chips are ~5.7px a character plus 24px of pin and padding, wrapped at the card's inner width
    let rows = 1, x = 0;
    for (const p of n.ports) {
      const w = (String(p.id).length + (p.protocol ? String(p.protocol).length + 1 : 0)) * 5.7 + 24 + 4;
      if (x && x + w > NODE_W - 24) { rows++; x = 0; }
      x += w;
    }
    h += 8 + rows * 18 + (rows - 1) * 4;
  }
  if (n.note) h += 8 + 17 * Math.min(3, Math.ceil(String(n.note).length / 40));
  return Math.max(NODE_H_MIN, Math.round(h));
}

export function indexes(doc) {
  return {
    node: new Map(doc.nodes.map((n) => [n.id, n])),
    frame: new Map(doc.frames.map((f) => [f.id, f])),
    edge: new Map(doc.edges.map((e) => [e.id, e])),
  };
}

/** Adjacency: id → { in: edges[], out: edges[] } */
export function adjacency(doc) {
  const adj = new Map();
  const get = (id) => { if (!adj.has(id)) adj.set(id, { in: [], out: [] }); return adj.get(id); };
  for (const n of doc.nodes) get(n.id);
  for (const e of doc.edges) { get(e.source).out.push(e); get(e.target).in.push(e); }
  return adj;
}

/** Depth of a frame in the parent chain (0 = root). Cycle-safe. */
export function frameDepth(doc, fid) {
  const byId = new Map(doc.frames.map((f) => [f.id, f]));
  let d = 0, cur = byId.get(fid); const seen = new Set();
  while (cur?.parent && !seen.has(cur.id)) { seen.add(cur.id); cur = byId.get(cur.parent); d++; }
  return d;
}

/**
 * Upsert by id: merge partial objects into existing ones, append new ones.
 * `remove` deletes by id and drops edges whose endpoints vanish and nodes
 * whose frame vanishes (they become frameless, not deleted).
 */
/**
 * Make a patch safe to apply. Existing elements may be patched by id alone —
 * one field at a time is the normal case for an agent — but a NEW node needs a
 * kind and a NEW edge needs both ends, and the error names the element rather
 * than letting a half-made node into the file for lint to complain about later.
 * Fills the defaults apply always had: edge id from its ends, frame label from
 * its id. Returns a new patch; the caller's object is untouched.
 */
export function preparePatch(doc, patch = {}) {
  const has = (list, id) => (list ?? []).some((x) => x.id === id);
  const out = { ...patch };
  out.nodes = (patch.nodes ?? []).map((n) => {
    if (!has(doc.nodes, n.id) && !n.kind) throw new Error(`node "${n.id}" is new: kind is required (see dgv_catalog)`);
    return { ...n };
  });
  out.edges = (patch.edges ?? []).map((e) => {
    const id = e.id ?? (e.source && e.target ? `${e.source}-${e.target}` : undefined);
    if (!id) throw new Error('an edge needs source and target (or an id, to patch an existing one)');
    if (!has(doc.edges, id) && !(e.source && e.target)) throw new Error(`edge "${id}" is new: source and target are required`);
    return { ...e, id };
  });
  out.frames = (patch.frames ?? []).map((f) => (!f.label && !has(doc.frames, f.id) ? { ...f, label: f.id } : { ...f }));
  return out;
}

export function applyPatch(doc, patch = {}) {
  const d = normalize(structuredClone(doc));
  const changed = { frames: 0, nodes: 0, edges: 0, removed: 0 };
  const merge = (list, items, key) => {
    for (const it of items ?? []) {
      if (!it?.id) continue;
      const i = list.findIndex((x) => x.id === it.id);
      if (i >= 0) list[i] = { ...list[i], ...it };
      else list.push(it);
      changed[key]++;
    }
  };
  if (patch.meta) d.meta = { ...d.meta, ...patch.meta };
  merge(d.frames, patch.frames, 'frames');
  merge(d.nodes, patch.nodes, 'nodes');
  merge(d.edges, patch.edges, 'edges');

  const rm = patch.remove ?? {};
  const rmSet = (a) => new Set(a ?? []);
  const rmF = rmSet(rm.frames), rmN = rmSet(rm.nodes), rmE = rmSet(rm.edges);
  if (rmF.size) {
    d.frames = d.frames.filter((f) => !rmF.has(f.id));
    for (const f of d.frames) if (f.parent && rmF.has(f.parent)) delete f.parent;
    for (const n of d.nodes) if (n.frame && rmF.has(n.frame)) delete n.frame;
  }
  if (rmN.size) d.nodes = d.nodes.filter((n) => !rmN.has(n.id));
  const nodeIds = new Set(d.nodes.map((n) => n.id));
  d.edges = d.edges.filter((e) => !rmE.has(e.id) && nodeIds.has(e.source) && nodeIds.has(e.target));
  changed.removed = rmF.size + rmN.size + rmE.size;

  d.meta.updated = today();
  return { doc: d, changed };
}

/**
 * Give a position to every node/frame that lacks one, without moving anything
 * that already has one. New nodes stack under the last member of their frame
 * (or under the diagram's bottom edge when frameless). Frames get a size that
 * wraps their members.
 */
export function placeUnpositioned(doc) {
  const d = normalize(doc);
  const byFrame = new Map();
  for (const n of d.nodes) {
    const k = n.frame ?? '';
    if (!byFrame.has(k)) byFrame.set(k, []);
    byFrame.get(k).push(n);
  }
  const GAP = 40, PAD = 48, TOP = 56;
  let placed = 0;
  for (const [fid, members] of byFrame) {
    const have = members.filter((n) => n.position);
    const need = members.filter((n) => !n.position);
    if (!need.length) continue;
    const frame = d.frames.find((f) => f.id === fid);
    let x, y;
    if (have.length) {
      x = Math.min(...have.map((n) => n.position.x));
      y = Math.max(...have.map((n) => n.position.y + estimateHeight(n))) + GAP;
    } else if (frame?.position) {
      x = frame.position.x + PAD; y = frame.position.y + TOP;
    } else {
      // brand new frame or loose nodes: to the right of everything placed so far
      const all = [...d.nodes.filter((n) => n.position), ...d.frames.filter((f) => f.position && f.size)];
      x = all.length ? Math.max(...all.map((o) => o.position.x + (o.size?.width ?? NODE_W))) + 120 : 0;
      y = 0;
      if (frame) { frame.position = { x: x - PAD, y: y - TOP }; x = frame.position.x + PAD; y = frame.position.y + TOP; }
    }
    for (const n of need) { n.position = { x, y }; y += estimateHeight(n) + GAP; placed++; }
  }
  // frames: position + size wrap members (grow only)
  for (const f of d.frames) {
    const members = d.nodes.filter((n) => n.frame === f.id && n.position);
    const kids = d.frames.filter((k) => k.parent === f.id && k.position && k.size);
    const boxes = [
      ...members.map((n) => ({ x: n.position.x, y: n.position.y, w: NODE_W, h: estimateHeight(n) })),
      ...kids.map((k) => ({ x: k.position.x, y: k.position.y, w: k.size.width, h: k.size.height })),
    ];
    if (!boxes.length) { if (!f.position) f.position = { x: 0, y: 0 }; if (!f.size) f.size = { width: 360, height: 200 }; continue; }
    const minX = Math.min(...boxes.map((b) => b.x)) - PAD, minY = Math.min(...boxes.map((b) => b.y)) - TOP;
    const maxX = Math.max(...boxes.map((b) => b.x + b.w)) + PAD, maxY = Math.max(...boxes.map((b) => b.y + b.h)) + PAD;
    if (!f.position) f.position = { x: minX, y: minY };
    else f.position = { x: Math.min(f.position.x, minX), y: Math.min(f.position.y, minY) };
    const w = maxX - f.position.x, h = maxY - f.position.y;
    f.size = { width: Math.max(f.size?.width ?? 0, w), height: Math.max(f.size?.height ?? 0, h) };
  }
  return { doc: d, placed };
}

/** Human-readable summary (what an agent reads instead of the raw JSON). */
export function outline(doc) {
  const d = normalize(doc);
  const lines = [`# ${d.meta.title}`];
  if (d.meta.description) lines.push(d.meta.description);
  lines.push(`frames ${d.frames.length} · nodes ${d.nodes.length} · edges ${d.edges.length} · updated ${d.meta.updated ?? '?'}`, '');
  const flagLines = (it) => (it.flags ?? []).map((f) => `  ⚑ ${f.kind ?? 'issue'}: ${f.title}${f.fix ? ` → ${f.fix}` : ''}`);
  const nodeLine = (n) => {
    const bits = [`- ${n.id} [${n.kind}] ${n.label}`];
    if (n.sublabel) bits.push(`— ${n.sublabel}`);
    if (n.tech) bits.push(`(${n.tech})`);
    if (n.status) bits.push(`{${n.status}}`);
    if (n.ports?.length) bits.push('ports: ' + n.ports.map((p) => `${p.id}${p.protocol ? ':' + p.protocol : ''}${p.dir ? '/' + p.dir : ''}`).join(', '));
    return [bits.join(' '), ...flagLines(n)].join('\n');
  };
  const roots = d.frames.filter((f) => !f.parent);
  const walk = (f, depth) => {
    lines.push(`${'#'.repeat(Math.min(6, depth + 2))} frame ${f.id}: ${f.label}`, ...flagLines(f));
    for (const n of d.nodes.filter((n) => n.frame === f.id)) lines.push(nodeLine(n));
    for (const k of d.frames.filter((k) => k.parent === f.id)) walk(k, depth + 1);
  };
  for (const f of roots) walk(f, 0);
  const loose = d.nodes.filter((n) => !n.frame || !d.frames.some((f) => f.id === n.frame));
  if (loose.length) { lines.push('## (no frame)'); for (const n of loose) lines.push(nodeLine(n)); }
  lines.push('', '## edges');
  for (const e of d.edges) {
    const parts = [`- ${e.id}: ${e.source} → ${e.target}`, `[${e.kind}${e.protocol ? ' ' + e.protocol : ''}]`];
    if (e.label) parts.push(e.label);
    if (e.targetPort || e.sourcePort) parts.push(`ports ${e.sourcePort ?? '·'}→${e.targetPort ?? '·'}`);
    if (e.payload) parts.push(`payload: ${e.payload}`);
    lines.push(parts.join(' '), ...flagLines(e));
  }
  const open = countFlags(d);
  if (open) lines.push('', `## flags: ${open} open — architecture judgements awaiting a fix or dgv_resolve (marked ⚑ above)`);
  const hist = d.history ?? [];
  if (hist.length) {
    lines.push('', `## recent changes (${hist.length} on record)`);
    for (const e of hist.slice(-8).reverse()) lines.push(`- ${e.at.slice(0, 16).replace('T', ' ')} ${e.by} · ${e.id}: ${describeChange(e)}`);
  }
  return lines.join('\n');
}

export function countFlags(doc) {
  let n = 0;
  for (const list of [doc.frames ?? [], doc.nodes ?? [], doc.edges ?? []]) for (const it of list) n += it.flags?.length ?? 0;
  return n;
}

/** The element (frame, node or edge) with this id, and which list it is in. */
export function findElement(doc, id) {
  for (const type of ['nodes', 'edges', 'frames']) {
    const it = (doc[type] ?? []).find((x) => x.id === id);
    if (it) return { type: type.slice(0, -1), item: it };
  }
  return null;
}

/**
 * Raise a flag on an element. Returns a new doc; the flag gets the next free
 * id on that element (f1, f2, …) unless one is given.
 */
export function raiseFlag(doc, on, flag) {
  const d = normalize(structuredClone(doc));
  const hit = findElement(d, on);
  if (!hit) throw new Error(`no node, edge or frame with id "${on}"`);
  if (!flag?.title?.trim()) throw new Error('a flag needs a title: one line saying what is wrong');
  const flags = hit.item.flags ?? [];
  let id = flag.id;
  if (!id) { let i = flags.length + 1; while (flags.some((f) => f.id === `f${i}`)) i++; id = `f${i}`; }
  if (flags.some((f) => f.id === id)) throw new Error(`"${on}" already has a flag "${id}"`);
  const clean = Object.fromEntries(Object.entries({ id, kind: flag.kind ?? 'issue', title: flag.title.trim(), note: flag.note, fix: flag.fix, by: flag.by ?? 'agent', at: flag.at ?? new Date().toISOString() }).filter(([, v]) => v != null && v !== ''));
  hit.item.flags = [...flags, clean];
  return { doc: d, flag: clean, on: hit };
}

/** Resolve (remove) a flag. With no flag id, the element's only flag; several → an error naming them. */
export function resolveFlag(doc, on, flagId) {
  const d = normalize(structuredClone(doc));
  const hit = findElement(d, on);
  if (!hit) throw new Error(`no node, edge or frame with id "${on}"`);
  const flags = hit.item.flags ?? [];
  if (!flags.length) throw new Error(`"${on}" has no flags`);
  let target;
  if (flagId) { target = flags.find((f) => f.id === flagId); if (!target) throw new Error(`"${on}" has no flag "${flagId}" — it has: ${flags.map((f) => f.id).join(', ')}`); }
  else if (flags.length === 1) target = flags[0];
  else throw new Error(`"${on}" has ${flags.length} flags — say which: ${flags.map((f) => `${f.id} (${f.title})`).join(', ')}`);
  hit.item.flags = flags.filter((f) => f !== target);
  if (!hit.item.flags.length) delete hit.item.flags;
  return { doc: d, flag: target, on: hit };
}

export function kindColor(kind) { return NODE_KINDS[kind]?.color ?? '#8a8580'; }
