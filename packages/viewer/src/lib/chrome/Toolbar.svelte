<script lang="ts">
  // The canvas's tools, on the kit's floating toolbar: undo, add, arrange, look.
  // One Tab stop, arrows move inside it (the kit does that). Nothing here is
  // labelled in words — each key has a tooltip with its shortcut — so the bar
  // stays the width of its keys.
  import { useSvelteFlow } from '@xyflow/svelte';
  import { IconButton } from 'neuronkit/svelte';
  import { dg } from '../stores/diagram.svelte';
  import { hl, EDGE_STYLES, type EdgeStyle } from '../stores/hl.svelte';
  import { ui, setTheme } from '../stores/ui.svelte';
  import Icon from '../kit/Icon.svelte';
  import { FIT } from '../canvas/fit';
  import KitMenu from '../kit/KitMenu.svelte';

  const flow = useSvelteFlow();
  const selCount = $derived(dg.nodes.filter((n) => n.selected && n.type !== 'frame').length);
  const fit = () => flow.fitView(FIT);

  function centerOfView() {
    const el = document.querySelector('.svelte-flow') as HTMLElement | null;
    const r = el?.getBoundingClientRect() ?? { left: 0, top: 0, width: 800, height: 600 };
    const p = flow.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    return { x: p.x - 180, y: p.y - 100 };
  }
  const EDGE_LABEL: Record<EdgeStyle, [string, string]> = { floating: ['Floating', 'straight to the nearest edge, curved'], routed: ['Routed', 'steps around the cards'], straight: ['Straight', 'a line between the two'] };
  const view = $derived([
    { heading: 'Links' },
    ...EDGE_STYLES.map((s) => ({ label: EDGE_LABEL[s][0], desc: EDGE_LABEL[s][1], action: `edge:${s}`, checked: hl.edgeStyle === s, kbd: s === 'floating' ? 'L' : undefined })),
    { separator: true },
    { heading: 'Colour by' },
    { label: 'Kind', desc: 'each card’s kind in its own ink', action: 'by:kind', checked: hl.colorBy === 'kind', kbd: '1' },
    { label: 'Build status', desc: 'rings and lamps say how far along', action: 'by:status', checked: hl.colorBy === 'status', kbd: '2' },
    { separator: true },
    { heading: 'Appearance' },
    { label: 'Dark', action: 'theme:dark', checked: ui.theme === 'dark' },
    { label: 'Light', action: 'theme:light', checked: ui.theme === 'light' },
  ]);
  function pick(a: string) {
    if (a.startsWith('edge:')) { hl.edgeStyle = a.slice(5) as EdgeStyle; dg.touch(); }
    else if (a.startsWith('by:')) { hl.colorBy = a.slice(3) as 'kind' | 'status'; dg.touch(); }
    else if (a.startsWith('theme:')) setTheme(a.slice(6) as 'dark' | 'light');
  }
</script>

<div class="bars">
  <div class="nk-toolbar is-floating" aria-label="Canvas tools">
    <div class="nk-toolbar-group">
      <IconButton label="Undo" data-tooltip="Undo" data-tooltip-key="Ctrl Z" class="nk-icon-button is-ghost" disabled={!dg.canUndo} onclick={() => dg.undo()}><Icon name="undo" /></IconButton>
      <IconButton label="Redo" data-tooltip="Redo" data-tooltip-key="Ctrl Shift Z" class="nk-icon-button is-ghost" disabled={!dg.canRedo} onclick={() => dg.redo()}><Icon name="redo" /></IconButton>
    </div>
    <i class="nk-rule is-vertical"></i>
    <div class="nk-toolbar-group">
      <IconButton label="Add a frame" data-tooltip={selCount ? 'Wrap the selection in a frame' : 'Add a frame'} data-tooltip-key="G" class="nk-icon-button is-ghost" disabled={!dg.name || dg.simple} onclick={() => dg.addFrame(centerOfView())}><Icon name="frame" /></IconButton>
      <IconButton label="Add a node" data-tooltip="Add a node — or double-click the canvas" data-tooltip-key="A" class="nk-icon-button is-ghost" disabled={!dg.name || dg.simple} onclick={() => (ui.quickAdd = { x: window.innerWidth / 2 - 150, y: 120 })}><Icon name="node" /></IconButton>
    </div>
    <i class="nk-rule is-vertical"></i>
    <div class="nk-toolbar-group">
      <IconButton label="Lay out top to bottom" data-tooltip={dg.simple ? 'Lay the folded view out top to bottom' : 'Lay out top to bottom'} class="nk-icon-button is-ghost" disabled={!dg.name} onclick={() => { dg.relayout('TB'); fit(); }}><Icon name="layout-v" /></IconButton>
      <IconButton label="Lay out left to right" data-tooltip={dg.simple ? 'Lay the folded view out left to right' : 'Lay out left to right'} class="nk-icon-button is-ghost" disabled={!dg.name} onclick={() => { dg.relayout('LR'); fit(); }}><Icon name="layout-h" /></IconButton>
      <IconButton label="Fit to screen" data-tooltip="Fit everything" data-tooltip-key="F" class="nk-icon-button is-ghost" onclick={fit}><Icon name="fit" /></IconButton>
    </div>
    <i class="nk-rule is-vertical"></i>
    <div class="nk-toolbar-group">
      <!-- A way of looking, not an edit: nothing here reaches the file. -->
      <IconButton label="Fold groups" data-tooltip={dg.simple ? 'Unfold every group — back to the full diagram' : 'Fold every group into one node'} data-tooltip-key="S" class="nk-icon-button is-ghost" pressed={dg.simple} disabled={!dg.name || !dg.frames().length} onclick={() => { dg.simple ? dg.expandAll() : dg.collapseAll(); fit(); }}><Icon name="fold" /></IconButton>
      <button class="nk-icon-button is-ghost" data-menu="dgv-view" aria-label="View options" data-tooltip="View — links, colour, appearance"><Icon name="sliders" /></button>
    </div>
  </div>
  <KitMenu id="dgv-view" items={view} onselect={pick} />

  {#if selCount >= 2}
    <div class="nk-toolbar is-floating align" aria-label="Align the selection">
      <span class="count">{selCount} selected</span>
      <div class="nk-toolbar-group">
        <IconButton label="Align left" data-tooltip="Align left edges" class="nk-icon-button is-ghost" onclick={() => dg.align('left')}><Icon name="layout-align-left" /></IconButton>
        <IconButton label="Align centres" data-tooltip="Align centres" class="nk-icon-button is-ghost" onclick={() => dg.align('hcenter')}><Icon name="layout-align-center" /></IconButton>
        <IconButton label="Align tops" data-tooltip="Align top edges" class="nk-icon-button is-ghost" onclick={() => dg.align('top')}><Icon name="layout-align-left" rotate={90} /></IconButton>
        <IconButton label="Spread horizontally" data-tooltip="Spread evenly, left to right" class="nk-icon-button is-ghost" onclick={() => dg.align('hspread')}><Icon name="layout-distribute" /></IconButton>
        <IconButton label="Spread vertically" data-tooltip="Spread evenly, top to bottom" class="nk-icon-button is-ghost" onclick={() => dg.align('vspread')}><Icon name="layout-distribute" rotate={90} /></IconButton>
      </div>
    </div>
  {/if}
</div>

<style>
  .bars { position: absolute; top: 12px; left: 50%; transform: translateX(-50%); z-index: var(--z-raised); display: flex; flex-direction: column; align-items: center; gap: 8px; pointer-events: none; }
  .bars > :global(.nk-toolbar) { pointer-events: auto; }
  .align { align-items: center; gap: 8px; padding-left: 12px; }
  .count { color: var(--dim); font: 500 var(--fs-micro)/1 var(--font-mono); letter-spacing: .12em; text-transform: uppercase; white-space: nowrap; }
</style>
