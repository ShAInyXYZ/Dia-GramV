<script>
  // <TagInput bind:value placeholder="Add a label" name="labels" /> — value is an array of strings.
  import { nk } from "./nk.js";
  let { value = $bindable([]), placeholder, name, label = "Tags", onchange } = $props();
  let el = $state();
  // always hand it over: Svelte has already rewritten data-value by the time this runs
  $effect(() => { el?.nkSet?.(value); });
</script>
<div bind:this={el} class="nk-taginput" data-name={name} data-value={JSON.stringify(value)} use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}><input {placeholder} aria-label={label}></div>
