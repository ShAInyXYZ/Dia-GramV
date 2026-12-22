<script>
  // <Colour bind:value /> — a hex string. A hue dial of lamps with a saturation /
  // brightness window in its cap, and the readings (was / now, hex, HSB | RGB).
  // width = the dial's diameter (or the whole width when compact); was = the
  // "was" lens (defaults to the first value); compact stacks the readings under
  // the dial, for popovers; mode = "hsb" | "rgb".
  import { nk } from "./nk.js";
  let { value = $bindable("#e54866"), width, was, compact = false, mode, onchange } = $props();
  let el;
  $effect(() => { el?.nkSet?.(value); });
</script>
<div bind:this={el} class="nk-colour" class:is-compact={compact} data-value={value} data-was={was} data-mode={mode} style:--colour-w={width ? `${width}px` : undefined} use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}></div>
