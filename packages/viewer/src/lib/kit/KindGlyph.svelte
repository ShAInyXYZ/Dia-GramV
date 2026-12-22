<script lang="ts">
  // The real node silhouette at swatch size, in ink — so a key entry looks like the card it explains.
  import { NODE_KINDS } from '@dgv/core';
  import Shape from '../canvas/Shape.svelte';
  let { kind, w = 34, h = 20 }: { kind: string; w?: number; h?: number } = $props();
  const k = $derived(NODE_KINDS[kind] ?? { shape: 'rect' });
</script>

<span class="g" style="width:{w}px;height:{h}px"><span class="in"><Shape shape={k.shape} w={w - 4} h={h - 4} glyph /></span></span>

<style>
  .g { position: relative; display: inline-block; flex: none; }
  .in { position: absolute; inset: 2px; }
</style>
