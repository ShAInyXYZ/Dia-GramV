<script>
  // <Tabs bind:value tabs={[{ id, label, count?, tone?, disabled? }]}>{#snippet panel(tab)}…{/snippet}</Tabs>
  // Clicked, not hovered; arrows, Home and End move — neuronkit.js does it,
  // the same code as a plain page.
  import { nk, nkId } from "./nk.js";
  let { tabs = [], value = $bindable(tabs[0]?.id), compact = false, panel, onchange } = $props();
  const base = nkId("tabs");
  let box = $state();
  $effect(() => { box?.nkSet?.(value); });
</script>
<div bind:this={box} class="nk-tabs" class:is-compact={compact} use:nk={{ onchange: (v) => { value = v; onchange?.(v); } }}>
  <div class="nk-tabs-list" role="tablist">
    {#each tabs as t (t.id)}
      <button class="nk-tab" role="tab" type="button" id="{base}-{t.id}" data-value={t.id} aria-controls="{base}-{t.id}-panel" aria-selected={t.id === value} disabled={t.disabled}>
        {t.label}{#if t.count != null}<span class="nk-tab-count">{t.count}</span>{/if}{#if t.tone}<span class="nk-led" data-tone={t.tone}></span>{/if}
      </button>
    {/each}
  </div>
  {#each tabs as t (t.id)}
    <div class="nk-tab-panel" id="{base}-{t.id}-panel" hidden={t.id !== value}>{@render panel?.(t)}</div>
  {/each}
</div>
