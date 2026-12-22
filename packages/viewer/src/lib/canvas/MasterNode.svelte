<script lang="ts">
  // A folded frame, standing in for everything inside it.
  //
  // It has to read as a node — something a wire can land on — while still
  // saying "there is a group in here". The two offset plates behind the card
  // carry that: a card with depth, rather than a card with a badge on it.
  import { Handle, Position, type NodeProps } from '@xyflow/svelte';
  import KindGlyph from '../kit/KindGlyph.svelte';
  import Icon from '../kit/Icon.svelte';
  import FlagBadge from './FlagBadge.svelte';
  import { hl } from '../stores/hl.svelte';
  import { dg } from '../stores/diagram.svelte';
  import { frameInk, TONE_INK } from '../look';
  import type { NodeData } from '../model/flow';

  let { id, data, selected }: NodeProps & { data: NodeData } = $props();

  const m = $derived(data.master!);
  const tone = $derived(frameInk(m.tone));
  const dim = $derived(hl.neighbors ? !hl.neighbors.has(id) : false);
  const active = $derived(hl.activeId === id);

  // The card answers for its members, so it carries their worst problem too —
  // folding a frame must not hide the fact that something inside it is wrong.
  const problem = $derived.by(() => {
    let worst: 'error' | 'warning' | undefined = dg.problemIds.get(id);
    for (const mid of m.members) {
      const p = dg.problemIds.get(mid);
      if (p === 'error') return 'error';
      if (p) worst ??= p;
    }
    return worst;
  });
  const ring = $derived(selected || active ? 'var(--accent)' : problem === 'error' ? TONE_INK.crit : problem ? TONE_INK.warn : undefined);

  // Flags inside a folded frame are still flags: the card carries them all.
  const flags = $derived(dg.flagsFor(id));

  // "4 nodes · 2 frames", and nothing at all when it is empty.
  const inside = $derived([
    m.nodes ? `${m.nodes} node${m.nodes > 1 ? 's' : ''}` : '',
    m.frames ? `${m.frames} frame${m.frames > 1 ? 's' : ''}` : '',
  ].filter(Boolean).join(' · ') || 'empty');
</script>

<div class="master" class:dim class:flash={hl.flash === id} style:--ring={ring}>
  <i class="plate p2"></i>
  <i class="plate p1"></i>

  <div class="card">
    {#if problem}<div class="probbar" data-tone={problem === 'error' ? 'crit' : 'warn'}></div>{/if}
    {#if flags.length}<div class="flagpos"><FlagBadge on={id} items={flags} /></div>{/if}
    <Handle type="target" id="in" position={Position.Left} class="nk-socket hdl" />
    <Handle type="source" id="out" position={Position.Right} class="nk-socket hdl" />

    <div class="row">
      <i class="nk-led" style="background: {tone}"></i>
      <span class="tag">Group</span>
      <span class="inside">{inside}</span>
      <button class="unfold nk-icon-button is-ghost nodrag nopan" onclick={(e) => { e.stopPropagation(); dg.setCollapsed(id, false); }} data-tooltip="Unfold this group" aria-label="unfold {data.label}"><Icon name="unfold" size={14} /></button>
    </div>

    <div class="label">{data.label}</div>

    {#if m.kinds.length}
      <div class="kinds">
        {#each m.kinds.slice(0, 5) as k (k.kind)}
          <span class="chip"><KindGlyph kind={k.kind} w={18} h={11} />{#if k.n > 1}<em>{k.n}</em>{/if}</span>
        {/each}
        {#if m.kinds.length > 5}<span class="more">+{m.kinds.length - 5}</span>{/if}
      </div>
    {/if}
  </div>
</div>

<style>
  .master { position: relative; width: 260px; cursor: grab; color: var(--text); transition: opacity var(--t-med) var(--ease-mech); }
  .master.dim { opacity: .38; }
  .master.flash { animation: pulse .9s ease-out; }
  @keyframes pulse { 0% { filter: brightness(1.8); } 100% { filter: brightness(1); } }

  /* Two plates peeking out behind, offset down-right: the group has thickness.
     They are the only decoration here, and they are load-bearing — without
     them a folded frame is indistinguishable from an ordinary card. */
  .plate { position: absolute; inset: 0; border-radius: calc(10px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: var(--s1); box-shadow: inset 0 0 0 1px var(--line); }
  .p1 { transform: translate(5px, 5px); }
  .p2 { transform: translate(10px, 10px); opacity: .6; }

  .card { position: relative; padding: 12px 14px 12px; border: 1px solid transparent; border-radius: calc(10px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: var(--face); box-shadow: 0 6px 14px var(--shape-shadow), 0 0 0 1px var(--ring, transparent); }

  .probbar { position: absolute; left: 0; top: 12px; bottom: 12px; width: 3px; border-radius: 0 2px 2px 0; background: var(--tone); }
  .flagpos { position: absolute; top: -9px; right: 12px; z-index: 3; }

  .row { display: flex; align-items: center; gap: 7px; margin-bottom: 4px; min-height: 18px; }
  .row .nk-led { --led: 6px; }
  .tag { font: 500 var(--fs-micro)/1 var(--font-mono); letter-spacing: .18em; text-transform: uppercase; color: var(--muted); }
  .inside { font: 400 var(--fs-micro)/1 var(--font-mono); color: var(--dim); }
  /* Pushed to the far edge and only inked on hover: the way back out should be
     there when wanted and quiet the rest of the time. */
  .unfold { width: 22px; height: 22px; margin: -2px -6px -2px auto; opacity: 0; transition: opacity var(--t-fast); }
  .master:hover .unfold, .unfold:focus-visible { opacity: 1; }

  .label { font: 600 var(--fs-body)/1.3 var(--font-sans); color: var(--text); }

  .kinds { display: flex; align-items: center; gap: 8px; margin-top: 8px; color: var(--dim); }
  .chip { display: inline-flex; align-items: center; gap: 3px; }
  .chip em { font: 400 var(--fs-micro)/1 var(--font-mono); font-style: normal; color: var(--dim); }
  .more { font: 400 var(--fs-micro)/1 var(--font-mono); color: var(--dim); }

  :global(.svelte-flow .svelte-flow__node-master .svelte-flow__handle.nk-socket.hdl) { opacity: 0; }
  :global(.svelte-flow .svelte-flow__node-master:hover .svelte-flow__handle.nk-socket.hdl) { opacity: 1; }
  :global(.svelte-flow .svelte-flow__node-master .svelte-flow__handle.nk-socket.svelte-flow__handle-left) { left: -6px; }
  :global(.svelte-flow .svelte-flow__node-master .svelte-flow__handle.nk-socket.svelte-flow__handle-right) { right: -6px; }
</style>
