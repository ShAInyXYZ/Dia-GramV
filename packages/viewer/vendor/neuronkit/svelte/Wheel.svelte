<script>
  // <Wheel bind:value min={0} max={359} unit="°" wrap label="Light rotation" />
  // A thumbwheel: drag along it (Shift fine), scroll, arrows; double-click resets.
  import { nk } from "./nk.js";
  let { value = $bindable(0), min = 0, max = 1, step, default: def, unit = "", wrap = false, vertical = false, label, disabled = false, readout = true, onchange } = $props();
  let el;
  $effect(() => { el?.nkSet?.(value); });   // a no-op when the wheel already reads this value
</script>
<div class="nk-wheel-unit" class:is-vertical={vertical}>
  <span bind:this={el} class="nk-wheel" aria-label={label} aria-disabled={disabled || undefined} data-min={min} data-max={max} data-step={step} data-value={value} data-default={def} data-unit={unit} data-wrap={wrap || undefined}
    use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}></span>
  {#if readout}<output></output>{/if}
</div>
