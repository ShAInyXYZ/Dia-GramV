<script>
  // <Select bind:value options={[{ value, label, desc?, disabled? }]} label="Edge" />
  // A native <select> stays the source of truth; neuronkit.js draws the menu.
  // An option with desc gets a second line.
  // multiple: <Select multiple bind:value={rigs} placeholder="Any rig" … /> — value is an array.
  import { nk, nkId } from "./nk.js";
  let { value = $bindable(), options = [], label, hint, placeholder, multiple = false, disabled = false, id = nkId("select"), onchange } = $props();
  let el = $state();
  // always hand the value over: bind:value has already moved the native select,
  // but only nkSet repaints the kit's trigger
  $effect(() => { el?.nkSet?.(multiple ? value ?? [] : value ?? ""); });
</script>
<div class="nk-field">
  {#if label}<label class="nk-field-label" for={id}>{label}{#if hint}<span class="nk-field-hint">{hint}</span>{/if}</label>{/if}
  {#if multiple}
    <select bind:this={el} {id} class="nk-select" multiple {disabled} data-placeholder={placeholder} bind:value onchange={() => onchange?.(value)} use:nk>
      {#each options as o (o.value)}<option value={o.value} disabled={o.disabled} data-desc={o.desc}>{o.label ?? o.value}</option>{/each}
    </select>
  {:else}
    <select bind:this={el} {id} class="nk-select" {disabled} data-placeholder={placeholder} bind:value onchange={() => onchange?.(value)} use:nk>
      {#each options as o (o.value)}<option value={o.value} disabled={o.disabled} data-desc={o.desc}>{o.label ?? o.value}</option>{/each}
    </select>
  {/if}
</div>
