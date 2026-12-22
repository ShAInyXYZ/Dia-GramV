<script lang="ts" module>
  import { Position } from '@xyflow/svelte';
  // Floating attach point: where the centre-to-centre line leaves each box.
  function center(node: any) {
    const w = node.measured?.width ?? node.width ?? 260, h = node.measured?.height ?? node.height ?? 80;
    return { x: node.internals.positionAbsolute.x + w / 2, y: node.internals.positionAbsolute.y + h / 2, w, h };
  }
  function borderPoint(node: any, tx: number, ty: number) {
    const { x: cx, y: cy, w, h } = center(node);
    const dx = tx - cx, dy = ty - cy;
    if (!dx && !dy) return { x: cx, y: cy, pos: Position.Top };
    const sx = w / 2, sy = h / 2;
    const scale = 1 / Math.max(Math.abs(dx) / sx, Math.abs(dy) / sy);
    const pos = Math.abs(dx) / sx > Math.abs(dy) / sy ? (dx > 0 ? Position.Right : Position.Left) : (dy > 0 ? Position.Bottom : Position.Top);
    return { x: cx + dx * scale, y: cy + dy * scale, pos };
  }
  // Routed attach point: the midpoint of the side facing the other node.
  function sidePoint(node: any, tx: number, ty: number) {
    const { x: cx, y: cy, w, h } = center(node);
    const dx = tx - cx, dy = ty - cy;
    const horizontal = Math.abs(dx) / (w / 2) > Math.abs(dy) / (h / 2);
    if (horizontal) return dx > 0 ? { x: cx + w / 2, y: cy, pos: Position.Right } : { x: cx - w / 2, y: cy, pos: Position.Left };
    return dy > 0 ? { x: cx, y: cy + h / 2, pos: Position.Bottom } : { x: cx, y: cy - h / 2, pos: Position.Top };
  }
  const ARROW_ANGLE = { [Position.Left]: 0, [Position.Right]: 180, [Position.Top]: 90, [Position.Bottom]: -90 };
  // midpoint of a polyline by length — label anchor for routed wires
  function midOf(pts: { x: number; y: number }[]) {
    let total = 0; const seg: number[] = [];
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); seg.push(l); total += l; }
    let acc = 0;
    for (let i = 0; i < seg.length; i++) {
      if (acc + seg[i] >= total / 2) { const t = (total / 2 - acc) / (seg[i] || 1); return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t }; }
      acc += seg[i];
    }
    return pts[Math.floor(pts.length / 2)];
  }
</script>

<script lang="ts">
  import { getBezierPath, getStraightPath, useInternalNode, useNodes, BaseEdge, EdgeLabel, type EdgeProps } from '@xyflow/svelte';
  import { hl } from '../stores/hl.svelte';
  import { dg } from '../stores/diagram.svelte';
  import { routeOrthogonal, toBeveledPath, DIR, STUB, BEVEL, type Rect, type Dir } from './edgeRouter';
  import type { EdgeData, NodeData } from '../model/flow';
  import EdgeKindPicker from './EdgeKindPicker.svelte';
  import FlagBadge from './FlagBadge.svelte';
  import { Select } from 'neuronkit/svelte';
  import { PROTOCOLS } from '@dgv/core';

  let { id, source, target, data, selected }: EdgeProps & { data?: EdgeData } = $props();
  const s = useInternalNode(source);
  const t = useInternalNode(target);
  const nodes = useNodes();

  const kind = $derived(data?.kind ?? 'sync');
  const connected = $derived(!!hl.activeId && (source === hl.activeId || target === hl.activeId));
  const problem = $derived(dg.problemIds.get(id));
  const filtered = $derived((!!hl.edgeFilter && kind !== hl.edgeFilter) || (!!hl.kindFilter && (dg.node(source)?.data as any)?.kind !== hl.kindFilter && (dg.node(target)?.data as any)?.kind !== hl.kindFilter));
  // Wires are the kit's quiet ink; the path of the open card brightens, the open wire is accent, a bad one is red.
  const stroke = $derived(selected ? 'var(--accent)' : problem === 'error' ? 'var(--err)' : connected ? (hl.color ?? 'var(--text)') : (hl.activeId || filtered) ? 'var(--edge-stroke)' : kind === 'import' ? 'var(--faint)' : 'var(--dim)');
  const width = $derived(selected || connected ? 2.4 : kind === 'import' ? 1 : kind === 'data' ? 2 : 1.5);
  const dash = $derived(({ async: '7 5', data: '2 4', deploy: '12 6', control: '8 4 2 4', import: '' } as Record<string, string>)[kind] ?? '');
  const text = $derived([data?.label, data?.protocol].filter(Boolean).join(' · '));
  const flags = $derived((data?.flags ?? []).map((f) => ({ on: id, flag: f })));
  const portsOf = (nid: string) => ((dg.node(nid)?.data as NodeData | undefined)?.ports ?? []);
  const up = (patch: Partial<EdgeData>) => dg.updateEdge(id, patch);

  // obstacles for the routed style: every component card (frames are containers, not blockers)
  const obstacles = $derived.by((): Rect[] => {
    if (hl.edgeStyle !== 'routed') return [];
    const all = nodes.current ?? [];
    const byId = new Map(all.map((n) => [n.id, n]));
    const out: Rect[] = [];
    for (const n of all) {
      if (n.type === 'frame') continue;
      const w = n.measured?.width ?? n.width ?? 0, h = n.measured?.height ?? n.height ?? 0;
      if (!w || !h) continue;
      let ax = n.position.x, ay = n.position.y;
      for (let p = n.parentId; p;) { const pn = byId.get(p); if (!pn) break; ax += pn.position.x; ay += pn.position.y; p = pn.parentId; }
      out.push({ x: ax, y: ay, w, h });
    }
    return out;
  });

  const exitDir = (p: Position): Dir => p === Position.Left ? DIR.W : p === Position.Top ? DIR.N : p === Position.Bottom ? DIR.S : DIR.E;
  const arriveDir = (p: Position): Dir => p === Position.Right ? DIR.W : p === Position.Bottom ? DIR.N : p === Position.Top ? DIR.S : DIR.E;
  const off = (d: Dir) => d === DIR.E ? { x: STUB, y: 0 } : d === DIR.W ? { x: -STUB, y: 0 } : d === DIR.S ? { x: 0, y: STUB } : { x: 0, y: -STUB };

  const geo = $derived.by(() => {
    const a = s.current, b = t.current;
    if (!a || !b) return null;
    const ac = center(a), bc = center(b);
    const style = hl.edgeStyle;

    if (style === 'routed') {
      const p = sidePoint(a, bc.x, bc.y), q = sidePoint(b, ac.x, ac.y);
      const eDir = exitDir(p.pos), aDir = arriveDir(q.pos);
      const eo = off(eDir), ao = off(aDir);
      const pts = routeOrthogonal({ x: p.x + eo.x, y: p.y + eo.y }, { x: q.x - ao.x, y: q.y - ao.y }, obstacles, eDir, aDir);
      const full = [{ x: p.x, y: p.y }, ...pts, { x: q.x, y: q.y }];
      const m = midOf(full);
      return { d: toBeveledPath(full, BEVEL), lx: m.x, ly: m.y, tx: q.x, ty: q.y, ang: ARROW_ANGLE[q.pos] };
    }
    const p = borderPoint(a, bc.x, bc.y), q = borderPoint(b, ac.x, ac.y);
    if (style === 'straight') {
      const [d, lx, ly] = getStraightPath({ sourceX: p.x, sourceY: p.y, targetX: q.x, targetY: q.y });
      return { d, lx, ly, tx: q.x, ty: q.y, ang: (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI + 180 };
    }
    const [d, lx, ly] = getBezierPath({ sourceX: p.x, sourceY: p.y, sourcePosition: p.pos, targetX: q.x, targetY: q.y, targetPosition: q.pos });
    return { d, lx, ly, tx: q.x, ty: q.y, ang: ARROW_ANGLE[q.pos] };
  });
</script>

{#if geo}
  <BaseEdge {id} path={geo.d} class="dgv-path" style="stroke:{stroke};stroke-width:{width};stroke-dasharray:{dash};stroke-linejoin:round" interactionWidth={18} />
  <polygon points="0,0 -9,-4 -9,4" transform="translate({geo.tx},{geo.ty}) rotate({geo.ang})" fill={stroke} style="pointer-events:none" />
  {#if selected}
    <!-- inline contract editor: the wire IS the contract, edit it where it is -->
    <EdgeLabel x={geo.lx} y={geo.ly}>
      <div class="editor nodrag nopan" role="group" aria-label="Edge {source} to {target}">
        <div class="ends"><span>{source}</span><i>→</i><span>{target}</span></div>
        <EdgeKindPicker value={kind} onchange={(k) => up({ kind: k })} />
        <div class="row">
          <label class="nk-input is-small"><input class="nk-mono" list="protocols" placeholder="protocol" aria-label="Protocol" value={data?.protocol ?? ''} oninput={(e) => up({ protocol: (e.target as HTMLInputElement).value || undefined })} /></label>
          <label class="nk-input is-small"><input placeholder="what happens" aria-label="What happens" value={data?.label ?? ''} oninput={(e) => up({ label: (e.target as HTMLInputElement).value || undefined })} /></label>
        </div>
        {#if portsOf(source).some((p) => p.dir === 'out' || p.dir === 'both') || portsOf(target).some((p) => p.dir !== 'out')}
          <div class="row">
            <Select value={data?.sourcePort ?? ''} options={[{ value: '', label: 'From port —' }, ...portsOf(source).filter((p) => p.dir === 'out' || p.dir === 'both').map((p) => ({ value: p.id, label: p.id, desc: p.protocol }))]} onchange={(v: string) => up({ sourcePort: v || undefined })} />
            <Select value={data?.targetPort ?? ''} options={[{ value: '', label: 'To port —' }, ...portsOf(target).filter((p) => p.dir !== 'out').map((p) => ({ value: p.id, label: p.id, desc: p.protocol }))]} onchange={(v: string) => up({ targetPort: v || undefined })} />
          </div>
        {/if}
        <datalist id="protocols">{#each PROTOCOLS as p}<option value={p}></option>{/each}</datalist>
      </div>
    </EdgeLabel>
  {:else if text || flags.length}
    <EdgeLabel x={geo.lx} y={geo.ly}>
      <div class="lblwrap">
        {#if text}<div class="lbl" class:muted={(!!hl.activeId && !connected) || filtered}>{text}</div>{/if}
        {#if flags.length}<FlagBadge on={id} items={flags} small />{/if}
      </div>
    </EdgeLabel>
  {/if}
{/if}

<style>
  /* A label is a printed tag set into the wire: the canvas colour behind it so the line stops, a hairline ring around it. */
  .lbl { padding: 3px 6px; border-radius: var(--r-sm); background: var(--bg); box-shadow: inset 0 0 0 1px var(--line); color: var(--muted); font: 400 var(--fs-micro)/1 var(--font-mono); white-space: nowrap; pointer-events: none; }
  .lbl.muted { opacity: .35; }
  .lblwrap { display: flex; align-items: center; gap: 4px; }
  /* the wire is the contract: edited where it is, on a floating face */
  .editor { width: 272px; display: grid; gap: 8px; padding: 10px; border: 1px solid transparent; border-radius: calc(10px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: var(--face); box-shadow: 0 0 0 1px var(--accent-line), var(--float); pointer-events: auto; }
  .ends { display: flex; align-items: center; gap: 8px; min-width: 0; font: 500 var(--fs-small)/1 var(--font-mono); color: var(--text); }
  .ends i { color: var(--dim); font-style: normal; }
  .ends span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .editor :global(.nk-field) { min-width: 0; }
</style>
