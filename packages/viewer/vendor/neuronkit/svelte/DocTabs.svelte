<script>
  // <DocTabs bind:tabs bind:value label="Open files" onclose={(id) => …} onadd={() => …} />
  // tabs: [{ id, label?, dirty?, pinned? }]. Click or arrows choose; drag or Shift+arrows
  // reorder (tabs comes back in the new order); Delete, a middle click or the close key
  // closes. onclose returning false keeps the tab: ask, then drop it from tabs yourself.
  // onadd is the + key: push a tab into tabs (and set value to open it).
  import { tick } from "svelte";
  import { nk } from "./nk.js";
  let { tabs = $bindable([]), value = $bindable(tabs[0]?.id), label, add = true, addLabel, onchange, onclose, onadd } = $props();
  let el = $state();
  // the kit moves and wraps the tab nodes, so any change to the list rebuilds it whole
  const shape = $derived(JSON.stringify(tabs.map((t) => [t.id, t.label, !!t.dirty, !!t.pinned])));
  $effect(() => { el?.nkSet?.(value); });
  $effect(() => {
    const node = el;
    if (!node) return;
    const close = (e) => { if (onclose?.(e.detail.value) === false) e.preventDefault(); };
    const plus = () => onadd?.();
    node.addEventListener("nk:close", close);
    node.addEventListener("nk:add", plus);
    return () => { node.removeEventListener("nk:close", close); node.removeEventListener("nk:add", plus); };
  });
  async function got(v, e) {
    const had = el.contains(document.activeElement);
    const order = e.detail.order, byId = new Map(tabs.map((t) => [String(t.id), t]));
    value = v;
    if (order.join("\u0000") !== tabs.map((t) => String(t.id)).join("\u0000")) tabs = order.map((id) => byId.get(id));
    onchange?.(v);
    await tick();   // rebuilt in the new order: hand focus back to the open tab
    if (had) el?.querySelector('[role=tab][aria-selected="true"]')?.focus({ preventScroll: true });
  }
</script>
{#key shape}
  <div bind:this={el} class="nk-doctabs" aria-label={label} data-add={add ? undefined : "false"} data-add-label={addLabel} use:nk={{ onchange: got }}>
    {#each tabs as t (t.id)}
      <button role="tab" type="button" data-value={t.id} class:is-dirty={t.dirty} class:is-pinned={t.pinned} aria-selected={String(t.id) === String(value)}>{t.label ?? t.id}</button>
    {/each}
  </div>
{/key}
