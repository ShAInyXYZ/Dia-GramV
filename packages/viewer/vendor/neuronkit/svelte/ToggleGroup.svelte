<script>
  // <ToggleGroup bind:value label="Viewport overlays" items={[{ value, label, icon?, disabled? }]} />
  // value is an array of the keys held down; single makes it one string or null.
  // An item with icon prints that icon, with the label as its name and tooltip.
  import { nk, icon as spriteIcon } from "./nk.js";
  let { value = $bindable(), items = [], single = false, label, onchange } = $props();
  let el = $state();
  const on = (v) => (single ? value === v : (value ?? []).includes(v));
  const glyph = (node, name) => { node.replaceChildren(spriteIcon(name)); };
  $effect(() => { el?.nkSet?.(single ? value ?? null : value ?? []); });
</script>
<div bind:this={el} class="nk-toggle-group" data-single={single || undefined} aria-label={label} use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}>
  {#each items as it (it.value)}
    {#if it.icon}<button type="button" aria-pressed={on(it.value)} data-value={it.value} disabled={it.disabled} aria-label={it.label} data-tooltip={it.label} use:glyph={it.icon}></button>
    {:else}<button type="button" aria-pressed={on(it.value)} data-value={it.value} disabled={it.disabled}>{it.label ?? it.value}</button>{/if}
  {/each}
</div>
