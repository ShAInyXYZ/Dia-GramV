<script lang="ts">
  // What the linter and the flags say is wrong, worst first. A row is one
  // fact — the rule, what is wrong, the fix if there is one — and pressing it
  // flies the canvas to the element.
  import { useSvelteFlow } from '@xyflow/svelte';
  import { dg } from '../stores/diagram.svelte';
  import { flash } from '../stores/hl.svelte';
  import Icon from '../kit/Icon.svelte';

  const flow = useSvelteFlow();
  let showInfo = $state(false);
  const by = (sev: string) => dg.diagnostics.filter((d) => d.severity === sev);
  const errors = $derived(by('error')), warnings = $derived(by('warning')), notes = $derived(by('info'));
  const groups = $derived([
    { id: 'error', title: 'Errors', tone: 'crit', items: errors },
    { id: 'warning', title: 'Warnings', tone: 'warn', items: warnings },
    ...(showInfo ? [{ id: 'info', title: 'Notes', tone: 'idle', items: notes }] : []),
  ].filter((g) => g.items.length));

  function go(d: any) {
    const id = d.subject?.id; if (!id) return;
    flash(id);
    if (d.subject.type === 'edge') { const e = dg.edge(id); if (e) { dg.select({ type: 'edge', id }); flow.fitView({ nodes: [{ id: e.source }, { id: e.target }], duration: 300, maxZoom: 1 }); } }
    else { const n = dg.node(id); if (n) { dg.select({ type: n.type === 'frame' ? 'frame' : 'node', id }); flow.fitView({ nodes: [{ id }], duration: 300, maxZoom: 1.1 }); } }
  }
</script>

<div class="pane">
  {#if !dg.name}
    <p class="nk-empty">Open a diagram.</p>
  {:else if !errors.length && !warnings.length}
    <div class="nk-note" data-tone="ok">No problems — the plan holds together.</div>
  {/if}

  {#each groups as g (g.id)}
    <div class="nk-section" data-tone={g.tone === 'idle' ? undefined : g.tone}><span class="nk-section-title">{g.title}</span><span class="nk-section-meta">{g.items.length}</span></div>
    {#each g.items as d}
      <button class="nk-alert row" data-tone={g.tone} onclick={() => go(d)}>
        <i class="nk-led" data-tone={g.tone}></i>
        <span class="nk-alert-line">
          <span class="nk-alert-title code">{#if d.code.startsWith('flag/')}<Icon name="flag" size={12} /> {/if}{d.code}</span>
          {#if (d as any).ack}<span class="nk-alert-meta ack">acknowledged</span>{/if}
        </span>
        <span class="nk-alert-body msg">{d.message}</span>
        {#if d.fixes?.length}<span class="nk-alert-body fix">→ {d.fixes[0]}</span>{/if}
      </button>
    {/each}
  {/each}

  {#if notes.length}
    <button class="more" onclick={() => (showInfo = !showInfo)}>{showInfo ? 'Hide' : 'Show'} {notes.length} {notes.length === 1 ? 'note' : 'notes'}</button>
  {/if}
</div>

<style>
  .pane { padding: 4px var(--body-inset) 24px; }
  .nk-section:first-child { margin-top: 0; }
  .row { width: calc(100% + 16px); border: 0; text-align: left; cursor: pointer; color: inherit; font: inherit; --tone: var(--faint); }
  .row[data-tone="crit"] { --tone: var(--err); }
  .row[data-tone="warn"] { --tone: var(--warn); }
  .row:hover { background: color-mix(in srgb, var(--tone) 11%, var(--s1)); }
  .row .nk-led { align-self: start; margin-top: 9px; }
  .code { font: 500 var(--fs-small)/24px var(--font-mono); letter-spacing: 0; color: var(--text); }
  .ack { color: var(--ok); }
  .msg { -webkit-line-clamp: 4; line-clamp: 4; color: var(--text-soft); }
  .fix { margin-top: 2px; color: var(--dim); }
  .more { margin: 10px 0 0; padding: 0; border: 0; background: none; color: var(--dim); font: 500 var(--fs-small)/1 var(--font-sans); cursor: pointer; }
  .more:hover { color: var(--text); }
</style>
