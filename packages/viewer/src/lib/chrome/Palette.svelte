<script lang="ts">
  // Every action, one keystroke away: the kit's command palette over this
  // diagram. It also finds things — a card, a frame, a wire — and flies the
  // canvas to them, which is what a map this size needs more than any menu.
  //
  // The kit reads its items once, when it enhances the dialog, so the list is
  // built when the palette opens and not before: what it offers is what the
  // diagram holds at that moment.
  import { tick } from 'svelte';
  import { useSvelteFlow } from '@xyflow/svelte';
  import { nk } from 'neuronkit/svelte';
  import { NODE_KINDS } from '@dgv/core';
  import { dg } from '../stores/diagram.svelte';
  import { hl, EDGE_STYLES, flash } from '../stores/hl.svelte';
  import { ui, openTab, setTheme } from '../stores/ui.svelte';
  import { snapshot, exportJson, exportC4 } from '../exporters';
  import { FIT } from '../canvas/fit';

  const flow = useSvelteFlow();
  let el = $state<HTMLDialogElement>();
  let input = $state<HTMLInputElement>();

  type Item = { label: string; action: string; hint?: string; kbd?: string; keywords?: string };
  type Group = { label: string; items: Item[] };

  const groups = $derived.by<Group[]>(() => {
    if (!ui.palette) return [];
    const out: Group[] = [];
    const can = !!dg.name, edit = can && !dg.simple;
    const doit: Item[] = [
      { label: 'Add a node', action: 'node', kbd: 'A', hint: 'at the pointer', keywords: 'new create' },
      { label: 'Add a frame', action: 'frame', kbd: 'G', hint: 'wraps the selection', keywords: 'new create group' },
      { label: 'Lay out top to bottom', action: 'layout:TB', keywords: 'arrange auto' },
      { label: 'Lay out left to right', action: 'layout:LR', keywords: 'arrange auto' },
      { label: 'Fit everything', action: 'fit', kbd: 'F', keywords: 'zoom' },
      { label: dg.simple ? 'Unfold every group' : 'Fold every group', action: 'fold', kbd: 'S', keywords: 'simple detail collapse expand' },
      { label: 'Cycle link style', action: 'links', kbd: 'L', hint: hl.edgeStyle, keywords: 'floating routed straight wires' },
      { label: hl.colorBy === 'kind' ? 'Colour by build status' : 'Colour by kind', action: 'colorby', kbd: hl.colorBy === 'kind' ? '2' : '1' },
      { label: ui.theme === 'dark' ? 'Light appearance' : 'Dark appearance', action: 'theme', keywords: 'theme mode' },
      { label: 'Save', action: 'save', kbd: 'Ctrl S' },
      { label: 'Undo', action: 'undo', kbd: 'Ctrl Z' },
      { label: 'Redo', action: 'redo', kbd: 'Ctrl Shift Z' },
      { label: 'Open the problems', action: 'tab:problems', kbd: 'P' },
      { label: 'Open the history', action: 'tab:history', kbd: 'H' },
      { label: 'Download a picture (SVG)', action: 'svg', kbd: '⇧S', keywords: 'export snapshot' },
      { label: 'Download the file (JSON)', action: 'json', keywords: 'export' },
      { label: 'Download the C4 model (DSL)', action: 'c4', keywords: 'export structurizr' },
    ];
    out.push({ label: 'Do', items: (can ? doit : doit.filter((i) => i.action === 'theme')).filter((i) => edit || !['node', 'frame'].includes(i.action)) });

    if (can) {
      const things: Item[] = [];
      for (const n of dg.flowNodes) {
        const d: any = n.data;
        if (n.type === 'frame') things.push({ label: d.label, action: `go:${n.id}`, hint: 'frame', keywords: `${n.id} frame` });
        else things.push({ label: d.label, action: `go:${n.id}`, hint: `${NODE_KINDS[d.kind]?.label ?? d.kind ?? 'group'}${d.tech ? ' · ' + d.tech : ''}`, keywords: `${n.id} ${d.kind ?? ''} ${d.tech ?? ''}` });
      }
      for (const e of dg.flowEdges) things.push({ label: `${e.source} → ${e.target}`, action: `go:${e.id}`, hint: [e.data?.kind ?? 'sync', e.data?.protocol].filter(Boolean).join(' · '), keywords: `${e.id} ${e.data?.label ?? ''} ${e.data?.protocol ?? ''}` });
      out.push({ label: 'Go to', items: things });
      if (edit) out.push({ label: 'Add', items: Object.entries(NODE_KINDS).map(([k, v]) => ({ label: `Add ${v.label}`, action: `add:${k}`, hint: v.hint.split(':')[0].slice(0, 44), keywords: `${k} new node ${v.shape}` })) });
    }
    if (dg.list.length) out.push({ label: 'Diagrams', items: dg.list.map((d) => ({ label: d.title ?? d.name, action: `open:${d.name}`, hint: `${d.nodes} nodes · ${d.edges} edges`, keywords: d.name })) });
    return out;
  });

  // the dialog follows ui.palette; the kit's filter runs once the items exist
  $effect(() => {
    if (!el) return;
    if (ui.palette && !el.open) { el.showModal(); tick().then(() => input?.dispatchEvent(new Event('input'))); }
    else if (!ui.palette && el.open) el.close();
  });

  function viewCentre() {
    const host = document.querySelector('.svelte-flow') as HTMLElement | null;
    const r = host?.getBoundingClientRect() ?? { left: 0, top: 0, width: 800, height: 600 };
    const p = flow.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    return { x: Math.round((p.x - 130) / 12) * 12, y: Math.round((p.y - 40) / 12) * 12 };
  }
  function go(id: string) {
    const e = dg.edge(id);
    if (e && !dg.node(id)) { flash(id); dg.select({ type: 'edge', id }); flow.fitView({ nodes: [{ id: e.source }, { id: e.target }], duration: 300, maxZoom: 1 }); }
    else { const n = dg.node(id); if (!n) return; flash(id); dg.select({ type: n.type === 'dgv' ? 'node' : 'frame', id }); flow.fitView({ nodes: [{ id }], duration: 300, maxZoom: 1.1 }); }
    ui.sideOpen = true; ui.tab = 'inspect';
  }
  function run(a: string) {
    ui.palette = false;
    const [cmd, arg] = a.split(/:(.*)/s);
    switch (cmd) {
      case 'go': go(arg); break;
      case 'open': dg.open(arg); break;
      case 'add': dg.addNode(arg, viewCentre()); ui.sideOpen = true; ui.tab = 'inspect'; break;
      case 'node': ui.quickAdd = { x: window.innerWidth / 2 - 150, y: 140 }; break;
      case 'frame': dg.addFrame(viewCentre()); break;
      case 'layout': dg.relayout(arg as 'TB' | 'LR'); flow.fitView(FIT); break;
      case 'fit': flow.fitView(FIT); break;
      case 'fold': dg.simple ? dg.expandAll() : dg.collapseAll(); flow.fitView(FIT); break;
      case 'links': hl.edgeStyle = EDGE_STYLES[(EDGE_STYLES.indexOf(hl.edgeStyle) + 1) % EDGE_STYLES.length]; dg.touch(); break;
      case 'colorby': hl.colorBy = hl.colorBy === 'kind' ? 'status' : 'kind'; dg.touch(); break;
      case 'theme': setTheme(ui.theme === 'dark' ? 'light' : 'dark'); break;
      case 'save': dg.save(); break;
      case 'undo': dg.undo(); break;
      case 'redo': dg.redo(); break;
      case 'tab': openTab(arg as 'problems' | 'history'); break;
      case 'svg': snapshot(); break;
      case 'json': exportJson(); break;
      case 'c4': exportC4(); break;
    }
  }
</script>

<dialog bind:this={el} class="nk-command" aria-label="Commands" onclose={() => (ui.palette = false)} use:nk={{ onconfirm: run }}>
  <label class="nk-command-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg><input bind:this={input} placeholder="Find a card, add a node, run a command" aria-label="Command" /></label>
  <div class="nk-command-list">
    {#each groups as g (g.label)}
      {#if g.items.length}
        <div class="nk-command-group">{g.label}</div>
        {#each g.items as it (it.action + it.label)}
          <button class="nk-command-item" type="button" data-action={it.action} data-text={it.label} data-keywords={`${it.keywords ?? ''} ${it.hint ?? ''}`}><span>{it.label}</span>{#if it.hint}<small>{it.hint}</small>{/if}{#if it.kbd}<kbd class="nk-kbd">{it.kbd}</kbd>{/if}</button>
        {/each}
      {/if}
    {/each}
  </div>
  <div class="nk-command-foot"><span><kbd class="nk-kbd">↑</kbd><kbd class="nk-kbd">↓</kbd>move</span><span><kbd class="nk-kbd">↵</kbd>run</span><span><kbd class="nk-kbd">Esc</kbd>close</span></div>
</dialog>
