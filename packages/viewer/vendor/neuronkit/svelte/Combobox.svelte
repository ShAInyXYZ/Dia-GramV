<script>
  // <Combobox bind:value options={[{ value, label? }]} label="Model" strict />
  import { nk, nkId } from "./nk.js";
  let { value = $bindable(""), options = [], label, hint, placeholder, strict = false, id = nkId("combo"), onchange } = $props();
  let box;
  $effect(() => { box?.nkSet?.(value); });
</script>
<div class="nk-field">
  {#if label}<label class="nk-field-label" for={id}>{label}{#if hint}<span class="nk-field-hint">{hint}</span>{/if}</label>{/if}
  <label bind:this={box} class="nk-input nk-combobox" data-strict={strict || undefined} use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}>
    <input {id} list="{id}-list" {placeholder} value={value}>
  </label>
  <datalist id="{id}-list">{#each options as o (o.value)}<option value={o.value} label={o.label}></option>{/each}</datalist>
</div>
