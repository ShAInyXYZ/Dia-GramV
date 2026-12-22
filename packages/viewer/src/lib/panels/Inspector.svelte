<script lang="ts">
  import { NODE_KINDS, STATUSES, PROTOCOLS, FRAME_TONES } from '@dgv/core';
  import { Select, nk } from 'neuronkit/svelte';
  import { dg } from '../stores/diagram.svelte';
  import type { NodeData, FrameData, EdgeData, Port } from '../model/flow';
  import EdgeKindPicker from '../canvas/EdgeKindPicker.svelte';
  import FlagList from './FlagList.svelte';
  import Icon from '../kit/Icon.svelte';
  import { frameInk } from '../look';

  const sel = $derived(dg.selected);
  const node = $derived(sel && sel.type !== 'edge' ? dg.node(sel.id) : undefined);
  const edge = $derived(sel?.type === 'edge' ? dg.edge(sel.id) : undefined);
  const nd = $derived(node?.type === 'dgv' ? (node.data as NodeData) : null);
  const fd = $derived(node?.type === 'frame' ? (node.data as FrameData) : null);
  const master = $derived(node?.type === 'master' ? node : null);
  const ed = $derived(edge?.data ?? ({} as EdgeData));
  const frames = $derived(dg.frames().filter((f) => f.id !== node?.id));
  const portsOf = (id?: string) => ((dg.node(id ?? '')?.data as NodeData | undefined)?.ports ?? []);
  const hasWarn = (id?: string) => dg.diagnostics.some((d) => d.subject?.id === id && (d.severity === 'warning' || (d as any).ack));

  let idDraft = $state('');
  $effect(() => { idDraft = node?.id ?? ''; });
  const up = (patch: Record<string, any>) => node && dg.updateData(node.id, patch);
  const upE = (patch: Record<string, any>) => edge && dg.updateEdge(edge.id, patch);
  const setPort = (i: number, patch: Partial<Port>) => nd && up({ ports: nd.ports!.map((p, j) => j === i ? { ...p, ...patch } : p) });
  const addPort = () => nd && up({ ports: [...(nd.ports ?? []), { id: `port${(nd.ports?.length ?? 0) + 1}`, dir: 'in' }] });
  const rmPort = (i: number) => nd && up({ ports: nd.ports!.filter((_, j) => j !== i) });
  const val = (e: Event) => (e.target as HTMLInputElement).value;

  const kindOptions = Object.entries(NODE_KINDS).map(([k, v]) => ({ value: k, label: v.label, desc: v.hint }));
  const statusOptions = [{ value: '', label: 'None' }, ...Object.entries(STATUSES).map(([k, v]) => ({ value: k, label: v.label }))];
  const toneOptions = FRAME_TONES.map((t) => ({ value: t, label: t[0].toUpperCase() + t.slice(1) }));
  const dirOptions = [{ value: 'in', label: 'In' }, { value: 'out', label: 'Out' }, { value: 'both', label: 'Both' }];
  const frameOptions = (none: string) => [{ value: '', label: none }, ...frames.map((f) => ({ value: f.id, label: (f.data as FrameData).label }))];
</script>

{#snippet head(kind: string, ink: string | undefined, id: string)}
  <div class="head">
    <span class="kind" style:color={ink}>{kind}</span>
    <span class="id">{id}</span>
    <button class="nk-pill-button del" data-danger data-confirm="Sure?" use:nk={{ onconfirm: () => dg.remove([id]) }}>Delete</button>
  </div>
{/snippet}

<div class="pane">
  {#if nd && node}
    {@render head(NODE_KINDS[nd.kind]?.label ?? nd.kind, 'var(--muted)', node.id)}

    <div class="nk-section"><span class="nk-section-title">Identity</span></div>
    <div class="grid">
      <div class="nk-field"><label class="nk-field-label" for="i-id">Id</label><label class="nk-input is-small"><input id="i-id" class="nk-mono" bind:value={idDraft} onchange={() => { if (!dg.renameId(node.id, idDraft)) idDraft = node.id; }} /></label></div>
      <Select label="Kind" value={nd.kind} options={kindOptions} onchange={(v: string) => up({ kind: v })} />
    </div>
    <div class="nk-field"><label class="nk-field-label" for="i-label">Label</label><label class="nk-input is-small"><input id="i-label" value={nd.label} oninput={(e) => up({ label: val(e) })} /></label></div>
    <div class="nk-field"><label class="nk-field-label" for="i-sub">Sublabel</label><label class="nk-input is-small"><input id="i-sub" value={nd.sublabel ?? ''} oninput={(e) => up({ sublabel: val(e) })} /></label></div>

    <div class="nk-section"><span class="nk-section-title">Build</span></div>
    <div class="grid">
      <div class="nk-field"><label class="nk-field-label" for="i-tech">Tech</label><label class="nk-input is-small"><input id="i-tech" value={nd.tech ?? ''} placeholder="Go, Svelte 5…" oninput={(e) => up({ tech: val(e) })} /></label></div>
      <Select label="Status" value={nd.status ?? ''} options={statusOptions} onchange={(v: string) => up({ status: v || undefined })} />
    </div>
    <div class="nk-field"><label class="nk-field-label" for="i-path">Path<span class="nk-field-hint">the code this is</span></label><label class="nk-input is-small"><input id="i-path" class="nk-mono" value={Array.isArray(nd.path) ? nd.path.join(', ') : nd.path ?? ''} placeholder="internal/api — or a glob, or a comma list" onchange={(e) => { const v = val(e).split(',').map((s) => s.trim()).filter(Boolean); up({ path: v.length > 1 ? v : v[0] }); }} /></label></div>
    <Select label="Frame" value={node.parentId ?? ''} options={frameOptions('No frame')} onchange={(v: string) => dg.setParent(node.id, v || null)} />

    <div class="nk-section"><span class="nk-section-title">Ports</span><button class="nk-button is-sm is-ghost" onclick={addPort}><Icon name="plus" size={13} />Port</button></div>
    {#each nd.ports ?? [] as p, i (i)}
      <div class="port">
        <label class="nk-input is-small"><input class="nk-mono" value={p.id} placeholder="id" aria-label="Port id" oninput={(e) => setPort(i, { id: val(e) })} /></label>
        <label class="nk-input is-small"><input class="nk-mono" list="protocols" value={p.protocol ?? ''} placeholder="protocol" aria-label="Protocol" oninput={(e) => setPort(i, { protocol: val(e) || undefined })} /></label>
        <Select value={p.dir ?? 'in'} options={dirOptions} onchange={(v: string) => setPort(i, { dir: v as any })} />
        <button class="nk-icon-button is-ghost" onclick={() => rmPort(i)} aria-label="Remove port" data-tooltip="Remove this port"><Icon name="x" size={14} /></button>
        <label class="nk-input is-small wide"><input value={p.shape ?? ''} placeholder="What crosses it — shape / contract" aria-label="What crosses it" oninput={(e) => setPort(i, { shape: val(e) || undefined })} /></label>
      </div>
    {:else}
      <p class="nk-note">None declared. A port names where a wire lands and what crosses it.</p>
    {/each}

    <div class="nk-section"><span class="nk-section-title">Notes</span></div>
    <div class="nk-field"><label class="nk-field-label" for="i-note">Note</label><textarea id="i-note" value={nd.note ?? ''} oninput={(e) => up({ note: val(e) })}></textarea></div>
    <div class="nk-field"><label class="nk-field-label" for="i-tags">Tags</label><label class="nk-input is-small"><input id="i-tags" class="nk-mono" value={(nd.tags ?? []).join(', ')} onchange={(e) => up({ tags: val(e).split(',').map((s) => s.trim()).filter(Boolean) })} /></label></div>
    {#if hasWarn(node.id) || nd.ack}
      <div class="nk-field"><label class="nk-field-label" for="i-ack">Accepted warning<span class="nk-field-hint">why</span></label><label class="nk-input is-small"><input id="i-ack" value={nd.ack ?? ''} placeholder="Leave empty to keep the warning" onchange={(e) => up({ ack: val(e) || undefined })} /></label></div>
    {/if}
    <FlagList on={node.id} />

  {:else if fd && node}
    {@render head('Frame', frameInk(fd.tone), node.id)}
    <div class="nk-section"><span class="nk-section-title">Identity</span></div>
    <div class="nk-field"><label class="nk-field-label" for="f-id">Id</label><label class="nk-input is-small"><input id="f-id" class="nk-mono" bind:value={idDraft} onchange={() => { if (!dg.renameId(node.id, idDraft)) idDraft = node.id; }} /></label></div>
    <div class="nk-field"><label class="nk-field-label" for="f-label">Label</label><label class="nk-input is-small"><input id="f-label" value={fd.label} oninput={(e) => up({ label: val(e) })} /></label></div>
    <div class="grid">
      <Select label="Tone" value={fd.tone ?? 'neutral'} options={toneOptions} onchange={(v: string) => up({ tone: v })} />
      <Select label="Inside" value={node.parentId ?? ''} options={frameOptions('Top level')} onchange={(v: string) => dg.setParent(node.id, v || null)} />
    </div>
    <div class="nk-field"><label class="nk-field-label" for="f-note">Note</label><textarea id="f-note" value={fd.note ?? ''} oninput={(e) => up({ note: val(e) })}></textarea></div>
    {#if hasWarn(node.id) || fd.ack}
      <div class="nk-field"><label class="nk-field-label" for="f-ack">Accepted warning<span class="nk-field-hint">why</span></label><label class="nk-input is-small"><input id="f-ack" value={fd.ack ?? ''} placeholder="Leave empty to keep the warning" onchange={(e) => up({ ack: val(e) || undefined })} /></label></div>
    {/if}
    <FlagList on={node.id} />
    <p class="nk-note">Drag nodes into a frame to adopt them; frames grow to fit. Drag a corner to resize.</p>

  {:else if master}
    <div class="head"><span class="kind">Folded frame</span><span class="id">{master.id}</span></div>
    <p class="nk-note">A folded frame stands in for its members. Their flags are on the card; unfold to edit the members.</p>
    {#if dg.flagsFor(master.id).length}
      <div class="nk-section"><span class="nk-section-title">Flags inside</span></div>
      {#each dg.flagsFor(master.id) as { on, flag } (on + flag.id)}
        <div class="mflag" data-tone={(flag.kind ?? 'issue') === 'issue' ? 'warn' : 'idle'}><span class="mid">{on}</span><span class="mt">{flag.title}</span><button class="nk-button is-sm" onclick={() => dg.resolveFlag(on, flag.id)}>Resolve</button></div>
      {/each}
    {/if}

  {:else if edge}
    {@render head('Edge', undefined, edge.id)}
    <div class="ends"><span>{edge.source}</span><i>→</i><span>{edge.target}</span></div>
    <div class="nk-section"><span class="nk-section-title">Contract</span></div>
    <EdgeKindPicker value={ed.kind ?? 'sync'} onchange={(k) => upE({ kind: k })} />
    <div class="nk-field"><label class="nk-field-label" for="e-proto">Protocol</label><label class="nk-input is-small"><input id="e-proto" class="nk-mono" list="protocols" value={ed.protocol ?? ''} oninput={(e) => upE({ protocol: val(e) || undefined })} /></label></div>
    <div class="nk-field"><label class="nk-field-label" for="e-label">Label</label><label class="nk-input is-small"><input id="e-label" value={ed.label ?? ''} placeholder="What happens: send turn, stream tokens…" oninput={(e) => upE({ label: val(e) || undefined })} /></label></div>
    <div class="grid">
      <Select label="From port" value={ed.sourcePort ?? ''} options={[{ value: '', label: 'None' }, ...portsOf(edge.source).map((p) => ({ value: p.id, label: p.id, desc: p.protocol }))]} onchange={(v: string) => upE({ sourcePort: v || undefined })} />
      <Select label="To port" value={ed.targetPort ?? ''} options={[{ value: '', label: 'None' }, ...portsOf(edge.target).map((p) => ({ value: p.id, label: p.id, desc: p.protocol }))]} onchange={(v: string) => upE({ targetPort: v || undefined })} />
    </div>
    <div class="nk-field"><label class="nk-field-label" for="e-payload">Payload</label><label class="nk-input is-small"><input id="e-payload" value={ed.payload ?? ''} placeholder="messages[], tools[], grammar" oninput={(e) => upE({ payload: val(e) || undefined })} /></label></div>
    <div class="nk-field"><label class="nk-field-label" for="e-note">Note</label><textarea id="e-note" value={ed.note ?? ''} oninput={(e) => upE({ note: val(e) || undefined })}></textarea></div>
    {#if hasWarn(edge.id) || ed.ack}
      <div class="nk-field"><label class="nk-field-label" for="e-ack">Accepted warning<span class="nk-field-hint">why</span></label><label class="nk-input is-small"><input id="e-ack" value={ed.ack ?? ''} placeholder="Leave empty to keep the warning" onchange={(e) => upE({ ack: val(e) || undefined })} /></label></div>
    {/if}
    <FlagList on={edge.id} />

  {:else}
    <div class="blank">
      <p class="nk-empty">Select a node, frame or wire to edit it.</p>
      <ul class="tips">
        <li><kbd class="nk-kbd">Click</kbd><span>a card to light up its neighbourhood</span></li>
        <li><kbd class="nk-kbd">Drag</kbd><span>from a card’s edge socket to another card to wire them</span></li>
        <li><kbd class="nk-kbd">A</kbd><span>add a node at the pointer</span></li>
        <li><kbd class="nk-kbd">Ctrl K</kbd><span>find anything, run anything</span></li>
      </ul>
    </div>
  {/if}
  <datalist id="protocols">{#each PROTOCOLS as p}<option value={p}></option>{/each}</datalist>
</div>

<style>
  .pane { display: grid; gap: 10px; align-content: start; padding: 4px var(--body-inset) 28px; }
  .pane > :global(.nk-section) { margin-top: 6px; }
  .pane > :global(.nk-section:first-child), .pane > .head + :global(.nk-section) { margin-top: 0; }
  .head { display: flex; align-items: center; gap: 10px; min-height: 40px; }
  .kind { font: 500 var(--fs-micro)/1 var(--font-mono); letter-spacing: .18em; text-transform: uppercase; }
  .id { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 400 var(--fs-small)/1 var(--font-mono); color: var(--dim); }
  .del { flex: none; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .ends { display: flex; align-items: center; gap: 8px; min-width: 0; font: 500 var(--fs-small)/1 var(--font-mono); color: var(--text); }
  .ends i { color: var(--dim); font-style: normal; }
  .ends span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .port { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 82px auto; gap: 6px; align-items: center; padding: 8px; border-radius: calc(8px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: var(--tint-dark); box-shadow: inset 0 0 0 1px var(--ring); }
  .port .wide { grid-column: 1 / -1; }
  .mflag { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: calc(6px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: var(--tint-dark); box-shadow: inset 0 0 0 1px var(--ring); }
  .mid { font: 400 var(--fs-micro)/1 var(--font-mono); color: var(--dim); }
  .mt { flex: 1; min-width: 0; font: 500 var(--fs-small)/1.3 var(--font-sans); }
  .blank { padding-top: 6px; }
  .tips { display: grid; gap: 12px; margin-top: 8px; }
  .tips li { display: grid; grid-template-columns: 56px minmax(0, 1fr); align-items: center; gap: 12px; color: var(--dim); font: 400 var(--fs-small)/1.4 var(--font-sans); }
  .tips .nk-kbd { justify-self: start; }

  /* denser than the kit's 38px: a form that is the whole panel */
  .pane :global(.nk-sel-trigger) { height: 32px; padding-left: 10px; font-size: var(--fs-small); }
  .pane :global(.nk-field textarea) { min-height: 64px; font-size: var(--fs-small); }
  .pane :global(.nk-field-label) { line-height: 14px; }
</style>
