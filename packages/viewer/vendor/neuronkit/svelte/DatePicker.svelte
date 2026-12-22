<script>
  // <DatePicker bind:value label="Render on" /> — ISO, typeable, with a calendar.
  import { nk, nkId } from "./nk.js";
  let { value = $bindable(""), label, min, max, id = nkId("date"), onchange } = $props();
  let el = $state();
  $effect(() => { el?.nkSet?.(value); });
</script>
<div class="nk-field">
  {#if label}<label class="nk-field-label" for={id}>{label}</label>{/if}
  <label bind:this={el} class="nk-input nk-datepicker" data-min={min} data-max={max} use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}><input {id} {value}></label>
</div>
