<script lang="ts">
  // The key, as the kit's rail: what each glyph, line and lamp means, only for
  // what is on this canvas. Point at an entry to spotlight it, press it to
  // keep the spotlight. It reads without a click; the click only holds it.
  import { NODE_KINDS, EDGE_KINDS, STATUSES } from '@dgv/core';
  import Glyph from '../kit/Glyph.svelte';
  import EdgeGlyph from '../kit/EdgeGlyph.svelte';
  import { hl } from '../stores/hl.svelte';
  import { dg } from '../stores/diagram.svelte';
  import { kindInk, statusTone } from '../look';

  const GROUPS: { label: string; roles: string[] }[] = [
    { label: 'Clients', roles: ['client'] },
    { label: 'Compute', roles: ['compute'] },
    { label: 'Interfaces', roles: ['iface', 'code', 'adapter'] },
    { label: 'Data', roles: ['store', 'broker'] },
    { label: 'Outside', roles: ['external', 'infra'] },
  ];
  const present = $derived(new Set(dg.nodes.filter((n) => n.type === 'dgv').map((n) => (n.data as any).kind as string)));
  const groups = $derived(GROUPS.map((g) => ({ ...g, kinds: Object.keys(NODE_KINDS).filter((k) => present.has(k) && g.roles.includes(NODE_KINDS[k].role)) })).filter((g) => g.kinds.length));
  const edgeKinds = $derived(Object.keys(EDGE_KINDS).filter((k) => dg.edges.some((e) => (e.data?.kind ?? 'sync') === k)));
  const statuses = $derived(Object.keys(STATUSES).filter((s) => dg.nodes.some((n) => (n.data as any).status === s)));
  const count = (k: string) => dg.nodes.filter((n) => (n.data as any).kind === k).length;
  const countStatus = (s: string) => dg.nodes.filter((n) => (n.data as any).status === s).length;

  // spotlight: hover previews, click pins (click again to unpin)
  let pinned = $state<{ kind?: string; edge?: string } | null>(null);
  const hover = (f: { kind?: string; edge?: string } | null) => { if (!pinned) { hl.kindFilter = f?.kind ?? null; hl.edgeFilter = f?.edge ?? null; } };
  const pin = (f: { kind?: string; edge?: string }) => {
    pinned = pinned && pinned.kind === f.kind && pinned.edge === f.edge ? null : f;
    hl.kindFilter = pinned?.kind ?? null; hl.edgeFilter = pinned?.edge ?? null;
  };
</script>

<nav class="nk-rail-nav rail" aria-label="Key">
  {#each groups as g (g.label)}
    <b>{g.label}</b>
    {#each g.kinds as k (k)}
      <button class="row" aria-pressed={pinned?.kind === k} onmouseenter={() => hover({ kind: k })} onmouseleave={() => hover(null)} onfocus={() => hover({ kind: k })} onblur={() => hover(null)} onclick={() => pin({ kind: k })} data-tooltip={NODE_KINDS[k].hint} data-tooltip-side="right">
        <span class="sign" style:color={kindInk(k)}><Glyph kind={k} size={20} /></span>
        <span class="name">{NODE_KINDS[k].label}</span>
        <span class="n">{count(k)}</span>
      </button>
    {/each}
  {/each}
  {#if edgeKinds.length}
    <b>Links</b>
    {#each edgeKinds as k (k)}
      <button class="row" aria-pressed={pinned?.edge === k} onmouseenter={() => hover({ edge: k })} onmouseleave={() => hover(null)} onfocus={() => hover({ edge: k })} onblur={() => hover(null)} onclick={() => pin({ edge: k })} data-tooltip={EDGE_KINDS[k].hint} data-tooltip-side="right">
        <span class="sign"><EdgeGlyph kind={k} w={30} /></span>
        <span class="name">{EDGE_KINDS[k].label}</span>
        <span class="n">{dg.edges.filter((e) => (e.data?.kind ?? 'sync') === k).length}</span>
      </button>
    {/each}
  {/if}
  {#if statuses.length}
    <b>Build status</b>
    {#each statuses as s (s)}
      <div class="row static"><span class="sign"><i class="nk-led" class:unlit={statusTone(s) === 'idle'} data-tone={statusTone(s)}></i></span><span class="name">{STATUSES[s].label}</span><span class="n">{countStatus(s)}</span></div>
    {/each}
  {/if}
  {#if !groups.length}<p class="empty">Nothing on the canvas yet. Press <kbd class="nk-kbd">A</kbd> to add a node.</p>{/if}
  <div class="grow"></div>
  {#if dg.dir}<div class="dir" title={dg.dir}><span>{dg.dir}</span></div>{/if}
</nav>

<style>
  .rail { padding-bottom: 10px; }
  .rail b { margin-top: 18px; }
  .row { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; align-items: center; gap: 10px; width: 100%; min-height: 32px; padding: 0 10px 0 8px; border: 0; border-radius: calc(8px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: transparent; color: var(--muted); text-align: left; cursor: pointer; font: 400 var(--fs-body)/1.35 var(--font-sans); }
  .row:hover { background: var(--s2); color: var(--text); }
  .row[aria-pressed="true"] { background: var(--shell); color: var(--text); box-shadow: inset 0 0 0 1px var(--accent-line); }
  .row.static { cursor: default; }
  .row.static:hover { background: transparent; color: var(--muted); }
  .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .n { font: 400 var(--fs-small)/1 var(--font-mono); color: var(--muted); font-variant-numeric: tabular-nums; }
  .sign { display: grid; place-items: center; width: 30px; }
  .unlit { background: none !important; box-shadow: inset 0 0 0 1.2px var(--port-any); }
  .empty { margin: 14px 10px; font: 400 var(--fs-small)/1.5 var(--font-sans); color: var(--muted); }
  .grow { flex: 1; }
  /* where the file lives: the long end is the part that tells projects apart, so it truncates from the left */
  .dir { margin: 14px 10px 4px; padding-top: 10px; border-top: 1px solid var(--line); overflow: hidden; direction: rtl; text-align: left; white-space: nowrap; text-overflow: ellipsis; font: 400 var(--fs-micro)/1.4 var(--font-mono); color: var(--muted); }
  .dir span { direction: ltr; unicode-bidi: plaintext; }
</style>
