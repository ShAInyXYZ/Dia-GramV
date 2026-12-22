<script lang="ts">
  // The card's outline and the hardware on it. The paths live in core so the
  // SVG export draws exactly the shapes the canvas does.
  //
  // It is drawn as machined metal rather than as a coloured outline: the same
  // face and lit edge as the kit's panels (the gradients in <Defs>), with the
  // edge ringed in accent when the card is open and in a tone when it needs one.
  import { shapePath, shapeMarks } from '@dgv/core';
  let { shape, w, h }: { shape: string; w: number; h: number } = $props();
  const path = $derived(shapePath(shape, w, h));
  const marks = $derived(shapeMarks(shape, w, h) as { t: string; d: string }[]);
</script>

<svg class="shape" width={w} height={h} viewBox="0 0 {w} {h}" aria-hidden="true">
  <!-- a folded group has two more plates behind it: it reads as something with depth, not as a card with a badge -->
  {#if shape === 'stack'}<path class="plate" d={path} transform="translate(10 10)" /><path class="plate" d={path} transform="translate(5 5)" />{/if}
  <path class="face" class:dashed={shape === 'dashed'} d={path} />
  {#each marks as m, i (i)}<path class={m.t} d={m.d} />{/each}
</svg>

<style>
  .shape { position: absolute; inset: 0; pointer-events: none; overflow: visible; }
  .face { fill: url(#dgv-face); stroke: var(--card-ring, url(#dgv-edge)); stroke-width: var(--card-ring-w, 1.25); filter: drop-shadow(0 5px 4.5px var(--shape-shadow)); transition: stroke var(--t-fast); }
  .face.dashed { fill: var(--bg); stroke: var(--card-ring, var(--faint)); stroke-dasharray: 5 4; filter: none; }
  .plate { fill: var(--bg); stroke: var(--line); }
  .line { fill: none; stroke: var(--card-ring, var(--line2)); stroke-width: 1.25; }
  .hair { fill: none; stroke: var(--line); }
  .ink { fill: var(--faint); }
  .cut { fill: var(--bg); stroke: var(--line2); stroke-width: .75; }
</style>
