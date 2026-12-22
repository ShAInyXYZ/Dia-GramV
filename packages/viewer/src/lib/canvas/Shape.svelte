<script lang="ts">
  // The silhouette behind a card, sized to the card. The paths live in core so
  // the SVG snapshot draws exactly the same shapes as the canvas does.
  //
  // It is drawn as machined metal rather than as a coloured outline: the same
  // face and lit edge as the kit's panels (the gradients in <Defs>), with the
  // edge turning accent when the card is open and tinted when it has a problem.
  import { shapePath, shapeDetail } from '@dgv/core';
  let { shape = 'rect', w = 260, h = 80, glyph = false }: { shape?: string; w?: number; h?: number; glyph?: boolean } = $props();

  const path = $derived(shapePath(shape, w, h));
  const detail = $derived(shapeDetail(shape, w, h));
  const mini = $derived(h < 40);
  const dashed = $derived(shape === 'dashed');
  const thin = $derived(shape === 'thin');
</script>

<svg class="shape" class:glyph width={w} height={h} viewBox="0 0 {w} {h}" aria-hidden="true">
  <path class="face" class:thin d={path} stroke-dasharray={dashed ? '6 4' : undefined} />
  {#if detail}<path class="detail" d={detail} />{/if}
  {#if shape === 'window'}
    {#if mini}<line class="rule" x1="0" y1={h * .42} x2={w} y2={h * .42} /><circle class="dot" cx="6" cy={h * .21} r="1.6" /><circle class="dot" cx="11" cy={h * .21} r="1.6" opacity=".55" />
    {:else}<line class="rule" x1="0" y1="20" x2={w} y2="20" /><circle class="dot" cx="11" cy="10" r="2.5" /><circle class="dot" cx="20" cy="10" r="2.5" opacity=".55" />{/if}
  {/if}
  {#if shape === 'device'}
    {#if mini}<rect class="dot" x={w / 2 - w * .18} y="3" width={w * .36} height="2" rx="1" /><rect class="dot" x={w / 2 - w * .12} y={h - 5} width={w * .24} height="2" rx="1" opacity=".7" />
    {:else}<rect class="dot" x={w / 2 - 22} y="6" width="44" height="4" rx="2" /><rect class="dot" x={w / 2 - 16} y={h - 8} width="32" height="3" rx="1.5" opacity=".7" />{/if}
  {/if}
</svg>

<style>
  .shape { position: absolute; inset: 0; pointer-events: none; overflow: visible; filter: drop-shadow(0 6px 9px var(--shape-shadow)); }
  .shape.glyph { filter: none; }
  .face { fill: url(#dgv-face); stroke: var(--shape-stroke, url(#dgv-edge)); stroke-width: var(--shape-sw, 1.25); }
  .face.thin { stroke-width: 1; }
  .detail { fill: none; stroke: var(--shape-detail, var(--line2)); stroke-width: 1.25; }
  .rule { stroke: var(--line); stroke-width: 1; }
  .dot { fill: var(--faint); }
  .glyph .face { fill: none; stroke: currentColor; stroke-width: 1.4; }
  .glyph .detail { stroke: currentColor; stroke-width: 1.4; }
  .glyph .rule { stroke: currentColor; opacity: .5; }
  .glyph .dot { fill: currentColor; }
</style>
