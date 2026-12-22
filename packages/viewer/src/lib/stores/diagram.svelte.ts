/**
 * The one store. Holds the open diagram as Svelte Flow nodes/edges, tracks
 * dirtiness explicitly (Svelte Flow rewrites the arrays on select/drag, so
 * "array changed" ≠ "content changed"), lints continuously, saves to disk.
 */
import { lint, layout, collapseView, toSVG, NODE_KINDS, applyPatch, emptyDiagram } from '@dgv/core';
import { toast } from 'neuronkit';
import { api, type DiagramInfo } from '../api';
import { toFlow, fromFlow, absPos, nodeW, nodeH, isFrame, isMaster, type FNode, type FEdge, type NodeData, type FrameData, type EdgeData, type Flag } from '../model/flow';
import { hl, EDGE_STYLES, DEFAULT_EDGE_STYLE } from './hl.svelte';
import { ui } from './ui.svelte';

export type Sel = { type: 'node' | 'frame' | 'edge'; id: string } | null;
type Snap = { nodes: FNode[]; edges: FEdge[]; meta: any };
export type Diag = { code: string; severity: 'error' | 'warning' | 'info'; message: string; subject: any; fixes: string[]; flag?: Flag };
export type HistEntry = { at: string; by: string; type: string; id: string; op: string; kind?: string; label?: string; to?: string; fields?: { field: string; from?: string; to?: string }[]; flag?: { id: string; kind?: string; title: string } };

const PAD = 40, TOP = 52;
/** what is wrong with one element: the worst of it, and what was said */
export type Trouble = { severity: 'error' | 'warning'; said: string[] };

class DiagramStore {
  list = $state<DiagramInfo[]>([]);
  name = $state<string | null>(null);
  meta = $state<any>({ title: '' });
  nodes = $state.raw<FNode[]>([]);
  edges = $state.raw<FEdge[]>([]);
  dirty = $state(false);
  saveState = $state<'saved' | 'saving' | 'error'>('saved');
  selected = $state<Sel>(null);
  externalChange = $state(false);
  error = $state<string | null>(null);
  dir = $state<string>('');
  private lastSave = 0;
  // undo: `committed` is the state as of the last touch(); touch() pushes it
  // before adopting the new state, so order of mutate/touch never matters.
  private past: Snap[] = []; private future: Snap[] = []; private committed: Snap | null = null; private lastTouch = 0;
  canUndo = $state(false); canRedo = $state(false);
  // Folded frames. Purely a way of looking: never saved, never linted, never
  // part of `doc`. Two people reading the same file must not fight over each
  // other's folds, and the linter must keep seeing the real graph.
  collapsed = $state.raw<Set<string>>(new Set());
  private viewNodes = $state.raw<FNode[]>([]);
  private viewEdges = $state.raw<FEdge[]>([]);
  // The folded view has its OWN layout, kept here and nowhere near the file.
  // It is not the document's layout with frames swapped out: those positions
  // were chosen for 35 cards and leave 7 marooned across a canvas sized for
  // what they replaced. Laying out the document never moves these, and moving
  // these never touches the document.
  private viewPos = $state.raw<Record<string, { x: number; y: number }>>({});
  private viewDir = $state<'TB' | 'LR' | null>(null);   // set when layout is pressed while folded

  // History is the server's: computed from the diff on every save and read
  // back — this store never writes it. "New" means newer than the last time
  // the history was opened here, and not made from this keyboard.
  history = $state.raw<HistEntry[]>([]);
  private seenAt = $state('');
  private flagSeen = $state.raw<Set<string>>(new Set());
  newCount = $derived(this.history.filter((e) => this.isNew(e)).length);
  recentIds = $derived.by(() => { const s = new Set<string>(); for (const e of this.history) if (this.isNew(e)) s.add(e.id); return s; });

  // $state.snapshot on meta is load-bearing: layout() and applyPatch() start
  // with structuredClone, and the browser refuses to clone a Svelte state
  // proxy (DataCloneError) — which threw inside relayout and inside the fold,
  // taking every node off the canvas. Node's structuredClone tolerates the
  // proxy, so this only ever failed in a browser.
  doc = $derived.by(() => fromFlow(this.nodes, this.edges, $state.snapshot(this.meta)));
  diagnostics = $derived.by<Diag[]>(() => {
    if (!this.name) return [];
    try { return lint(this.doc) as Diag[]; } catch (e) { return [{ code: 'internal', severity: 'error', message: String(e), subject: {}, fixes: [] }]; }
  });
  private troubles = $derived.by(() => {
    const m = new Map<string, Trouble>();
    for (const d of this.diagnostics) if (d.severity !== 'info' && d.subject?.id) {
      const t = m.get(d.subject.id) ?? m.set(d.subject.id, { severity: d.severity, said: [] }).get(d.subject.id)!;
      if (d.severity === 'error') t.severity = 'error';
      t.said.push(d.message);
    }
    return m;
  });
  /** What is wrong with an element. A folded frame answers for its members too: folding must not hide a problem. */
  trouble(id: string, members: string[] = []): Trouble | undefined {
    const all = [id, ...members].flatMap((k) => this.troubles.get(k) ?? []);
    if (all.length < 2) return all[0];
    return { severity: all.some((t) => t.severity === 'error') ? 'error' : 'warning', said: all.flatMap((t) => t.said) };
  }

  // ---- loading -------------------------------------------------------
  loaded = $state(false);
  /** goes up when there is something else to look at: another diagram, or the first cards of this one */
  shown = $state(0);
  async refreshList() { this.list = await api.list(); this.loaded = true; }

  async open(name: string) {
    try {
      const doc = await api.read(name);
      const f = toFlow(doc), another = name !== this.name || !this.nodes.length;
      this.name = name; this.meta = doc.meta; this.nodes = f.nodes; this.edges = f.edges;
      this.dirty = false; this.saveState = 'saved'; this.externalChange = false; this.selected = null; this.error = null;
      this.past = []; this.future = []; this.committed = this.snap(); this.canUndo = this.canRedo = false;
      hl.activeId = null; hl.neighbors = null; hl.colorBy = doc.meta.colorBy ?? 'kind';
      hl.edgeStyle = EDGE_STYLES.includes(doc.meta.edgeStyle) ? doc.meta.edgeStyle : DEFAULT_EDGE_STYLE;
      this.restoreFolds();
      if (another) this.shown++;
      this.history = doc.history ?? [];
      this.restoreSeen();
      location.hash = '#/' + name;
    } catch (e: any) { this.error = e.message; }
  }

  async create(name: string, title: string) {
    await api.write(name, emptyDiagram(title));
    await this.refreshList();
    await this.open(name);
  }

  onDiskChange(name: string) {
    this.refreshList();
    if (name !== this.name) return;
    if (Date.now() - this.lastSave < 1500) return;   // our own save echoing back
    if (this.dirty) this.externalChange = true;
    else this.open(name).then(() => toast('Reloaded — the file changed on disk', 'info'));
  }

  // ---- saving --------------------------------------------------------
  async save() {
    if (!this.name) return;
    this.saveState = 'saving';
    try {
      this.meta = { ...this.meta, colorBy: hl.colorBy, edgeStyle: hl.edgeStyle, updated: new Date().toISOString().slice(0, 10) };
      const r = await api.write(this.name, this.doc);
      if (r.history) this.history = r.history;
      this.lastSave = Date.now();
      this.dirty = false; this.saveState = 'saved'; this.externalChange = false;
      this.refreshList();
    } catch (e: any) { this.saveState = 'error'; this.error = e.message; toast(`Could not save: ${e.message}`, 'crit'); }
  }
  touch() {
    this.dirty = true;
    const now = Date.now();
    if (this.committed && now - this.lastTouch > 400) { this.past.push(this.committed); if (this.past.length > 60) this.past.shift(); this.future = []; }
    this.lastTouch = now; this.committed = this.snap(); this.canUndo = this.past.length > 0; this.canRedo = this.future.length > 0;
    this.rebuildView();
  }
  private snap(): Snap { const raw: any = { nodes: $state.snapshot(this.nodes), edges: $state.snapshot(this.edges), meta: $state.snapshot(this.meta) }; return structuredClone(raw) as Snap; }
  private restore(sn: Snap) { this.nodes = sn.nodes; this.edges = sn.edges; this.meta = sn.meta; this.committed = structuredClone(sn); this.dirty = true; this.selected = null; this.canUndo = this.past.length > 0; this.canRedo = this.future.length > 0; this.rebuildView(); }
  undo() { const sn = this.past.pop(); if (!sn) return; this.future.push(this.snap()); this.restore(sn); }
  redo() { const sn = this.future.pop(); if (!sn) return; this.past.push(this.snap()); this.restore(sn); }

  /** cards are being dragged: their wires follow, the rest stay until they are put down */
  moving = $state(false);
  /** while dragging: which frame would adopt the node (frame highlights) */
  onDrag(dragged: FNode[]) {
    this.moving = true;
    if (this.simple) { hl.dropFrame = null; return; }
    const d = dragged[0]; const n = d && this.nodes.find((k) => k.id === d.id); if (!n) { hl.dropFrame = null; return; }
    const a = absPos(this.nodes, { ...n, position: d.position, parentId: n.parentId });
    hl.dropFrame = isFrame(n) ? null : this.frameAt(a, nodeW(n), nodeH(n), new Set([n.id]))?.id ?? null;
  }

  /** align / distribute the selected component cards (absolute coords, written back relative) */
  align(mode: 'left' | 'right' | 'top' | 'bottom' | 'hcenter' | 'vcenter' | 'hspread' | 'vspread') {
    const sel = this.nodes.filter((n) => n.selected && !isFrame(n)); if (sel.length < 2) return;
    const boxes = sel.map((n) => ({ n, ...absPos(this.nodes, n), w: nodeW(n), h: nodeH(n) }));
    const minX = Math.min(...boxes.map((b) => b.x)), maxR = Math.max(...boxes.map((b) => b.x + b.w));
    const minY = Math.min(...boxes.map((b) => b.y)), maxB = Math.max(...boxes.map((b) => b.y + b.h));
    const target = new Map<string, { x: number; y: number }>();
    if (mode === 'hspread' || mode === 'vspread') {
      const horiz = mode === 'hspread';
      const sorted = [...boxes].sort((a, b) => horiz ? a.x - b.x : a.y - b.y);
      const total = horiz ? maxR - minX : maxB - minY, used = sorted.reduce((a, b) => a + (horiz ? b.w : b.h), 0);
      const gap = (total - used) / (sorted.length - 1); let cur = horiz ? minX : minY;
      for (const b of sorted) { target.set(b.n.id, horiz ? { x: cur, y: b.y } : { x: b.x, y: cur }); cur += (horiz ? b.w : b.h) + gap; }
    } else for (const b of boxes) target.set(b.n.id, {
      x: mode === 'left' ? minX : mode === 'right' ? maxR - b.w : mode === 'hcenter' ? (minX + maxR) / 2 - b.w / 2 : b.x,
      y: mode === 'top' ? minY : mode === 'bottom' ? maxB - b.h : mode === 'vcenter' ? (minY + maxB) / 2 - b.h / 2 : b.y,
    });
    this.nodes = this.nodes.map((n) => {
      const t = target.get(n.id); if (!t) return n;
      const p = n.parentId ? this.nodes.find((k) => k.id === n.parentId) : null;
      const base = p ? absPos(this.nodes, p) : { x: 0, y: 0 };
      return { ...n, position: { x: Math.round(t.x - base.x), y: Math.round(t.y - base.y) } };
    });
    this.refit(); this.touch();
  }


  // ---- editing -------------------------------------------------------
  private uid(prefix: string) {
    let i = 1; while (this.nodes.some((n) => n.id === `${prefix}-${i}`) || this.edges.some((e) => e.id === `${prefix}-${i}`)) i++;
    return `${prefix}-${i}`;
  }

  addNode(kind: string, at: { x: number; y: number }) {
    const id = this.uid(kind);
    const parent = this.frameAt(at, 260, 80);
    const pos = parent ? rel(at, absPos(this.nodes, parent)) : at;
    const n: FNode = { id, type: 'dgv', position: pos, zIndex: 10, data: { kind, label: NODE_KINDS[kind]?.label ?? kind, ports: [], tags: [] }, ...(parent ? { parentId: parent.id } : {}) };
    this.nodes = [...this.nodes, n];
    this.touch(); this.select({ type: 'node', id });
    return id;
  }

  addFrame(at: { x: number; y: number }, adoptSelected = true) {
    const id = this.uid('frame');
    // Frames do not nest, so a new frame adopts cards only — never a frame
    // that happens to be selected.
    const sel = adoptSelected ? this.nodes.filter((n) => n.selected && !isFrame(n)) : [];
    let x = at.x, y = at.y, w = 360, h = 200;
    if (sel.length) {
      const boxes = sel.map((n) => ({ ...absPos(this.nodes, n), w: nodeW(n), h: nodeH(n) }));
      x = Math.min(...boxes.map((b) => b.x)) - PAD; y = Math.min(...boxes.map((b) => b.y)) - TOP;
      w = Math.max(...boxes.map((b) => b.x + b.w)) + PAD - x; h = Math.max(...boxes.map((b) => b.y + b.h)) + PAD - y;
    }
    // Frames do not nest: a new one lands at the top level wherever it is drawn.
    const frame: FNode = { id, type: 'frame', position: { x, y }, width: w, height: h,
      zIndex: -40, data: { label: 'Frame', tone: 'neutral', isFrame: true } };
    const selIds = new Set(sel.map((n) => n.id));
    // frames must precede their children in the array
    this.nodes = [frame, ...this.nodes.map((n) => selIds.has(n.id) ? { ...n, parentId: id, position: rel(absPos(this.nodes, n), { x, y }), selected: false } : n)];
    this.nodes = orderFramesFirst(this.nodes);
    this.touch(); this.select({ type: 'frame', id });
    return id;
  }

  updateData(id: string, patch: Partial<NodeData & FrameData>) {
    this.nodes = this.nodes.map((n) => n.id === id ? { ...n, data: { ...n.data, ...patch } } : n);
    this.touch();
  }
  updateEdge(id: string, patch: Partial<EdgeData>) {
    this.edges = this.edges.map((e) => e.id === id ? { ...e, data: { ...(e.data ?? {}), ...patch } } : e);
    this.touch();
  }
  renameId(id: string, next: string) {
    next = next.trim();
    if (!next || next === id || this.nodes.some((n) => n.id === next)) return false;
    this.nodes = this.nodes.map((n) => ({ ...(n.id === id ? { ...n, id: next } : n), ...(n.parentId === id ? { parentId: next } : {}) }));
    this.edges = this.edges.map((e) => ({ ...e, source: e.source === id ? next : e.source, target: e.target === id ? next : e.target }));
    if (this.selected?.id === id) this.selected = { ...this.selected, id: next };
    this.touch(); return true;
  }

  /** Move a node/frame into another frame (or none), keeping its absolute position. */
  setParent(id: string, frameId: string | null) {
    const n = this.nodes.find((k) => k.id === id); if (!n || frameId === id) return;
    if (isFrame(n) && frameId) return;                       // frames do not nest
    const a = absPos(this.nodes, n);
    const p = frameId ? this.nodes.find((k) => k.id === frameId) : null;
    if (frameId && (!p || this.isDescendant(frameId, id))) return;
    const next: FNode = { ...n, position: p ? rel(a, absPos(this.nodes, p)) : a, zIndex: isFrame(n) ? (p ? (p.zIndex ?? -40) + 5 : -40) : 10 };
    if (p) next.parentId = p.id; else delete next.parentId;
    this.nodes = orderFramesFirst(this.nodes.map((k) => k.id === id ? next : k));
    this.refit(); this.touch();
  }
  private isDescendant(frameId: string, ancestor: string) {
    let cur = this.nodes.find((k) => k.id === frameId); const seen = new Set<string>();
    while (cur?.parentId && !seen.has(cur.id)) { if (cur.parentId === ancestor) return true; seen.add(cur.id); cur = this.nodes.find((k) => k.id === cur!.parentId); }
    return false;
  }

  /** innermost frame whose absolute rect contains the given box (by centre) */
  frameAt(at: { x: number; y: number }, w = 0, h = 0, exclude = new Set<string>()): FNode | null {
    const cx = at.x + w / 2, cy = at.y + h / 2;
    let best: FNode | null = null, bestArea = Infinity;
    for (const f of this.nodes.filter(isFrame)) {
      if (exclude.has(f.id)) continue;
      const a = absPos(this.nodes, f), fw = nodeW(f), fh = nodeH(f);
      if (cx >= a.x && cy >= a.y && cx <= a.x + fw && cy <= a.y + fh && fw * fh < bestArea) { best = f; bestArea = fw * fh; }
    }
    return best;
  }

  /** after a drag: re-nest by geometry, then grow frames around their members */
  afterDrag(dragged: FNode[]) {
    hl.dropFrame = null; this.moving = false;
    if (this.simple) { this.keepViewPositions(); return; }   // view-only: no re-nesting, no file
    for (const d of dragged) {
      const n = this.nodes.find((k) => k.id === d.id); if (!n) continue;
      const a = absPos(this.nodes, n);
      if (isFrame(n)) continue;                              // a frame dropped on a frame stays where it is
      const target = this.frameAt(a, nodeW(n), nodeH(n), new Set([n.id]));
      if ((target?.id ?? null) !== (n.parentId ?? null)) this.setParent(n.id, target?.id ?? null);
    }
    this.refit(); this.touch();
  }

  /** frames grow (never shrink) to contain their children; deepest first */
  refit() {
    const nodes = this.nodes.map((n) => ({ ...n }));
    const depth = (n: FNode) => { let d = 0, p = n.parentId; const seen = new Set<string>(); while (p && !seen.has(p)) { seen.add(p); p = nodes.find((k) => k.id === p)?.parentId; d++; } return d; };
    for (const f of nodes.filter(isFrame).sort((a, b) => depth(b) - depth(a))) {
      const kids = nodes.filter((k) => k.parentId === f.id); if (!kids.length) continue;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const k of kids) { minX = Math.min(minX, k.position.x); minY = Math.min(minY, k.position.y); maxX = Math.max(maxX, k.position.x + nodeW(k)); maxY = Math.max(maxY, k.position.y + nodeH(k)); }
      const dx = Math.min(0, minX - PAD), dy = Math.min(0, minY - TOP);
      if (dx || dy) { f.position = { x: f.position.x + dx, y: f.position.y + dy }; for (const k of kids) k.position = { x: k.position.x - dx, y: k.position.y - dy }; }
      f.width = Math.max(nodeW(f), maxX - dx + PAD); f.height = Math.max(nodeH(f), maxY - dy + PAD);
      if (f.measured) f.measured = { width: f.width, height: f.height };
    }
    this.nodes = nodes;
  }

  /** delete by ids; frames release their children to the frame's parent */
  remove(ids: string[]) {
    const set = new Set(ids);
    let nodes = this.nodes;
    for (const f of nodes.filter((n) => set.has(n.id) && isFrame(n))) {
      const fa = absPos(nodes, f), gp = f.parentId && !set.has(f.parentId) ? nodes.find((k) => k.id === f.parentId) : undefined;
      const ga = gp ? absPos(nodes, gp) : { x: 0, y: 0 };
      nodes = nodes.map((k) => k.parentId === f.id ? { ...k, parentId: gp?.id, position: { x: fa.x + k.position.x - ga.x, y: fa.y + k.position.y - ga.y } } : k);
    }
    this.nodes = nodes.filter((n) => !set.has(n.id)).map((n) => { const c = { ...n }; if (!c.parentId) delete c.parentId; return c; });
    this.edges = this.edges.filter((e) => !set.has(e.id) && !set.has(e.source) && !set.has(e.target));
    if (this.selected && set.has(this.selected.id)) this.selected = null;
    this.touch();
  }

  /**
   * Wire two cards together. The store adds the wire itself, not the canvas,
   * which would refuse a second one between the same two: a request one way and
   * its events are two wires. The very same wire again is just selected.
   */
  connect(source: string, target: string, sourceHandle?: string | null, targetHandle?: string | null) {
    if (source === target) return;
    const s = this.nodes.find((n) => n.id === source), t = this.nodes.find((n) => n.id === target);
    if (!s || !t || isFrame(s) || isFrame(t)) return;
    // a socket named after a declared port binds the edge to it ("port", or "port left" for the
    // far end of one that has two); "@in" and "@out" are the card itself
    const portOf = (n: FNode, h?: string | null) => (n.data as NodeData).ports?.find((p) => p.id === h || p.id === h?.replace(/ (left|right)$/, ''));
    const sp = portOf(s, sourceHandle)?.id, tport = portOf(t, targetHandle), tp = tport?.id;
    const twin = this.edges.find((e) => e.source === source && e.target === target && e.data?.sourcePort === sp && e.data?.targetPort === tp);
    if (twin) { this.select({ type: 'edge', id: twin.id }); return; }
    const plain = `${source}-${target}`;
    const id = this.edges.some((e) => e.id === plain) || this.nodes.some((n) => n.id === plain) ? this.uid(plain) : plain;
    this.edges = [...this.edges, { id, source, target, type: 'dgv', zIndex: 0,
      data: { kind: tport?.protocol && ['sql', 'redis', 's3', 'fs'].includes(tport.protocol) ? 'data' : 'sync', protocol: tport?.protocol, sourcePort: sp, targetPort: tp } }];
    this.touch();
    this.select({ type: 'edge', id });
  }

  relayout(direction: 'TB' | 'LR' = 'TB') {
    this.viewDir = direction;
    // Folded, this turns the picture in front of you and stops there. Laying
    // out the document would move 35 cards you cannot see and leave the file
    // dirty — an edit made blind, which is exactly what folding rules out.
    if (this.simple) { this.rebuildView(); return; }
    const f = toFlow(layout(this.doc, {}, { direction }));
    this.nodes = f.nodes; this.edges = f.edges; this.touch();
  }

  // ---- folding (view only) -------------------------------------------
  get simple() { return this.collapsed.size > 0; }
  isCollapsed(id: string) { return this.collapsed.has(id); }

  /** Frames the canvas is actually rendering as one card right now. */
  get masterIds() { return new Set(this.viewNodes.filter(isMaster).map((n) => n.id)); }

  setCollapsed(id: string, on: boolean) {
    const next = new Set(this.collapsed);
    on ? next.add(id) : next.delete(id);
    this.collapsed = next;
    this.rebuildView(); this.persistFolds();
  }
  toggleCollapsed(id: string) { this.setCollapsed(id, !this.collapsed.has(id)); }

  /** Simple view: every frame becomes one card. Again: view only. */
  collapseAll() {
    this.collapsed = new Set(this.nodes.filter(isFrame).filter((n) => !n.parentId).map((n) => n.id));
    this.rebuildView(); this.persistFolds();
  }
  expandAll() { this.collapsed = new Set(); this.viewNodes = []; this.viewEdges = []; this.persistFolds(); }

  /**
   * Rebuild the folded picture from the document. Called after anything that
   * changes the document, so the view can never drift from the file.
   */
  rebuildView() {
    if (!this.collapsed.size) { this.viewNodes = []; this.viewEdges = []; return; }
    const sel = this.selected?.id;
    const base = collapseView(this.doc, [...this.collapsed]);

    // Lay the folded view out when asked, and when a card appears that has no
    // remembered place (the first fold, or folding one more frame). Otherwise
    // leave it exactly where it was put — a rebuild after some unrelated edit
    // must not throw away an arrangement.
    const f0 = toFlow(base);
    const fresh = !!this.viewDir || !f0.nodes.every((n) => this.viewPos[n.id]);
    let f = f0;
    if (fresh) {
      f = toFlow(layout(base, {}, { direction: this.viewDir ?? 'TB' }));
      this.viewPos = Object.fromEntries(f.nodes.map((n) => [n.id, { ...n.position }]));
      this.viewDir = null;
      this.persistFolds();
    }
    const place = (n: FNode) => (fresh ? n : { ...n, position: { ...this.viewPos[n.id] } });
    this.viewNodes = f.nodes.map((n) => { const p = place(n); return p.id === sel ? { ...p, selected: true } : p; });
    this.viewEdges = f.edges.map((e) => (e.id === sel ? { ...e, selected: true } : e));
  }

  /** After a drag in the folded view: remember where the cards were put. */
  private keepViewPositions() {
    this.viewPos = Object.fromEntries(this.viewNodes.map((n) => [n.id, { x: Math.round(n.position.x), y: Math.round(n.position.y) }]));
    this.persistFolds();
  }

  private persistFolds() {
    if (!this.name) return;
    try {
      const k = 'dgv.folds.' + this.name;
      // The arrangement outlives the fold. Unfolding means "show me the detail
      // for a moment", not "forget where I put these" — dropping the key here
      // threw away a hand-placed folded layout on the next reload.
      const ids = [...this.collapsed], pos = this.viewPos;
      if (ids.length || Object.keys(pos).length) localStorage.setItem(k, JSON.stringify({ ids, pos }));
      else localStorage.removeItem(k);
    } catch {}
  }
  private restoreFolds() {
    let saved: { ids?: string[]; pos?: Record<string, { x: number; y: number }> } = {};
    try { saved = JSON.parse(localStorage.getItem('dgv.folds.' + this.name) ?? '{}'); } catch {}
    const real = new Set(this.nodes.filter(isFrame).map((n) => n.id));
    this.collapsed = new Set((saved.ids ?? []).filter((id) => real.has(id)));
    this.viewPos = saved.pos ?? {};
    this.viewDir = null;
    this.rebuildView();
  }

  /**
   * What the canvas binds to. Folded, the canvas gets the view and its writes
   * (selection, measurements) stay in the view; unfolded it is the document
   * itself, so dragging still edits the file as it always did.
   */
  get flowNodes() { return this.simple ? this.viewNodes : this.nodes; }
  set flowNodes(v: FNode[]) { if (this.simple) this.viewNodes = v; else this.nodes = v; }
  get flowEdges() { return this.simple ? this.viewEdges : this.edges; }
  set flowEdges(v: FEdge[]) { if (this.simple) this.viewEdges = v; else this.edges = v; }

  /**
   * The canvas as it stands — folded or not, wherever the cards have been put —
   * as a standalone SVG. Built from what is on screen rather than from the
   * file, because a snapshot of a folded view is the whole point.
   */
  snapshotSVG() {
    const ns = this.flowNodes, es = this.flowEdges;
    const abs = (n: FNode) => absPos(ns, n);
    const frames = ns.filter(isFrame).map((n) => ({
      id: n.id, label: (n.data as FrameData).label, parent: n.parentId, tone: (n.data as FrameData).tone,
      position: abs(n), size: { width: nodeW(n), height: nodeH(n) },
    }));
    const nodes = ns.filter((n) => !isFrame(n)).map((n) => {
      const d = n.data as NodeData;
      return { id: n.id, kind: d.kind, label: d.label, sublabel: d.sublabel, note: d.note, tech: d.tech, status: d.status,
        ports: d.ports, frame: n.parentId, master: d.master, position: abs(n) };
    });
    const edges = es.map((e) => ({ id: e.id, source: e.source, target: e.target, ...(e.data ?? {}) }));
    return toSVG({ dgv: 1, meta: $state.snapshot(this.meta), frames, nodes, edges }, { edgeStyle: hl.edgeStyle, colorBy: hl.colorBy, theme: ui.theme });
  }

  // ---- history & flags -----------------------------------------------
  isNew(e: HistEntry) { return !!this.seenAt && e.at > this.seenAt && e.by !== 'viewer'; }
  markHistorySeen() {
    const last = this.history[this.history.length - 1]; if (!last || last.at <= this.seenAt) return;
    this.seenAt = last.at;
    try { localStorage.setItem('dgv.seen.' + this.name, JSON.stringify({ at: this.seenAt, flags: [...this.flagSeen] })); } catch {}
  }
  private restoreSeen() {
    let saved: { at?: string; flags?: string[] } = {};
    try { saved = JSON.parse(localStorage.getItem('dgv.seen.' + this.name) ?? '{}'); } catch {}
    // First visit: nothing is new, or every old entry would shout at once.
    this.seenAt = saved.at ?? this.history[this.history.length - 1]?.at ?? '';
    const live = new Set<string>();
    for (const n of this.nodes) for (const f of ((n.data as any).flags ?? []) as Flag[]) live.add(`${n.id}/${f.id}`);
    for (const e of this.edges) for (const f of (e.data?.flags ?? []) as Flag[]) live.add(`${e.id}/${f.id}`);
    this.flagSeen = new Set((saved.flags ?? []).filter((k) => live.has(k)));
    if (!saved.at) this.persistSeen();
  }
  private persistSeen() { try { localStorage.setItem('dgv.seen.' + this.name, JSON.stringify({ at: this.seenAt, flags: [...this.flagSeen] })); } catch {} }
  flagUnread(on: string, fid: string) { return !this.flagSeen.has(`${on}/${fid}`); }
  markFlagSeen(on: string, fid: string) {
    const k = `${on}/${fid}`; if (this.flagSeen.has(k)) return;
    const s = new Set(this.flagSeen); s.add(k); this.flagSeen = s; this.persistSeen();
  }
  /** Every flag an element answers for: its own, and — for a folded frame — its members' and their inner wires'. */
  flagsFor(id: string): { on: string; flag: Flag }[] {
    const out: { on: string; flag: Flag }[] = [];
    const own = (x: FNode | FEdge | undefined, oid: string) => { for (const f of ((x?.data as any)?.flags ?? []) as Flag[]) out.push({ on: oid, flag: f }); };
    const n = this.node(id);
    if (n && isMaster(n)) {
      own(this.nodes.find((k) => k.id === id), id);
      const members = new Set((n.data as NodeData).master!.members);
      for (const mid of members) own(this.nodes.find((k) => k.id === mid), mid);
      for (const e of this.edges) if (members.has(e.source) && members.has(e.target)) own(e, e.id);
      return out;
    }
    if (n) own(this.nodes.find((k) => k.id === id) ?? n, id); else own(this.edges.find((e) => e.id === id), id);
    return out;
  }
  private setFlags(on: string, flags: Flag[] | undefined) {
    const v = flags?.length ? flags : undefined;
    if (this.nodes.some((k) => k.id === on)) this.updateData(on, { flags: v } as any);
    else if (this.edges.some((e) => e.id === on)) this.updateEdge(on, { flags: v });
  }
  resolveFlag(on: string, fid: string) {
    const cur = this.flagsFor(on).filter((i) => i.on === on).map((i) => i.flag);
    this.setFlags(on, cur.filter((f) => f.id !== fid));
  }
  addFlag(on: string, flag: { title: string; kind?: Flag['kind']; note?: string; fix?: string }) {
    const cur = this.flagsFor(on).filter((i) => i.on === on).map((i) => i.flag);
    let i = cur.length + 1; while (cur.some((f) => f.id === `f${i}`)) i++;
    const f: Flag = { id: `f${i}`, kind: flag.kind ?? 'issue', title: flag.title, by: 'viewer', at: new Date().toISOString() };
    if (flag.note) f.note = flag.note; if (flag.fix) f.fix = flag.fix;
    this.setFlags(on, [...cur, f]);
    this.markFlagSeen(on, f.id);
  }

  // ---- selection -----------------------------------------------------
  select(sel: Sel) {
    this.selected = sel;
    this.flowNodes = this.flowNodes.map((n) => ({ ...n, selected: sel?.type !== 'edge' && n.id === sel?.id }));
    this.flowEdges = this.flowEdges.map((e) => ({ ...e, selected: sel?.type === 'edge' && e.id === sel?.id }));
  }
  onSelectionChange(nodes: FNode[], edges: FEdge[]) {
    if (edges.length) this.selected = { type: 'edge', id: edges[0].id };
    else if (nodes.length) this.selected = { type: isFrame(nodes[0]) || isMaster(nodes[0]) ? 'frame' : 'node', id: nodes[0].id };
    else this.selected = null;
  }
  setActive(id: string | null) {
    hl.activeId = id;
    if (!id) { hl.neighbors = null; return; }
    const set = new Set([id]);
    for (const e of this.edges) { if (e.source === id) set.add(e.target); if (e.target === id) set.add(e.source); }
    hl.neighbors = set;
  }

  frames() { return this.nodes.filter(isFrame); }
  node(id: string) { return this.flowNodes.find((n) => n.id === id) ?? this.nodes.find((n) => n.id === id); }
  edge(id: string) { return this.flowEdges.find((e) => e.id === id) ?? this.edges.find((e) => e.id === id); }
}

const rel = (a: { x: number; y: number }, p: { x: number; y: number }) => ({ x: a.x - p.x, y: a.y - p.y });
function orderFramesFirst(nodes: FNode[]) {
  const depth = (n: FNode) => { let d = 0, p = n.parentId; const seen = new Set<string>(); while (p && !seen.has(p)) { seen.add(p); p = nodes.find((k) => k.id === p)?.parentId; d++; } return d; };
  return [...nodes].sort((a, b) => (isFrame(a) ? 0 : 1) - (isFrame(b) ? 0 : 1) || depth(a) - depth(b));
}

export const dg = new DiagramStore();
export { applyPatch };
