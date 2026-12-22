<script lang="ts">
  import { Handle, Position, useConnection, useViewport, type NodeProps } from '@xyflow/svelte';
  import { NODE_KINDS, STATUSES, shapePath } from '@dgv/core';
  import Shape from './Shape.svelte';
  import FlagBadge from './FlagBadge.svelte';
  import { hl } from '../stores/hl.svelte';
  import { dg } from '../stores/diagram.svelte';
  import { kindInk, statusTone, TONE_INK } from '../look';
  import type { NodeData } from '../model/flow';

  let { id, data, selected }: NodeProps & { data: NodeData } = $props();
  let w = $state(260), h = $state(80);
  const conn = useConnection();
  const vp = useViewport();

  const kind = $derived(NODE_KINDS[data.kind] ?? { shape: 'rect', label: data.kind, role: '' });
  const tone = $derived(data.status ? statusTone(data.status) : undefined);
  const dim = $derived((hl.neighbors ? !hl.neighbors.has(id) : false) || (!!hl.kindFilter && data.kind !== hl.kindFilter));
  const active = $derived(hl.activeId === id);
  const problem = $derived(dg.problemIds.get(id));
  const flags = $derived((data.flags ?? []).map((f) => ({ on: id, flag: f })));
  const recent = $derived(dg.recentIds.has(id));
  const lod = $derived(vp.current.zoom < 0.5);
  // a wire is being dragged toward this node → its ports become drop targets
  const wiring = $derived(!!conn.current?.inProgress && conn.current.fromNode?.id !== id);
  const targeted = $derived(wiring && conn.current?.toNode?.id === id);

  // The kit says a state is the worst of its signals, and says it as a ring on
  // the face: open → accent, a problem → its tone, "colour by status" → the
  // build tone. Otherwise the edge stays the kit's lit metal.
  const tint = (c: string) => `color-mix(in srgb, ${c} 70%, var(--card-edge-b))`;
  const ring = $derived(
    selected || active ? 'var(--accent)'
    : problem === 'error' ? tint(TONE_INK.crit)
    : problem === 'warning' ? tint(TONE_INK.warn)
    : hl.colorBy === 'status' && tone && tone !== 'idle' ? tint(TONE_INK[tone])
    : undefined);
  // the kind is a type: its role ink on the printed label, neutral when the status is what is being read
  const ink = $derived(hl.colorBy === 'status' ? 'var(--dim)' : kindInk(data.kind));
  // top inset carries +6px so the kind tag never kisses the outline (more where a shape has a header/dome)
  const pad = $derived(({ cylinder: '24px 14px 14px', hexagon: '16px 22px 12px', skew: '16px 22px 12px 26px', diamond: '16px 18px 12px', window: '32px 12px 12px', tab: '22px 12px 12px', folder: '24px 12px 12px', chevron: '16px 26px 12px 12px', device: '24px 14px 18px' } as Record<string, string>)[kind.shape] ?? '16px 12px 12px');
</script>

<div class="card" class:dim class:selected class:lod class:flash={hl.flash === id} style="padding:{pad}" style:--shape-stroke={ring} style:--shape-detail={ring} style:--shape-sw={ring ? 1.6 : undefined} bind:clientWidth={w} bind:clientHeight={h}>
  <Shape shape={kind.shape} {w} {h} />
  {#if problem}<div class="probclip" style:clip-path="path('{shapePath(kind.shape, w, h)}')"><i class="probbar" data-tone={problem === 'error' ? 'crit' : 'warn'}></i></div>{/if}
  {#if flags.length}<div class="flagpos"><FlagBadge on={id} items={flags} /></div>{/if}
  <Handle type="target" id="in" position={Position.Left} class="nk-socket hdl" />
  <Handle type="source" id="out" position={Position.Right} class="nk-socket hdl" />
  <div class="body">
    <div class="row">
      {#if recent}<i class="recent" data-tooltip="changed since you last opened the history"></i>{/if}
      <span class="kind" style:color={ink}>{kind.label}</span>
      {#if data.tech}<span class="tech">{data.tech}</span>{/if}
      {#if data.status}<span class="status"><i class="nk-led" data-tone={tone}></i>{STATUSES[data.status]?.label ?? data.status}</span>{/if}
    </div>
    <div class="label">{data.label}</div>
    {#if data.sublabel}<div class="sub">{data.sublabel}</div>{/if}
    {#if data.ports?.length}
      <div class="ports">
        {#each data.ports as p (p.id)}
          <span class="port" class:out={p.dir === 'out'} class:hot={targeted && p.dir !== 'out'} class:warm={wiring && p.dir !== 'out'}>
            <i class="pin"></i>{p.id}{#if p.protocol}<em>:{p.protocol}</em>{/if}
            <!-- an invisible handle over the chip: drop a wire here to bind the edge to this port -->
            <Handle type={p.dir === 'out' ? 'source' : 'target'} id={p.id} position={p.dir === 'out' ? Position.Right : Position.Left} class="porthandle" />
          </span>
        {/each}
      </div>
    {/if}
    {#if data.note}<div class="note">{data.note}</div>{/if}
  </div>
</div>

<style>
  .card { position: relative; width: 260px; color: var(--text); transition: opacity var(--t-med) var(--ease-mech); cursor: grab; }
  .card.dim { opacity: .38; }
  .card.flash { animation: pulse .9s ease-out; }
  @keyframes pulse { 0% { filter: brightness(1.8); } 100% { filter: brightness(1); } }
  .card.lod .sub, .card.lod .note, .card.lod .ports, .card.lod .tech { opacity: .25; }
  /* far out, a shadow per card is cost with nothing to show */
  .card.lod :global(.shape) { filter: none; }
  /* the problem's tone, on the inside of the left edge — clipped to the silhouette so it never hangs outside a hexagon */
  .probclip { position: absolute; inset: 0; pointer-events: none; }
  .probbar { position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: var(--tone); }
  /* On the outline, top right: the one place no shape puts a header or a port. */
  .flagpos { position: absolute; top: -9px; right: 12px; z-index: 3; }
  /* A changed card: one small mark before the kind tag, the same "new" accent the History tab uses. */
  .recent { width: 5px; height: 5px; border-radius: 50%; background: var(--accent); flex: none; }
  .body { position: relative; }
  .row { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; min-height: 12px; }
  .kind { flex: none; font: 500 var(--fs-micro)/1 var(--font-mono); letter-spacing: .18em; text-transform: uppercase; }
  .tech { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 400 var(--fs-micro)/1 var(--font-mono); color: var(--dim); }
  .status { --led: 5px; flex: none; display: inline-flex; align-items: center; gap: 5px; margin-left: auto; font: 500 var(--fs-micro)/1 var(--font-mono); letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
  .label { font: 600 var(--fs-body)/1.3 var(--font-sans); color: var(--text); }
  .sub { margin-top: 2px; font: 400 var(--fs-small)/1.35 var(--font-sans); color: var(--dim); }
  .ports { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
  /* A port is a printed tag with a socket pin: a ring for what comes in, a filled dot for what goes out. */
  .port { position: relative; display: inline-flex; align-items: center; gap: 5px; height: 18px; padding: 0 6px; border-radius: var(--r-sm); box-shadow: inset 0 0 0 1px var(--line2); color: var(--muted); font: 400 var(--fs-micro)/1 var(--font-mono); transition: box-shadow var(--t-fast), color var(--t-fast); }
  .pin { width: 5px; height: 5px; border-radius: 50%; box-shadow: inset 0 0 0 1.25px var(--dim); }
  .port.out .pin { background: var(--dim); box-shadow: none; }
  .port.warm { color: var(--text); box-shadow: inset 0 0 0 1px var(--muted); }
  .port.hot { color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
  .port.hot .pin { box-shadow: inset 0 0 0 1.25px var(--accent); }
  .port.out.hot .pin { background: var(--accent); }
  .port em { font-style: normal; color: var(--dim); }
  .note { margin-top: 8px; font: 400 var(--fs-small)/1.45 var(--font-sans); color: var(--dim); white-space: pre-wrap; display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }

  /* The kit's sockets, put on the card's own edge and shown while the card is hovered. */
  :global(.svelte-flow .svelte-flow__node-dgv .svelte-flow__handle.nk-socket.hdl) { opacity: 0; }
  :global(.svelte-flow .svelte-flow__node-dgv:hover .svelte-flow__handle.nk-socket.hdl) { opacity: 1; }
  :global(.svelte-flow .svelte-flow__node-dgv .svelte-flow__handle.nk-socket.svelte-flow__handle-left) { left: -6px; }
  :global(.svelte-flow .svelte-flow__node-dgv .svelte-flow__handle.nk-socket.svelte-flow__handle-right) { right: -6px; }
  :global(.svelte-flow__node-dgv .porthandle) { position: absolute; inset: 0; width: 100%; height: 100%; min-width: 0; min-height: 0; transform: none; border-radius: var(--r-sm); opacity: 0; background: transparent; border: none; }
</style>
