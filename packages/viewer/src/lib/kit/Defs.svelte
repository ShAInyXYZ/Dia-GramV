<script lang="ts">
  // Shared paint for the canvas's silhouettes: the kit's --face split into the
  // two gradients an SVG can take (a CSS gradient cannot be a fill). The stops
  // are the kit's own face colours, set per theme in app.css.
</script>

<svg class="defs" width="0" height="0" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="dgv-face" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" style="stop-color: var(--card-a)" /><stop offset="1" style="stop-color: var(--card-b)" />
    </linearGradient>
    <linearGradient id="dgv-edge" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" style="stop-color: var(--card-edge-a)" /><stop offset="1" style="stop-color: var(--card-edge-b)" />
    </linearGradient>
  </defs>
</svg>

<style>
  .defs { position: absolute; width: 0; height: 0; overflow: hidden; pointer-events: none; }
</style>
