<script lang="ts">
  import { NodeResizer, type NodeProps } from '@xyflow/svelte';
  import { dg } from '../stores/diagram.svelte';
  import { hl } from '../stores/hl.svelte';
  import { frameInk } from '../look';
  import type { FrameData } from '../model/flow';
  import FlagBadge from './FlagBadge.svelte';
  import Icon from '../kit/Icon.svelte';

  let { id, data, selected }: NodeProps & { data: FrameData } = $props();
  const problem = $derived(dg.problemIds.get(id));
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
    <input class="frame-edit nodrag nopan" bind:value={draft} autofocus onblur={commit} onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Enter') commit(); if (e.key === 'Escape') editing = false; }} />
  {:else}
    <div class="frame-label" ondblclick={start} role="heading" aria-level="3">
      <i class="nk-led" style="background: var(--tone)"></i>
      <span class="name">{data.label}</span>
      {#if problem}<i class="nk-led" data-tone={problem === 'error' ? 'crit' : 'warn'}></i>{/if}
      {#if flags.length}<FlagBadge on={id} items={flags} small />{/if}
      <button class="fold nk-icon-button is-ghost nodrag nopan" onclick={(e) => { e.stopPropagation(); dg.setCollapsed(id, true); }} data-tooltip="Fold into one node" aria-label="fold {data.label}"><Icon name="fold" size={14} /></button>
    </div>
  {/if}
  {#if data.note}<div class="frame-note">{data.note}</div>{/if}
</div>

<style>
  .frame { width: 100%; height: 100%; border-radius: var(--r-panel); corner-shape: var(--corner, round); background: var(--tint-dark); box-shadow: inset 0 0 0 1px var(--line); transition: box-shadow var(--t-fast), background var(--t-fast); }
  .frame.selected { box-shadow: inset 0 0 0 1px var(--accent-line); }
  .frame.drop { box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .frame-label { position: absolute; top: 10px; left: 14px; right: 14px; display: flex; align-items: center; gap: 8px; height: 22px; cursor: text; }
  .frame-label .nk-led { --led: 6px; flex: none; }
  .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 500 var(--fs-micro)/16px var(--font-mono); letter-spacing: .22em; text-transform: uppercase; color: var(--muted); }
  /* Only inked on hover: a frame's job is to be a quiet boundary, and a
     permanent button on every one of them would out-shout the labels. */
  .fold { --size: 22px; width: 22px; height: 22px; margin-left: auto; opacity: 0; transition: opacity var(--t-fast); }
  .frame:hover .fold, .fold:focus-visible { opacity: 1; }
  .frame-edit { position: absolute; top: 8px; left: 12px; width: 240px; height: 26px; padding: 0 8px; border: 0; border-radius: var(--r); corner-shape: var(--corner, round); background: var(--inset); color: var(--text); font: 500 var(--fs-micro)/1 var(--font-mono); letter-spacing: .18em; text-transform: uppercase; caret-color: var(--accent); outline: var(--focus-w) solid var(--focus); outline-offset: 0; }
  .frame-note { position: absolute; top: 38px; left: 16px; right: 16px; font: 400 var(--fs-small)/1.4 var(--font-sans); color: var(--dim); }
</style>
