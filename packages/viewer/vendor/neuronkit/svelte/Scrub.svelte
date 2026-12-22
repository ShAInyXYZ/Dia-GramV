<script>
  // <Scrub bind:value label="Roughness" min={0} max={1} step={0.01} />
  // Drag the label sideways (Shift ×0.1, Ctrl ×10) or type the number.
  import { nk } from "./nk.js";
  let { value = $bindable(0), label, min, max, step = 0.01, disabled = false, onchange } = $props();
  let el;
  $effect(() => { el?.nkSet?.(value); });   // also re-formats the number to the step
</script>
<label bind:this={el} class="nk-scrub" data-min={min} data-max={max} data-step={step} use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}>
  <span class="nk-scrub-label">{label}</span><input value={value} {disabled}>
</label>
