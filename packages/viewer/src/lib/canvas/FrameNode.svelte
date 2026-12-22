<script lang="ts">
  import { NodeResizer, type NodeProps } from '@xyflow/svelte';
  import { dg } from '../stores/diagram.svelte';
  import { hl } from '../stores/hl.svelte';
  import { frameInk } from '../look';
  import type { FrameData } from '../model/flow';
  import FlagBadge from './FlagBadge.svelte';
  import Icon from '../kit/Icon.svelte';

  let { id, data, selected }: NodeProps & { data: FrameData } = $props();
  const trouble = $derived(dg.trouble(id));
  const drop = $derived(hl.dropFrame === id);
  const flags = $derived((data.flags ?? []).map((f) => ({ on: id, flag: f })));

  // inline rename: double-click the label
  let editing = $state(false), draft = $state('');
  function start(e: MouseEvent) { e.stopPropagation(); draft = data.label; editing = true; }
  function commit() { if (editing) { const v = draft.trim(); if (v && v !== data.label) dg.updateData(id, { label: v }); editing = false; } }
</script>

<NodeResizer minWidth={200} minHeight={120} isVisible={selected} color="var(--accent)" onResizeEnd={() => { dg.refit(); dg.touch(); }} />
<!-- A frame is a well cut into the canvas: no face of its own, a hairline, and its name printed on the inside. -->
<div class="frame" class:drop class:selected style="--tone:{frameInk(data.tone)}">
  {#if editing}
    <!-- svelte-ignore a11y_autofocus -->
    <input class="edit nodrag nopan" bind:value={draft} autofocus onblur={commit} onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Enter') commit(); if (e.key === 'Escape') editing = false; }} />
  {:else}
    <div class="label" ondblclick={start} role="heading" aria-level="3">
      <i class="lamp"></i>
      <span class="name">{data.label}</span>
      {#if trouble}<i class="nk-led" data-tone={trouble.severity === 'error' ? 'crit' : 'warn'} data-tooltip={trouble.said[0]}></i>{/if}
      {#if flags.length}<FlagBadge on={id} items={flags} small />{/if}
      <button class="fold nk-icon-button is-ghost nodrag nopan" onclick={(e) => { e.stopPropagation(); dg.setCollapsed(id, true); }} data-tooltip="Fold into one node" aria-label="fold {data.label}"><Icon name="fold" size={14} /></button>
    </div>
  {/if}
  {#if data.note}<div class="note">{data.note}</div>{/if}
</div>

<style>
  .frame { width: 100%; height: 100%; border-radius: 14px; background: var(--tint-dark); box-shadow: inset 0 0 0 1px var(--line); transition: box-shadow var(--t-fast), background var(--t-fast); }
  .frame.selected { box-shadow: inset 0 0 0 1px var(--accent-line); }
  .frame.drop { box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  /* px, like the cards: the export prints the name in the same place */
  .label { position: absolute; top: 10px; left: 16px; right: 12px; display: flex; align-items: center; gap: 9px; height: 22px; cursor: text; }
  .lamp { flex: none; width: 6px; height: 6px; border-radius: 1.5px; background: var(--tone); }
  .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 600 11.5px/22px var(--font-mono); letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
  /* Only inked on hover: a frame's job is to be a quiet boundary, and a
     permanent button on every one of them would out-shout the names. */
  .fold { width: 24px; height: 24px; margin-left: auto; opacity: 0; transition: opacity var(--t-fast); }
  .frame:hover .fold, .fold:focus-visible { opacity: 1; }
  /* From afar the frames' names are how you find your way, so they are the largest thing on the canvas. */
  :global([data-lod='far']) .label { top: 11px; height: 30px; gap: 12px; }
  :global([data-lod='far']) .name { font-size: 23px; line-height: 30px; letter-spacing: .06em; color: var(--text-soft); }
  :global([data-lod='far']) .lamp { width: 12px; height: 12px; border-radius: 3px; }
  :global([data-lod='tiny']) .label { top: 4px; height: 44px; gap: 16px; }
  :global([data-lod='tiny']) .name { font-size: 36px; line-height: 44px; letter-spacing: .03em; color: var(--text-soft); }
  :global([data-lod='tiny']) .lamp { width: 20px; height: 20px; border-radius: 5px; }
  :global([data-lod='far']) .fold, :global([data-lod='tiny']) .fold { display: none; }
  .edit { position: absolute; top: 8px; left: 12px; width: 260px; height: 26px; padding: 0 8px; border: 0; border-radius: var(--r); corner-shape: var(--corner, round); background: var(--inset); color: var(--text); font: 600 11.5px/1 var(--font-mono); letter-spacing: .12em; text-transform: uppercase; caret-color: var(--accent); outline: var(--focus-w) solid var(--focus); outline-offset: 0; }
  .note { position: absolute; top: 38px; left: 16px; right: 16px; font: 400 11.5px/1.4 var(--font-sans); color: var(--muted); }
  :global([data-lod='far']) .note, :global([data-lod='tiny']) .note { display: none; }
</style>
