<script lang="ts">
  // What changed, on which element, by whom — in the dock. Grouped by element:
  // the question it answers is "what happened to this node", not "what
  // happened at 14:02", though the timeline is one press away. Opening it is
  // what marks the changes as seen.
  import { useSvelteFlow } from '@xyflow/svelte';
  import { describeChange } from '@dgv/core';
  import { dg, type HistEntry } from '../stores/diagram.svelte';
  import { flash } from '../stores/hl.svelte';
  import { ago } from '../time';
  import { kindInk, frameInk } from '../look';

  const flow = useSvelteFlow();
  let mode = $state<'element' | 'time'>('element');
  let expanded = $state<string | null>(null);
  // Re-render the relative times now and then; the entries themselves do not change.
  let now = $state(Date.now());
  $effect(() => { const t = setInterval(() => (now = Date.now()), 30_000); return () => clearInterval(t); });
  $effect(() => { dg.markHistorySeen(); });

  type Group = { key: string; type: string; id: string; label: string; kind?: string; gone: boolean; entries: HistEntry[]; last: string; unread: number };
  const groups = $derived.by<Group[]>(() => {
    const m = new Map<string, Group>();
    for (const e of dg.history) {
      const key = `${e.type}:${e.id}`;
      let g = m.get(key);
      if (!g) { g = { key, type: e.type, id: e.id, label: '', kind: e.kind, gone: false, entries: [], last: e.at, unread: 0 }; m.set(key, g); }
      g.entries.push(e); g.last = e.at;
      if (e.kind) g.kind = e.kind;
      if (dg.isNew(e)) g.unread++;
    }
    for (const g of m.values()) {
      const live = liveOf(g.type, g.id);
      g.gone = !live && g.type !== 'meta';
      let seen = '';
      for (const e of g.entries) if (e.label) seen = e.label;
      g.label = live?.label ?? (seen || (g.type === 'meta' ? dg.meta?.title ?? 'diagram' : ''));
      g.kind = live?.kind ?? g.kind;
      g.entries.reverse();
    }
    return [...m.values()].sort((a, b) => (b.last > a.last ? 1 : b.last < a.last ? -1 : 0));
  });
  const timeline = $derived([...dg.history].reverse());
  const last = $derived(dg.history[dg.history.length - 1]);

  function liveOf(type: string, id: string): { label: string; kind?: string; tone?: string } | null {
    if (type === 'edge') { const e = dg.edge(id); return e ? { label: `${e.source} → ${e.target}` } : null; }
    const n = dg.node(id); if (!n) return null;
    const d = n.data as any;
    return { label: d.label, kind: d.kind, tone: d.tone };
  }
  const dotOf = (g: Group) => g.type === 'node' && g.kind ? kindInk(g.kind) : g.type === 'frame' ? frameInk(liveOf('frame', g.id)?.tone) : 'var(--faint)';
  const who = (by: string) => (by === 'viewer' ? 'you' : by);

  function go(type: string, id: string) {
    if (type === 'meta') return;
    if (type === 'edge') { const e = dg.edge(id); if (!e) return; flash(id); dg.select({ type: 'edge', id }); flow.fitView({ nodes: [{ id: e.source }, { id: e.target }], duration: 300, maxZoom: 1 }); return; }
    const n = dg.node(id); if (!n) return;
    flash(id); dg.select({ type: n.type === 'frame' ? 'frame' : 'node', id });
    flow.fitView({ nodes: [{ id }], duration: 300, maxZoom: 1.1 });
  }
  function pick(g: Group) { expanded = expanded === g.key ? null : g.key; if (!g.gone) go(g.type, g.id); }
</script>

<div class="pane">
  <div class="nk-section">
    <span class="nk-section-title">{dg.history.length} {dg.history.length === 1 ? 'change' : 'changes'}</span>
    <span class="modes">
      <button class="nk-button is-sm is-ghost" aria-pressed={mode === 'element'} onclick={() => (mode = 'element')}>By element</button>
      <button class="nk-button is-sm is-ghost" aria-pressed={mode === 'time'} onclick={() => (mode = 'time')}>Timeline</button>
    </span>
  </div>
  {#if last}<p class="nk-note is-mono">last {ago(last.at, now)} by {who(last.by)}</p>{/if}

  {#if !dg.history.length}
    <p class="nk-empty">Nothing on record yet. Every save — yours or the agent’s — that changes the architecture lands here. Moving cards does not count.</p>
  {:else if mode === 'element'}
    <div class="list">
      {#each groups as g (g.key)}
        <button class="row" class:gone={g.gone} class:x={expanded === g.key} onclick={() => pick(g)}>
          <i class="dot" style="background:{dotOf(g)}"></i>
          <span class="id">{g.id}</span>
          <span class="lbl">{g.label}{#if g.gone} <em>removed</em>{/if}</span>
          {#if g.unread}<span class="nk-badge" data-tone="info">{g.unread}</span>{/if}
          <span class="n">{g.entries.length}</span>
          <span class="when">{ago(g.last, now)}</span>
        </button>
        {#if expanded === g.key}
          <div class="entries">
            {#each g.entries as e}
              <div class="entry" class:unread={dg.isNew(e)}>
                <span class="when">{ago(e.at, now)}</span><span class="by">{who(e.by)}</span><span class="what">{describeChange(e)}</span>
              </div>
            {/each}
          </div>
        {/if}
      {/each}
    </div>
  {:else}
    <ol class="nk-timeline">
      {#each timeline as e, i (e.at + e.type + e.id + e.op + i)}
        <li data-tone={dg.isNew(e) ? 'info' : undefined}>
          <time>{ago(e.at, now)}</time>
          <b><button class="jump" onclick={() => go(e.type, e.id)}>{describeChange(e)}</button></b>
          <p><code>{e.id}</code> · {who(e.by)}</p>
        </li>
      {/each}
    </ol>
  {/if}
</div>

<style>
  .pane { padding: 4px var(--body-inset) 24px; }
  .nk-section:first-child { margin-top: 0; }
  .modes { display: flex; gap: 2px; }
  .modes .nk-button { min-height: 24px; padding: 0 9px; font-size: var(--fs-micro); }
  .nk-note { padding-top: 0; }
  .list { display: grid; gap: 2px; margin: 6px 0 0; }
  .row { display: flex; align-items: center; gap: 9px; width: calc(100% + 16px); margin: 0 -8px; padding: 0 8px; min-height: 32px; border: 0; border-radius: var(--r); corner-shape: var(--corner, round); background: transparent; color: var(--text); text-align: left; cursor: pointer; font: 500 var(--fs-small)/1 var(--font-sans); }
  .row:hover, .row.x { background: var(--s2); }
  .row.x { border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
  .row.gone .lbl { color: var(--dim); }
  .row .lbl em { font: 400 var(--fs-micro)/1 var(--font-mono); font-style: normal; color: var(--dim); }
  .dot { width: 6px; height: 6px; border-radius: 1.5px; flex: none; }
  .id { flex: none; font: 400 var(--fs-small)/1 var(--font-mono); }
  .lbl { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
  .n { font: 400 var(--fs-micro)/1 var(--font-mono); color: var(--dim); }
  .when { flex: none; min-width: 52px; font: 400 var(--fs-micro)/1 var(--font-mono); color: var(--dim); text-align: right; }
  .by { flex: none; min-width: 38px; font: 400 var(--fs-micro)/1 var(--font-mono); color: var(--muted); }
  .entries { margin: 0 -8px 6px; padding: 4px 8px 8px 22px; background: var(--s2); border-radius: 0 0 var(--r) var(--r); }
  .entry { display: flex; gap: 10px; align-items: baseline; margin-left: -8px; padding: 4px 0 4px 8px; border-left: 2px solid transparent; font: 400 var(--fs-small)/1.4 var(--font-sans); color: var(--muted); }
  .entry.unread { border-left-color: var(--accent); }
  .entry .what { flex: 1; min-width: 0; color: var(--text); }
  .nk-timeline { margin-top: 12px; }
  .nk-timeline time { margin-left: -12px; white-space: nowrap; }
  .jump { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .jump:hover { color: var(--accent); }
</style>
