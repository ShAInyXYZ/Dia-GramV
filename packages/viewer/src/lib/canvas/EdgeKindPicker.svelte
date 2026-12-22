<script lang="ts">
  import { EDGE_KINDS } from '@dgv/core';
  import EdgeGlyph from '../kit/EdgeGlyph.svelte';
  let { value = 'sync', onchange }: { value?: string; onchange: (k: string) => void } = $props();
</script>

<!-- six keys, one held down: the kit's pressed-key language -->
<div class="kinds" role="group" aria-label="Edge kind">
  {#each Object.entries(EDGE_KINDS) as [k, v]}
    <button class="key" type="button" aria-pressed={value === k} onclick={() => onchange(k)} data-tooltip={v.hint}>
      <EdgeGlyph kind={k} w={28} />
      <span>{v.label}</span>
    </button>
  {/each}
</div>

<style>
  .kinds { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
  .key { display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 7px 2px 6px; border: 1px solid transparent; border-radius: calc(5px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: var(--shell); color: var(--dim); cursor: pointer; font: 500 var(--fs-micro)/1 var(--font-mono); letter-spacing: .04em; transition: color var(--t-fast), background var(--t-fast); }
  .key:hover { color: var(--text); background: var(--shell-hover); }
  .key[aria-pressed="true"] { color: var(--accent); background: linear-gradient(color-mix(in srgb, var(--accent) 12%, transparent), color-mix(in srgb, var(--accent) 6%, transparent)) padding-box, var(--inset); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 42%, transparent), inset 0 2px 3px rgba(0, 0, 0, .25); }
</style>
