<script>
  // <InlineEdit bind:value label="Run name" placeholder="Name this run" />
  // Click or Enter edits in place; Enter or leaving commits, Escape reverts.
  // Empty keeps the old value unless allowEmpty.
  import { untrack } from "svelte";
  import { nk } from "./nk.js";
  let { value = $bindable(""), label, placeholder, allowEmpty = false, onchange } = $props();
  let el = $state();
  const first = untrack(() => value);   // the kit reads its text once; nkSet does the rest
  $effect(() => { el?.nkSet?.(value); });
</script>
<span bind:this={el} class="nk-inline-edit" data-label={label} data-placeholder={placeholder} data-allow-empty={allowEmpty || undefined} use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}>{first}</span>
