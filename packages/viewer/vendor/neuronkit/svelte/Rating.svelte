<script>
  // <Rating bind:value label="Render quality" /> — 1 to 5, null is not rated (prints —).
  // readonly only displays, and shows a half: <Rating value={3.5} readonly label="Average" />
  import { nk } from "./nk.js";
  let { value = $bindable(null), readonly = false, disabled = false, label, name, onchange } = $props();
  let el = $state();
  $effect(() => { el?.nkSet?.(value); });
</script>
<div bind:this={el} class="nk-rating" data-value={value} data-readonly={readonly || undefined} data-disabled={disabled || undefined} data-name={name} aria-label={label} use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}></div>
