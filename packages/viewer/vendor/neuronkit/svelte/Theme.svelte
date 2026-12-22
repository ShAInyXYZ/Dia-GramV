<script>
  // <Theme bind:value /> — Light · Dark · System detents; toggle is one key that flips
  // light and dark. It really switches the page (html[data-theme]) and remembers it.
  // Leave value unset to read the current mode.
  import { nk } from "./nk.js";
  let { value = $bindable(), toggle = false, label = "Theme", onchange } = $props();
  let el = $state();
  $effect(() => {
    if (!el?.nkSet) return;
    if (value == null) value = el.querySelector('[aria-checked="true"]')?.dataset.value ?? document.documentElement.dataset.theme;
    else el.nkSet(value);
  });
  const set = (v) => { value = v; onchange?.(v); };
</script>
{#if toggle}<button bind:this={el} class="nk-theme is-toggle nk-icon-button" type="button" aria-label="Switch theme" use:nk={{ onchange: set }}></button>
{:else}<div bind:this={el} class="nk-theme" aria-label={label} use:nk={{ onchange: set }}></div>{/if}
