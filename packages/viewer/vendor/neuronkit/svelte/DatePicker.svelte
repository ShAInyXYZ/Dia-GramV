<script>
  // <DatePicker bind:value label="Render on" /> — ISO, typeable, with a calendar.
  // range: <DatePicker range bind:from bind:to label="Billing period" /> — first click
  // the start, second the end; the field reads "2026-11-01 → 2026-11-07".
  import { nk, nkId } from "./nk.js";
  let { value = $bindable(""), from = $bindable(""), to = $bindable(""), range = false, label, min, max, id = nkId("date"), onchange } = $props();
  let el = $state();
  $effect(() => { el?.nkSet?.(range ? { from, to } : value); });
  const got = (v) => {
    if (range) { from = v?.from ?? ""; to = v?.to ?? ""; onchange?.({ from, to }); } else { value = v; onchange?.(v); }
  };
</script>
<div class="nk-field">
  {#if label}<label class="nk-field-label" for={id}>{label}</label>{/if}
  <label bind:this={el} class="nk-input nk-datepicker" data-range={range || undefined} data-min={min} data-max={max} use:nk={{ onchange: got }}><input {id} value={range ? (from && to ? `${from} → ${to}` : "") : value}></label>
</div>
