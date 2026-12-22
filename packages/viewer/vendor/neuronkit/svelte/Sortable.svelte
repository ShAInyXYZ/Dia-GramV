<script>
  // <Sortable bind:items label="Layers">{#snippet row(item)}{item.name}{/snippet}</Sortable>
  // items: [{ id, … }]. neuronkit.js moves the rows; the new order comes back as items.
  import { tick } from "svelte";
  import { nk } from "./nk.js";
  let { items = $bindable([]), label, row, onchange } = $props();
  let list = $state();
  async function reorder(ids) {
    const moved = document.activeElement?.closest?.(".nk-sortable-item")?.dataset.value;
    const byId = new Map(items.map((it) => [String(it.id), it]));
    items = ids.map((id) => byId.get(id));
    onchange?.(items);
    await tick();   // the list is rebuilt in the new order: hand focus back to the row that moved
    if (moved) list?.querySelector(`[data-value="${CSS.escape(moved)}"] .nk-sortable-grip`)?.focus();
  }
</script>
{#key items}
  <ul bind:this={list} class="nk-sortable" aria-label={label} use:nk={{ own: true, onchange: reorder }}>
    {#each items as item (item.id)}
      <li class="nk-sortable-item" data-value={item.id}><button class="nk-sortable-grip" aria-label="Move {item.name ?? item.id}"></button>{@render row?.(item)}</li>
    {/each}
  </ul>
{/key}
