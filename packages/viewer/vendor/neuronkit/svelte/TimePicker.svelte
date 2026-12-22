<script>
  // <TimePicker bind:value label="Peak starts" step={15} /> — "HH:MM", 24-hour, typeable.
  // step sets the minutes the popover offers; anything can still be typed.
  import { nk, nkId } from "./nk.js";
  let { value = $bindable(""), label, step, id = nkId("time"), onchange } = $props();
  let el = $state();
  $effect(() => { el?.nkSet?.(value); });
</script>
<div class="nk-field">
  {#if label}<label class="nk-field-label" for={id}>{label}</label>{/if}
  <label bind:this={el} class="nk-input nk-timepicker" data-step={step} use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}><input {id} type="time" {value}></label>
</div>
