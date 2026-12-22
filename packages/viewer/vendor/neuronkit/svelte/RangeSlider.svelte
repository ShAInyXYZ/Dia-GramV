<script>
  // <RangeSlider bind:low bind:high min={0} max={128} step={4} unit=" GB" label="VRAM" />
  import { nk } from "./nk.js";
  let { low = $bindable(0), high = $bindable(100), min = 0, max = 100, step = 1, unit = "", label, onchange } = $props();
  let el = $state();
  $effect(() => { el?.nkSet?.([low, high]); });
</script>
<div class="nk-slider-row">
  {#if label}<span style="color:var(--muted);font-size:var(--fs-small)">{label}</span>{/if}
  <div bind:this={el} class="nk-range" data-unit={unit} use:nk={{ onchange: ([a, b]) => { low = a; high = b; onchange?.([a, b]); } }}>
    <input type="range" {min} {max} {step} value={low} aria-label={label ? `${label}, low` : "Low"}>
    <input type="range" {min} {max} {step} value={high} aria-label={label ? `${label}, high` : "High"}>
  </div>
  <output></output>
</div>
