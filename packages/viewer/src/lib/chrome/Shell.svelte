<script lang="ts">
  // The workbench: the kit's app shell — header, rail, the canvas where the
  // main pane would be, and the pinned panel. The canvas owns the screen; the
  // rail and the panel give it room back whenever they are put away.
  import { useSvelteFlow } from '@xyflow/svelte';
  import { dg } from '../stores/diagram.svelte';
  import { hl, EDGE_STYLES } from '../stores/hl.svelte';
  import { ui, typing, setRail, openTab } from '../stores/ui.svelte';
  import { snapshot } from '../exporters';
  import Defs from '../kit/Defs.svelte';
  import AppBar from './AppBar.svelte';
  import Rail from './Rail.svelte';
  import Toolbar from './Toolbar.svelte';
  import Dock from './Dock.svelte';
  import Palette from './Palette.svelte';
  import NewDiagram from './NewDiagram.svelte';
  import Canvas from '../canvas/Canvas.svelte';
  import Mark from '../kit/Mark.svelte';
  import { FIT } from '../canvas/fit';

  const flow = useSvelteFlow();

  function key(e: KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); ui.palette = !ui.palette; return; }
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); dg.save(); return; }
    if (mod && e.key.toLowerCase() === 'z') { if (typing(e)) return; e.preventDefault(); if (e.shiftKey) dg.redo(); else dg.undo(); return; }
    if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); setRail(!ui.railOpen); return; }
    if (typing(e) || ui.palette || ui.creating) return;
    if (e.key === 'Escape') {
      if (hl.flagOpen) hl.flagOpen = null; else if (ui.quickAdd) ui.quickAdd = null; else if (dg.selected) dg.select(null); else ui.sideOpen = false;
      dg.setActive(null); return;
    }
    if (!dg.name) return;
    switch (e.key.toLowerCase()) {
      case 'a': if (dg.simple) break; e.preventDefault(); ui.quickAdd = { ...ui.mouse }; break;
      case 'g': if (dg.simple) break; e.preventDefault(); { const p = flow.screenToFlowPosition(ui.mouse); dg.addFrame({ x: p.x, y: p.y }); } break;
      case 'f': flow.fitView(FIT); break;
      case 's': if (e.shiftKey) { snapshot(); break; } if (dg.frames().length) { dg.simple ? dg.expandAll() : dg.collapseAll(); flow.fitView(FIT); } break;
      case 'l': hl.edgeStyle = EDGE_STYLES[(EDGE_STYLES.indexOf(hl.edgeStyle) + 1) % EDGE_STYLES.length]; dg.touch(); break;
      case '1': hl.colorBy = 'kind'; dg.touch(); break;
      case '2': hl.colorBy = 'status'; dg.touch(); break;
      case 'p': openTab('problems'); break;
      case 'h': openTab('history'); break;
      case 'i': openTab('inspect'); break;
    }
  }
</script>

<svelte:window onkeydown={key} />

<Defs />
<div class="nk-app shell" class:no-rail={!ui.railOpen} class:no-dock={!ui.sideOpen}>
  <AppBar />
  {#if ui.railOpen}<Rail />{/if}
  <main class="nk-main stage">
    <Canvas />
    <Toolbar />
    {#if dg.loaded && !dg.name && !dg.error}
      <div class="void">
        <Mark size={44} />
        <h1>No diagrams in this project yet</h1>
        <p>Ask your agent to map the system, or start one here. Diagrams are plain files in the project’s <code>dgv/</code> folder.</p>
        <button class="nk-button is-primary" onclick={() => (ui.creating = true)}>New diagram</button>
      </div>
    {/if}
    {#if dg.externalChange}
      <div class="nk-banner is-floating note" data-tone="warn" role="status">
        <span class="nk-led" data-tone="warn"></span>
        <p>This diagram changed on disk — probably the agent.</p>
        <button class="nk-button is-sm" onclick={() => dg.open(dg.name!)}>Reload, discard my edits</button>
        <button class="nk-button is-sm is-primary" onclick={() => dg.save()}>Overwrite with mine</button>
      </div>
    {/if}
    {#if dg.error}
      <div class="nk-banner is-floating note" data-tone="crit" role="alert">
        <span class="nk-led" data-tone="crit"></span><p>{dg.error}</p>
      </div>
    {/if}
  </main>
  {#if ui.sideOpen}<Dock />{/if}
</div>
<Palette />
<NewDiagram />

<style>
  .shell { position: relative; }
  .shell.no-rail { grid-template-columns: 0 minmax(0, 1fr) auto; }
  /* the main pane, but a canvas: it fills, it does not scroll, nothing pads it */
  .stage { position: relative; padding: 0; overflow: hidden; }
  .note { position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%); z-index: var(--z-raised); max-width: min(640px, calc(100% - 32px)); }
  .nk-banner.note[data-tone="crit"] { bottom: 72px; }
  .void { position: absolute; inset: 0; z-index: var(--z-raised); display: grid; place-content: center; justify-items: center; gap: 14px; padding: 24px; text-align: center; }
  .void :global(.mark) { fill: var(--faint); margin-bottom: 4px; }
  .void h1 { font: 600 var(--fs-display)/1.2 var(--font-sans); letter-spacing: -.01em; }
  .void p { max-width: 44ch; color: var(--dim); font: 400 var(--fs-body)/1.6 var(--font-sans); }
  .void code { color: var(--text); font: 400 var(--fs-small)/1 var(--font-mono); }
  .void .nk-button { margin-top: 8px; }
  :global(.nk-rail-nav.rail) { overflow-x: hidden; }
  /* narrow: the rail is the first thing to give; the panel floats over the canvas rather than vanishing */
  @media (max-width: 900px) {
    .shell, .shell.no-rail { grid-template: "bar" 54px "main" minmax(0, 1fr) / minmax(0, 1fr); }
    .shell :global(.nk-rail-nav) { display: none; }
    .shell :global(.dock) { display: flex; position: absolute; right: 0; top: 54px; bottom: 0; z-index: var(--z-overlay); max-width: 100vw; border-left: 1px solid var(--line); }
  }
</style>
