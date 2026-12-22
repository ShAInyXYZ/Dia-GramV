<script lang="ts">
  // The glyph of a node kind, as it is on the card's tile. Drawn in core so the
  // key, the quick-add list and the exported picture show the same one.
  import { glyphOf } from '@dgv/core';
  let { kind, size = 20 }: { kind: string; size?: number } = $props();
</script>

<svg class="glyph" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={glyphOf(kind)} /></svg>

<style>
  .glyph { display: block; flex: none; }
  .glyph path { fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
</style>
