<script lang="ts">
  // The kit's header: the wordmark, which diagram this is and whether it is
  // saved, then — at the far end — what is wrong with it, what changed, and
  // the ways out. Problems come first: they are a word and a count here, not
  // a panel you have to open to learn about.
  import { dg } from '../stores/diagram.svelte';
  import { snapshot, exportJson, exportC4 } from '../exporters';
  import { ui, setRail, openTab } from '../stores/ui.svelte';
  import Mark from '../kit/Mark.svelte';
  import Icon from '../kit/Icon.svelte';
  import KitMenu from '../kit/KitMenu.svelte';
  import { IconButton } from 'neuronkit/svelte';

  const errs = $derived(dg.diagnostics.filter((d) => d.severity === 'error').length);
  const warns = $derived(dg.diagnostics.filter((d) => d.severity === 'warning').length);
  const saveTone = $derived(dg.saveState === 'error' ? 'crit' : dg.saveState === 'saving' ? 'busy' : dg.dirty ? 'warn' : 'ok');
  const saveWord = $derived(dg.saveState === 'error' ? 'Save failed' : dg.saveState === 'saving' ? 'Saving…' : dg.dirty ? 'Unsaved' : 'Saved');

  const diagrams = $derived([
    ...dg.list.map((d) => ({ label: d.title ?? d.name, desc: `${d.nodes} nodes · ${d.edges} edges · ${d.name}`, action: `open:${d.name}`, checked: d.name === dg.name })),
    { separator: true },
    { label: 'New diagram…', icon: 'plus', action: 'new' },
  ]);
  const exports = $derived([
    { heading: 'Download' },
    { label: 'Picture of this view', desc: 'SVG — for a README, docs or a PR', icon: 'svg', action: 'svg', kbd: '⇧S', disabled: !dg.name },
    { label: 'The file', desc: 'the .dgv.json, as it stands', icon: 'json', action: 'json', disabled: !dg.name },
    { label: 'The C4 model', desc: 'Structurizr DSL', icon: 'c4', action: 'c4', disabled: !dg.name },
  ]);

  function pick(a: string) {
    if (a.startsWith('open:')) dg.open(a.slice(5));
    else if (a === 'new') ui.creating = true;
    else if (a === 'svg') snapshot();
    else if (a === 'json') exportJson();
    else if (a === 'c4') exportC4();
  }
</script>

<header class="nk-appbar">
  <a class="nk-wordmark" href="#/" aria-label="Dia-GramV"><Mark size={22} />DIA-GRAMV</a>
  <i class="nk-rule is-vertical"></i>
  <IconButton label={ui.railOpen ? 'Hide the key' : 'Show the key'} data-tooltip={ui.railOpen ? 'Hide the key' : 'Show the key'} data-tooltip-key="Ctrl B" class="nk-icon-button is-ghost railtoggle" pressed={ui.railOpen} onclick={() => setRail(!ui.railOpen)}><Icon name="sidebar" /></IconButton>

  <button class="title" data-menu="dgv-diagrams" aria-label="Choose a diagram">
    <span class="name">{dg.meta?.title ?? 'Choose a diagram'}</span><Icon name="chevron-down" size={14} />
  </button>
  <KitMenu id="dgv-diagrams" items={diagrams} onselect={pick} />

  {#if dg.name}
    <button class="save" data-tone={saveTone} onclick={() => dg.dirty && dg.save()} disabled={!dg.dirty} data-tooltip={dg.dirty ? 'Write it to the file' : undefined} data-tooltip-key={dg.dirty ? 'Ctrl S' : undefined}>
      <i class="nk-led" data-tone={saveTone}></i><span>{saveWord}</span>
    </button>
  {/if}
  {#if dg.meta?.description}<span class="desc">{dg.meta.description}</span>{/if}

  <div class="nk-appbar-end">
    {#if dg.name}
      {#if errs}<button class="chip nk-tag" data-tone="crit" onclick={() => openTab('problems')} data-tooltip="Open the problems"><i class="nk-led" data-tone="crit"></i>{errs} {errs === 1 ? 'error' : 'errors'}</button>{/if}
      {#if warns}<button class="chip nk-tag" data-tone="warn" onclick={() => openTab('problems')} data-tooltip="Open the problems"><i class="nk-led" data-tone="warn"></i>{warns} {warns === 1 ? 'warning' : 'warnings'}</button>{/if}
      {#if !errs && !warns}<span class="chip nk-tag" data-tone="ok"><i class="nk-led" data-tone="ok"></i>No problems</span>{/if}
    {/if}
    <i class="nk-rule is-vertical"></i>
    <button class="nk-input is-small cmd" onclick={() => (ui.palette = true)} aria-label="Search or run a command">
      <Icon name="search" /><span>Search or run…</span><kbd class="nk-kbd">Ctrl K</kbd>
    </button>
    <IconButton label="Change history" data-tooltip="Change history — who changed what" data-tooltip-key="H" class="nk-icon-button is-ghost" pressed={ui.sideOpen && ui.tab === 'history'} onclick={() => openTab('history')}>
      <Icon name="history" />{#if dg.newCount}<i class="pip"></i>{/if}
    </IconButton>
    <button class="nk-button is-sm is-ghost" data-menu="dgv-export" disabled={!dg.name}><Icon name="download" size={14} /><span class="lbl">Export</span></button>
    <KitMenu id="dgv-export" items={exports} onselect={pick} />
    <IconButton label={ui.sideOpen ? 'Hide the panel' : 'Show the panel'} data-tooltip={ui.sideOpen ? 'Hide the panel' : 'Show the panel'} data-tooltip-key="I" class="nk-icon-button is-ghost" pressed={ui.sideOpen} onclick={() => (ui.sideOpen = !ui.sideOpen)}><Icon name="dock" /></IconButton>
  </div>
</header>

<style>
  .nk-appbar { gap: 12px; min-width: 0; }
  .nk-wordmark { flex: none; align-items: center; }
  .nk-rule { align-self: center; height: 20px; flex: none; }
  /* The title is the diagram's name and the way to another one. */
  .title { display: inline-flex; align-items: center; gap: 6px; flex: 0 1 auto; min-width: 7ch; max-width: 30ch; height: 32px; padding: 0 8px 0 10px; border: 1px solid transparent; border-radius: var(--r); corner-shape: var(--corner, round); background: transparent; color: var(--text); font: 600 var(--fs-title)/1.4 var(--font-sans); letter-spacing: -.005em; cursor: pointer; }
  .title:hover { background: var(--s2); }
  .title .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .title :global(.nk-icon) { color: var(--dim); }
  /* Saved is a lamp and a word; unsaved is the same, and a button. */
  .save { display: inline-flex; align-items: center; gap: 7px; flex: none; height: 24px; padding: 0 9px; border: 1px solid transparent; border-radius: var(--r-control); background: transparent; color: var(--muted); font: 600 var(--fs-small)/1 var(--font-mono); }
  .save:not(:disabled) { background: var(--shell); color: var(--muted); cursor: pointer; }
  .save:not(:disabled):hover { background: var(--shell-hover); color: var(--text); }
  .save:disabled { cursor: default; opacity: 1; }
  .desc { flex: 1 1 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font: 400 var(--fs-small)/1.4 var(--font-sans); }
  .nk-appbar-end { flex: none; gap: 6px; }
  .chip { height: 22px; padding: 0 8px 0 7px; border: 0; background: transparent; cursor: default; }
  button.chip { cursor: pointer; }
  button.chip:hover { background: color-mix(in srgb, var(--tone) 10%, transparent); }
  .chip :global(.nk-led) { --led: 6px; }
  .cmd { width: 232px; height: 32px; gap: 8px; color: var(--muted); font: 400 var(--fs-small)/1.4 var(--font-sans); text-align: left; cursor: pointer; }
  .cmd span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cmd .nk-kbd { height: 18px; min-width: 0; padding: 0 5px; }
  .pip { position: absolute; top: 5px; right: 5px; width: 6px; height: 6px; border-radius: 50%; background: var(--accent); }
  :global(.nk-appbar-end .nk-icon-button) { position: relative; }
  @media (max-width: 1280px) { .desc { display: none; } .cmd { width: 168px; } }
  /* The bar gives up words before it gives up anything else: the mark stays, the lamp stays, the counts stay. */
  @media (max-width: 1040px) {
    .nk-wordmark { font-size: 0; gap: 0; }
    .cmd { width: 32px; padding: 0; justify-content: center; } .cmd span, .cmd .nk-kbd { display: none; }
    .save span { display: none; } .save { padding: 0 7px; }
    .lbl { display: none; } .nk-appbar-end > .nk-button { padding: 0 8px; }
  }
  /* Where the kit puts the rail away for good, its toggle goes too. */
  @media (max-width: 900px) { .nk-appbar :global(.railtoggle) { display: none; } .nk-appbar { padding-inline: 12px; gap: 8px; } }
</style>
