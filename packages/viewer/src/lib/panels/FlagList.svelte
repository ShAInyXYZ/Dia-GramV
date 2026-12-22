<script lang="ts">
  // The inspector's view of an element's flags: read them, resolve them, and
  // raise one by hand — a person can see an incoherence the agent missed.
  import { Select } from 'neuronkit/svelte';
  import { dg } from '../stores/diagram.svelte';
  import { ago } from '../time';

  let { on }: { on: string } = $props();
  const items = $derived(dg.flagsFor(on).filter((i) => i.on === on));
  let adding = $state(false), title = $state(''), kind = $state<'issue' | 'idea' | 'question'>('issue'), fix = $state('');
  function add() {
    const t = title.trim(); if (!t) return;
    dg.addFlag(on, { title: t, kind, fix: fix.trim() || undefined });
    adding = false; title = ''; fix = ''; kind = 'issue';
  }
</script>

<div class="nk-section"><span class="nk-section-title">Flags</span>
  <button class="nk-button is-sm is-ghost" onclick={() => (adding = !adding)}>{adding ? 'Cancel' : 'Raise a flag'}</button>
</div>
{#if adding}
  <div class="form">
    <label class="nk-input is-small"><input placeholder="What is wrong — one line" aria-label="Flag" bind:value={title} onkeydown={(e) => e.key === 'Enter' && add()} /></label>
    <div class="two">
      <Select bind:value={kind} options={[{ value: 'issue', label: 'Issue', desc: 'something is wrong' }, { value: 'idea', label: 'Idea', desc: 'something could be better' }, { value: 'question', label: 'Question', desc: 'something to settle' }]} />
      <button class="nk-button is-sm is-primary" onclick={add} disabled={!title.trim()}>Raise</button>
    </div>
    <label class="nk-input is-small"><input placeholder="The fix, if you know it" aria-label="Fix" bind:value={fix} onkeydown={(e) => e.key === 'Enter' && add()} /></label>
  </div>
{/if}
{#each items as { flag } (flag.id)}
  <div class="flag" data-tone={(flag.kind ?? 'issue') === 'issue' ? 'warn' : 'idle'}>
    <div class="top"><span class="kind">{flag.kind ?? 'issue'}</span><span class="meta">{flag.by === 'viewer' ? 'you' : flag.by ?? 'agent'}{flag.at ? ` · ${ago(flag.at)}` : ''}</span></div>
    <div class="title">{flag.title}</div>
    {#if flag.note}<div class="note">{flag.note}</div>{/if}
    {#if flag.fix}<div class="fix">→ {flag.fix}</div>{/if}
    <button class="nk-button is-sm" onclick={() => dg.resolveFlag(on, flag.id)}>Resolve</button>
  </div>
{/each}
{#if !items.length && !adding}<p class="nk-note">None. A graph can lint clean and still be wrong — a flag pins that judgement here.</p>{/if}

<style>
  .form { display: grid; gap: 8px; margin-bottom: 8px; padding: 10px; border-radius: calc(8px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: var(--tint-dark); box-shadow: inset 0 0 0 1px var(--ring); }
  .two { display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: center; }
  .flag { position: relative; display: grid; gap: 5px; justify-items: start; margin: 4px 0 8px; padding: 10px 12px; border-radius: calc(8px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: var(--tint-dark); box-shadow: inset 0 0 0 1px var(--ring); }
  .top { display: flex; width: 100%; font: 400 var(--fs-micro)/1 var(--font-mono); }
  .kind { display: inline-flex; align-items: center; gap: 7px; letter-spacing: .18em; text-transform: uppercase; color: var(--tone); }
  .kind::before { content: ''; width: 6px; height: 6px; border-radius: var(--r-sm); background: var(--tone); }
  .flag[data-tone="idle"] .kind { color: var(--muted); }
  .meta { margin-left: auto; color: var(--muted); }
  .title { font: 600 var(--fs-body)/1.3 var(--font-sans); }
  .note { font: 400 var(--fs-small)/1.5 var(--font-sans); color: var(--muted); white-space: pre-wrap; }
  .fix { font: 400 var(--fs-small)/1.5 var(--font-sans); color: var(--text); }
</style>
