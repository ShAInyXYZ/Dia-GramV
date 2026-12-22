<script lang="ts">
  // Quick-add popover at the cursor: type to filter kinds, Enter to place.
  import { NODE_KINDS } from '@dgv/core';
  import Glyph from '../kit/Glyph.svelte';
  import { roleInk } from '../look';
  let { at, onpick, onclose }: { at: { x: number; y: number }; onpick: (kind: string) => void; onclose: () => void } = $props();
  let q = $state(''), idx = $state(0), input = $state<HTMLInputElement | null>(null);
  const items = $derived(Object.entries(NODE_KINDS).filter(([k, v]) => !q || k.includes(q.toLowerCase()) || v.label.toLowerCase().includes(q.toLowerCase()) || v.hint.toLowerCase().includes(q.toLowerCase())));
  $effect(() => { input?.focus(); });
  $effect(() => { q; idx = 0; });
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); onclose(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); idx = Math.min(idx + 1, items.length - 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); idx = Math.max(idx - 1, 0); }
    else if (e.key === 'Enter') { e.preventDefault(); if (items[idx]) onpick(items[idx][0]); }
    e.stopPropagation();
  }
  // keep the popover on screen
  const left = $derived(Math.min(at.x, window.innerWidth - 332));
  const top = $derived(Math.min(at.y, window.innerHeight - 420));
</script>

<div class="qa nodrag nopan" style="left:{left}px; top:{top}px" role="dialog" aria-label="Add a node" tabindex="-1" onkeydown={key}>
  <label class="nk-input is-small">
    <svg class="nk-icon" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
    <input bind:this={input} bind:value={q} placeholder="Add a node…" aria-label="Filter node kinds" />
  </label>
  <div class="list nk-scroll">
    {#each items as [k, v], i (k)}
      <button class="it" class:on={i === idx} onmouseenter={() => (idx = i)} onclick={() => onpick(k)}>
        <span class="tile" style:color={roleInk(v.role)}><Glyph kind={k} size={18} /></span>
        <span class="name">{v.label}</span>
        <span class="hint">{v.hint}</span>
      </button>
    {/each}
    {#if !items.length}<div class="none">No kind matches “{q}”</div>{/if}
  </div>
</div>

<style>
  .qa { position: fixed; z-index: var(--z-dropdown); width: 324px; padding: 6px; border: 1px solid transparent; border-radius: calc(10px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: var(--face); box-shadow: var(--float); }
  .nk-input { margin-bottom: 6px; }
  .list { max-height: 340px; overflow: auto; }
  .it { display: grid; grid-template-columns: 30px 1fr; column-gap: 10px; width: 100%; padding: 6px 8px; border: 0; border-radius: calc(6px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: transparent; color: var(--muted); text-align: left; cursor: pointer; }
  .it.on { background: var(--s3); }
  .tile { grid-row: 1 / 3; align-self: center; display: grid; place-items: center; width: 30px; height: 30px; border: 1px solid transparent; border-radius: calc(5px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: var(--tile); }
  .name { font: 600 var(--fs-body)/1.35 var(--font-sans); color: var(--text); }
  .hint { font: 400 var(--fs-small)/1.35 var(--font-sans); color: var(--muted); }
  .none { padding: 10px 8px; font: 400 var(--fs-small)/1.4 var(--font-sans); color: var(--muted); }
</style>
