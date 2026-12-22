<script>
  // <Angle bind:value label="Light direction" /> — 0° up, clockwise.
  import { nk } from "./nk.js";
  let { value = $bindable(0), default: def = 0, label = "Angle", size, disabled = false, readout = true, onchange } = $props();
  let el;
  $effect(() => { el?.nkSet?.(value); });   // a no-op when the dial already reads this value
</script>
<div class="nk-angle-unit">
  <span bind:this={el} class="nk-angle" aria-label={label} aria-disabled={disabled || undefined} data-value={value} data-default={def} style:--angle-size={size ? `${size}px` : undefined}
    use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}></span>
  {#if readout}<output></output>{/if}
</div>
