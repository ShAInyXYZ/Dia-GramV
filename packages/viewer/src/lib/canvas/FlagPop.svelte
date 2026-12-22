<script lang="ts">
  // The note behind a flag badge, drawn over the canvas in screen space.
  // Opened from a badge (hl.flagOpen carries the anchor); closed by Escape,
  // a click elsewhere, or panning — it belongs to the place it was opened at.
  import { hl } from '../stores/hl.svelte';
  import { dg } from '../stores/diagram.svelte';
  import { ago } from '../time';
  import Icon from '../kit/Icon.svelte';
  import type { Flag } from '../model/flow';

  let { host }: { host: HTMLElement } = $props();
  const W = 284;
  const anchor = $derived(hl.flagOpen);
  const items = $derived<{ on: string; flag: Flag }[]>(anchor ? dg.flagsFor(anchor.on) : []);
  // Reading the note is what makes it read: the badge stops ringing.
  $effect(() => { for (const i of items) dg.markFlagSeen(i.on, i.flag.id); });
  $effect(() => { if (anchor && !items.length) hl.flagOpen = null; });
  // The note belongs to the place it was opened at: if the canvas is resized
  // under it (the panel opened, the rail was put away) it closes, as it does
  // when the canvas is panned.
  $effect(() => {
    let first = true;
    const ro = new ResizeObserver(() => { if (first) { first = false; return; } hl.flagOpen = null; });
    ro.observe(host);
    return () => ro.disconnect();
  });

  const pos = $derived.by(() => {
    if (!anchor) return null;
    const r = host.getBoundingClientRect();
    const x = Math.min(Math.max(8, anchor.x - r.left - W / 2), r.width - W - 8);
    const y = anchor.y - r.top + 8;
    return { x, y, up: y > r.height * 0.62 };
  });
  const labelOf = (id: string) => { const n = dg.node(id); return n ? (n.data as any).label : (() => { const e = dg.edge(id); return e ? `${e.source} → ${e.target}` : id; })(); };
</script>

{#if anchor && pos && items.length}
  <!-- svelte-ignore a11y_no_static_element_interactions a11y_click_events_have_key_events -->
  <div class="pop" class:up={pos.up} style="left:{pos.x}px; top:{pos.y}px; width:{W}px" onclick={(e) => e.stopPropagation()} onmousedown={(e) => e.stopPropagation()} ondblclick={(e) => e.stopPropagation()}>
    <div class="head"><span class="on">{anchor.on}</span><span class="what">{labelOf(anchor.on)}</span><button class="nk-icon-button is-ghost x" onclick={() => (hl.flagOpen = null)} aria-label="Close"><Icon name="x" size={14} /></button></div>
    {#each items as { on, flag } (on + '/' + flag.id)}
      <div class="flag" data-tone={(flag.kind ?? 'issue') === 'issue' ? 'warn' : 'idle'}>
        <div class="top">
          <span class="kind">{flag.kind ?? 'issue'}</span>
          {#if on !== anchor.on}<span class="member">on {on}</span>{/if}
          <span class="meta">{flag.by === 'viewer' ? 'you' : flag.by ?? 'agent'}{flag.at ? ` · ${ago(flag.at)}` : ''}</span>
        </div>
        <div class="title">{flag.title}</div>
        {#if flag.note}<div class="note">{flag.note}</div>{/if}
        {#if flag.fix}<div class="fix"><span class="arrow">→</span>{flag.fix}</div>{/if}
        <button class="nk-button is-sm resolve" onclick={() => dg.resolveFlag(on, flag.id)} data-tooltip="Remove the flag — the history keeps it">Resolve</button>
      </div>
    {/each}
  </div>
{/if}

<style>
  .pop { position: absolute; z-index: var(--z-dropdown); padding-bottom: 6px; border: 1px solid transparent; border-radius: calc(10px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: var(--face); color: var(--text); box-shadow: var(--float); }
  .pop.up { transform: translateY(calc(-100% - 34px)); }
  .head { display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 6px 0 12px; border-bottom: 1px solid var(--line); }
  .on { font: 500 var(--fs-small)/1 var(--font-mono); color: var(--text); }
  .what { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 400 var(--fs-small)/1 var(--font-sans); color: var(--muted); }
  .x { width: 26px; height: 26px; }
  .flag { position: relative; margin: 8px 8px 0; padding: 9px 12px 10px; border-radius: calc(6px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: var(--tint-dark); box-shadow: inset 0 0 0 1px var(--ring); }
  .top { display: flex; align-items: baseline; gap: 8px; margin-bottom: 5px; font: 400 var(--fs-micro)/1 var(--font-mono); }
  .kind { display: inline-flex; align-items: center; gap: 7px; letter-spacing: .18em; text-transform: uppercase; color: var(--tone); }
  .kind::before { content: ''; width: 6px; height: 6px; border-radius: var(--r-sm); background: var(--tone); }
  .flag[data-tone="idle"] .kind { color: var(--muted); }
  .member { color: var(--muted); }
  .meta { margin-left: auto; color: var(--muted); }
  .title { font: 600 var(--fs-body)/1.3 var(--font-sans); }
  .note { margin-top: 5px; font: 400 var(--fs-small)/1.5 var(--font-sans); color: var(--muted); white-space: pre-wrap; }
  .fix { display: flex; gap: 6px; margin-top: 8px; padding-top: 7px; border-top: 1px solid var(--line); font: 400 var(--fs-small)/1.5 var(--font-sans); color: var(--text); }
  .arrow { color: var(--dim); flex: none; }
  .resolve { margin-top: 9px; }
</style>
