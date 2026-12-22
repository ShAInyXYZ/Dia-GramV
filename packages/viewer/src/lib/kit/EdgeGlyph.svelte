<script lang="ts">
  // A line sample with the edge kind's dash pattern and the arrowhead the canvas draws.
  import { ARROW, WIRE_DASH, WIRE_WIDTH } from '@dgv/core';
  let { kind = 'sync', w = 34, color = 'currentColor' }: { kind?: string; w?: number; color?: string } = $props();
  const dash = $derived((WIRE_DASH as Record<string, string>)[kind] || undefined);
  const width = $derived((WIRE_WIDTH as Record<string, number>)[kind] ?? 1.5);
</script>

<svg class="e" width={w} height="10" viewBox="0 0 {w} 10" aria-hidden="true" style:color>
  <line x1="0" y1="5" x2={w - 8} y2="5" stroke="currentColor" stroke-width={width} stroke-dasharray={dash} />
  <path d={ARROW} transform="translate({w} 5)" fill="currentColor" />
</svg>

<style>
  .e { flex: none; display: inline-block; }
</style>
