<script lang="ts">
  // The bubble on an element that carries flags. It says how many and whether
  // any is unread; the note itself opens in FlagPop, in screen space, so it
  // reads the same at every zoom and is never buried under a neighbouring card.
  import Icon from '../kit/Icon.svelte';
  import { hl } from '../stores/hl.svelte';
  import { dg } from '../stores/diagram.svelte';
  import type { Flag } from '../model/flow';

  // items: the flags this badge answers for. A master answers for its members,
  // so each item carries the id of the element it is actually on.
  let { on, items, small = false }: { on: string; items: { on: string; flag: Flag }[]; small?: boolean } = $props();
  const issues = $derived(items.filter((i) => (i.flag.kind ?? 'issue') === 'issue').length);
  const unread = $derived(items.some((i) => dg.flagUnread(i.on, i.flag.id)));
  const open = $derived(hl.flagOpen?.on === on);
  const tip = $derived(items.length === 1 ? items[0].flag.title : `${items.length} flags — ${issues} issue${issues === 1 ? '' : 's'}`);

  function toggle(e: MouseEvent) {
    e.stopPropagation();
    if (open) { hl.flagOpen = null; return; }
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    hl.flagOpen = { on, x: r.left + r.width / 2, y: r.bottom };
  }
</script>

<button class="badge nodrag nopan" class:issue={issues > 0} class:unread class:open class:small onclick={toggle} data-tooltip={tip} aria-label="flags on {on}: {tip}">
  <Icon name="flag" size={small ? 10 : 11} />{#if items.length > 1}<b>{items.length}</b>{/if}
</button>

<style>
  /* A pennant in the warning tone: it is a problem someone wrote down. Unread,
     it is filled and keeps ringing until it is opened; read, it is a quiet
     face and holds still. Only problems move. */
  .badge { position: relative; display: inline-flex; align-items: center; gap: 4px; height: 20px; padding: 0 6px; border: 1px solid transparent; border-radius: 999px; background: var(--shell); color: var(--muted); font: 500 var(--fs-micro)/1 var(--font-mono); cursor: pointer; transition: color var(--t-fast), background var(--t-fast); }
  .badge.small { height: 18px; padding: 0 5px; }
  .badge.issue { color: var(--warn); }
  .badge.unread { background: var(--warn); color: var(--on-accent); }
  .badge.unread:not(.issue) { background: var(--muted); }
  .badge:hover, .badge.open { color: var(--text); background: var(--shell-hover); }
  .badge.unread:hover, .badge.unread.open { color: var(--on-accent); background: var(--warn); }
  .badge b { font-weight: 600; }
  .badge.unread::before { content: ''; position: absolute; inset: -1px; border-radius: inherit; border: 1.5px solid var(--warn); animation: ring 1.8s ease-out infinite; pointer-events: none; }
  .badge.unread:not(.issue)::before { border-color: var(--muted); }
  @keyframes ring { 0% { transform: scale(1); opacity: .9; } 70%, 100% { transform: scale(2.2); opacity: 0; } }
</style>
