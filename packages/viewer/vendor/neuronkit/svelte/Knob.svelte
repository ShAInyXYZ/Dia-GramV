<script>
  // <Knob bind:value min={0} max={100} unit="%" label="Volume" icon="speaker" />
  // A continuous knob: drag, scroll or arrows (Shift fine), double-click resets.
  // ticks={11} adds the notched frame with from/to labels at its ends.
  import { nk } from "./nk.js";
  let { value = $bindable(0), min = 0, max = 100, step = 1, default: def, unit = "", bipolar = false, icon, color, label, showValue = false, size, ticks, from, to, onchange } = $props();
  let el = $state();
  $effect(() => { el?.nkSet?.(value); });   // a no-op when the knob already reads this value
  const set = (v) => { value = v; onchange?.(v); };
</script>
<div class="nk-knob-unit">
  {#if label}<span>{label}</span>{/if}
  {#if ticks}
    <div class="nk-knob-frame" data-ticks={ticks} data-from={from} data-to={to} use:nk>
      <button bind:this={el} class="nk-knob" class:is-lg={size === "lg"} type="button" aria-label={label} data-min={min} data-max={max} data-step={step} data-value={value} data-default={def} data-unit={unit} data-bipolar={bipolar || undefined} data-icon={icon} data-color={color} data-show-value={showValue || undefined} use:nk={{ onchange: set }}></button>
    </div>
  {:else}
    <button bind:this={el} class="nk-knob" class:is-lg={size === "lg"} type="button" aria-label={label} data-min={min} data-max={max} data-step={step} data-value={value} data-default={def} data-unit={unit} data-bipolar={bipolar || undefined} data-icon={icon} data-color={color} data-show-value={showValue || undefined} use:nk={{ onchange: set }}></button>
  {/if}
  <output></output>
</div>
