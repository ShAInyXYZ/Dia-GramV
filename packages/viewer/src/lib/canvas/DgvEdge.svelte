<script lang="ts">
  // One wire: its line, its head and its label. Where it runs is worked out for
  // all the wires together (stores/wires); selected, it opens as an editor.
  import { BaseEdge, EdgeLabel, type EdgeProps } from '@xyflow/svelte';
  import { ARROW, PROTOCOLS, WIRE_DASH, WIRE_WIDTH } from '@dgv/core';
  import { Select } from 'neuronkit/svelte';
  import { hl } from '../stores/hl.svelte';
  import { dg } from '../stores/diagram.svelte';
  import { wires } from '../stores/wires.svelte';
  import type { EdgeData, NodeData } from '../model/flow';
  import EdgeKindPicker from './EdgeKindPicker.svelte';
  import FlagBadge from './FlagBadge.svelte';

  let { id, source, target, data, selected }: EdgeProps & { data?: EdgeData } = $props();
  const wire = $derived(wires.get(id));
  const kind = $derived(data?.kind ?? 'sync');
  const trouble = $derived(dg.trouble(id));
  const flags = $derived((data?.flags ?? []).map((f) => ({ on: id, flag: f })));

  // Wires are the kit's quiet ink. The wires of the open card brighten, the open
  // wire takes the accent, one with a problem its tone; the rest step back.
  const joined = $derived(!!hl.activeId && (source === hl.activeId || target === hl.activeId));
  const kindOf = (nid: string) => (dg.node(nid)?.data as NodeData | undefined)?.kind;
  const passed = $derived((!!hl.edgeFilter && kind !== hl.edgeFilter) || (!!hl.kindFilter && kindOf(source) !== hl.kindFilter && kindOf(target) !== hl.kindFilter));
  const quiet = $derived((!!hl.activeId && !joined) || passed);
  const near = $derived(selected || joined || hl.wireHover === id);
  const ink = $derived(selected ? 'var(--accent)' : trouble ? (trouble.severity === 'error' ? 'var(--err)' : 'var(--warn)') : quiet ? 'var(--edge-stroke)' : near ? 'var(--text)' : kind === 'import' ? 'var(--faint)' : 'var(--dim)');
  const dash = $derived((WIRE_DASH as Record<string, string>)[kind]?.split(' ').filter(Boolean).map((n) => `calc(${n}px * var(--far, 1))`).join(' ') || 'none');
  const width = $derived(((WIRE_WIDTH as Record<string, number>)[kind] ?? 1.5) + (near ? .75 : 0));

  const portsOf = (nid: string) => ((dg.node(nid)?.data as NodeData | undefined)?.ports ?? []);
  const up = (patch: Partial<EdgeData>) => dg.updateEdge(id, patch);
</script>

{#if wire}
  {@const l = wire.label}
  {@const mid = l ? { x: l.x + l.w / 2, y: l.y + l.h / 2 } : wire.tip}
  <BaseEdge {id} path={wire.d} class="wire" style="stroke:{ink};stroke-width:calc({width}px * var(--far, 1));stroke-dasharray:{dash}" interactionWidth={18} />
  <g transform="translate({wire.tip.x} {wire.tip.y}) rotate({wire.ang})"><path class="head" d={ARROW} fill={ink} /></g>
  {#if selected}
    <!-- the wire is the contract: edited where it is -->
    <EdgeLabel x={mid.x} y={mid.y} transparent class="wire-label is-open">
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
  {:else if l || flags.length}
    <EdgeLabel x={mid.x} y={mid.y} transparent selectEdgeOnClick class="wire-label {near ? 'is-near' : ''}" onpointerenter={() => (hl.wireHover = id)} onpointerleave={() => (hl.wireHover = null)}>
      {#if l}<div class="lbl" class:quiet class:near style="min-width:{l.w}px">{near ? l.full ?? l.text : l.text}</div>{/if}
      {#if flags.length}<div class="flags" class:alone={!l}><FlagBadge on={id} items={flags} small /></div>{/if}
    </EdgeLabel>
  {/if}
{/if}

<style>
  .head { transform: scale(var(--far, 1)); transition: fill var(--t-fast); }
  /* A label is a printed tag set into the wire: the canvas colour behind it so the line stops, a hairline ring around it. */
  .lbl { height: 18px; padding: 0 7px; border-radius: 3px; background: var(--bg); box-shadow: inset 0 0 0 1px var(--line); color: var(--muted); font: 400 10px/18px var(--font-mono); white-space: nowrap; transition: color var(--t-fast); }
  .lbl.near { color: var(--text); box-shadow: inset 0 0 0 1px var(--line2); }
  .lbl.quiet { color: var(--faint); }
  .flags { position: absolute; left: calc(100% + 4px); top: 0; }
  .flags.alone { left: -10px; }
  .editor { width: 272px; display: grid; gap: 8px; padding: 10px; border: 1px solid transparent; border-radius: calc(10px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: var(--face); box-shadow: 0 0 0 1px var(--accent-line), var(--float); text-align: left; cursor: default; }
  .ends { display: flex; align-items: center; gap: 8px; min-width: 0; font: 600 var(--fs-small)/1.4 var(--font-mono); color: var(--text); }
  .ends i { color: var(--dim); font-style: normal; }
  .ends span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .editor :global(.nk-field) { min-width: 0; }
</style>
