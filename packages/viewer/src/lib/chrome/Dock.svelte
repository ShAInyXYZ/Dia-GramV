<script lang="ts">
  // The panel on the right, in the kit's aside: three views of the same
  // diagram — the thing you have selected, what is wrong with it, and what
  // changed. It opens on a selection and when a count in the bar is pressed;
  // it never opens to interrupt.
  import { Tabs, IconButton } from 'neuronkit/svelte';
  import { dg } from '../stores/diagram.svelte';
  import { ui, setDockWidth, type Tab } from '../stores/ui.svelte';
  import Inspector from '../panels/Inspector.svelte';
  import Problems from '../panels/Problems.svelte';
  import History from '../panels/History.svelte';
  import Icon from '../kit/Icon.svelte';

  const errs = $derived(dg.diagnostics.filter((d) => d.severity === 'error').length);
  const warns = $derived(dg.diagnostics.filter((d) => d.severity === 'warning').length);
  const tabs = $derived([
    { id: 'inspect', label: 'Inspect' },
    { id: 'problems', label: 'Problems', count: errs + warns || undefined },
    { id: 'history', label: 'History', count: dg.newCount || undefined },
  ]);

  let dragging = $state(false);
  function startResize(e: PointerEvent) {
    const grip = e.currentTarget as HTMLElement; grip.setPointerCapture(e.pointerId);
    dragging = true; const x0 = e.clientX, w0 = ui.sideW;
    const mv = (ev: PointerEvent) => { ui.sideW = Math.max(300, Math.min(620, w0 + (x0 - ev.clientX))); };
    const up = () => { dragging = false; setDockWidth(ui.sideW); grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); };
    grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up);
  }
</script>

<aside class="nk-aside dock" class:dragging style:width="{ui.sideW}px" aria-label="Panel">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="grip" onpointerdown={startResize}></div>
  <Tabs compact bind:value={ui.tab} tabs={tabs as any}>
    {#snippet panel(t: { id: Tab })}
      {#if t.id === ui.tab}
        {#if t.id === 'inspect'}<Inspector />{:else if t.id === 'problems'}<Problems />{:else}<History />{/if}
      {/if}
    {/snippet}
  </Tabs>
  <IconButton label="Close the panel" data-tooltip="Close the panel" data-tooltip-key="Esc" class="nk-icon-button is-ghost close" onclick={() => (ui.sideOpen = false)}><Icon name="x" /></IconButton>
</aside>

<style>
  .dock { position: relative; display: flex; flex-direction: column; padding: 0; overflow: hidden; background: var(--bg); min-width: 0; }
  .dock.dragging { user-select: none; }
  .grip { position: absolute; left: -3px; top: 0; bottom: 0; width: 7px; cursor: col-resize; z-index: 3; }
  .grip::after { content: ''; position: absolute; left: 3px; top: 0; bottom: 0; width: 1px; background: var(--accent); opacity: 0; transition: opacity var(--t-fast); }
  .grip:hover::after, .dragging .grip::after { opacity: .7; }
  .dock :global(.nk-tabs) { display: flex; flex-direction: column; flex: 1; min-height: 0; }
  .dock :global(.nk-tabs-list) { flex: none; padding: 6px 48px 0 var(--body-inset); gap: 2px; box-shadow: inset 0 -1px 0 var(--line); }
  .dock :global(.nk-tab-panel) { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 0 0; }
  .dock :global(.nk-tab-panel[hidden]) { display: none; }
  .dock :global(.close) { position: absolute; top: 9px; right: 10px; }
</style>
