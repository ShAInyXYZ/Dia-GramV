<script lang="ts">
  // A node card — and a folded frame, which is a card standing in for the ones
  // inside it.
  //
  // What goes where is worked out in core (card.js), line breaks and port
  // heights included, because the wires have to land on the ports and the SVG
  // export has to be the same picture. This only draws it.
  import { tick } from 'svelte';
  import { Handle, Position, useUpdateNodeInternals, type NodeProps } from '@xyflow/svelte';
  import { CARD, cardFromAfar, edgeInset, portEnds } from '@dgv/core';
  import Shape from './Shape.svelte';
  import FlagBadge from './FlagBadge.svelte';
  import Glyph from '../kit/Glyph.svelte';
  import Icon from '../kit/Icon.svelte';
  import { hl } from '../stores/hl.svelte';
  import { dg } from '../stores/diagram.svelte';
  import { openTab, ui } from '../stores/ui.svelte';
  import { wires } from '../stores/wires.svelte';
  import { frameInk, kindInk, statusTone, TONE_INK } from '../look';
  import { cardOf, type NodeData } from '../model/flow';

  let { id, data, selected }: NodeProps & { data: NodeData } = $props();

  const m = $derived(data.master);
  const L = $derived(cardOf(data));
  const afar = $derived(cardFromAfar(data));
  const tone = $derived(data.status ? statusTone(data.status) : undefined);
  const trouble = $derived(dg.trouble(id, m?.members));
  // flags inside a folded frame are still flags: the card carries them all
  const flags = $derived(dg.flagsFor(id));
  const recent = $derived(dg.recentIds.has(id) || !!m?.members.some((k) => dg.recentIds.has(k)));
  const dim = $derived((!!hl.neighbors && !hl.neighbors.has(id)) || (!!hl.kindFilter && data.kind !== hl.kindFilter));
  const target = $derived(hl.pull?.to === id && hl.pull.from !== id);

  // The kit says a state is the worst of its signals, and says it as a ring on
  // the face: open → accent, a problem → its tone, "colour by status" → the
  // build tone. Otherwise the edge stays the kit's lit metal.
  const tint = (c: string) => `color-mix(in srgb, ${c} 70%, var(--card-edge-b))`;
  const ring = $derived(
    selected || target || hl.activeId === id ? 'var(--accent)'
    : trouble ? tint(TONE_INK[trouble.severity === 'error' ? 'crit' : 'warn'])
    : hl.colorBy === 'status' && L.meta.word ? tint(TONE_INK[tone!])
    : undefined);
  // the kind is a type, told by its ink — which steps back when it is the status that is being read
  const ink = $derived(m ? frameInk(m.tone) : hl.colorBy === 'status' ? 'var(--muted)' : kindInk(data.kind));

  const wired = $derived(wires.on(id));
  const ends = $derived(L.ports.map((row) => ({ row, ports: portEnds(row, wired) })));
  // the plain sockets, for a wire that goes to the card and to no port of it, stand level with the tile
  const headY = $derived(L.tile.y + L.tile.s / 2);
  const headIn = $derived(edgeInset(L.shape, 'left', L.w, L.h, headY)), headOut = $derived(edgeInset(L.shape, 'right', L.w, L.h, headY));
  const at = (x: number, y: number) => `left:${x - 6}px;top:${y - 6}px;right:auto;bottom:auto;transform:none`;

  // Svelte Flow remembers where a card's sockets are; tell it when they move.
  const update = useUpdateNodeInternals();
  const places = $derived(`${L.h} ${ends.map((e) => e.ports.map((p) => p.port.id + p.sockets.map((x) => x[0]))).join()}`);
  let known = '';
  $effect(() => { if (known && places !== known) tick().then(() => update(id)); known = places; });
</script>

{#snippet text(lines: string[])}{#each lines as line, i (i)}<span>{line || ' '}</span>{/each}{/snippet}

<div class="card" class:dim class:flash={hl.flash === id} class:pulled={hl.pull?.from === id} data-tone={tone}
  style="width:{L.w}px;height:{L.h}px" style:--card-ring={ring} style:--card-ring-w={ring ? 1.6 : undefined} style:--ink={ink}>
  <Shape shape={L.shape} w={L.w} h={L.h} />

  <div class="near">
    <span class="tile" style="left:{L.tile.x}px;top:{L.tile.y}px;width:{L.tile.s}px;height:{L.tile.s}px"><Glyph kind={m ? 'master' : data.kind} />
      {#if recent}<i class="recent" data-tooltip="Changed since you last opened the history"></i>{/if}</span>
    <div class="name" style="left:{L.name.x}px;top:{L.name.y}px">{@render text(L.name.lines)}</div>
    <div class="meta" style="left:{L.meta.x}px;top:{L.meta.y}px;right:{L.w - L.x1 + 2}px">
      <b>{L.meta.kind}</b>{#if L.meta.tech}<span class="tech">{L.meta.tech}</span>{/if}
      {#if tone}<span class="state"><i class="lamp"></i>{#if L.meta.word}{L.meta.word}{/if}</span>{/if}
    </div>
    {#if L.sub}<div class="body" style="left:{L.sub.x}px;top:{L.sub.y}px">{@render text(L.sub.lines)}</div>{/if}
    {#if L.note}<div class="body" style="left:{L.note.x}px;top:{L.note.y}px">{@render text(L.note.lines)}</div>{/if}
    {#each L.kinds?.items ?? [] as k (k.x)}
      <span class="held" style="left:{k.x}px;top:{L.kinds!.y}px" style:color={k.kind ? kindInk(k.kind) : undefined}>{#if k.kind}<Glyph kind={k.kind} size={16} />{:else}<em>+{k.more}</em>{/if}{#if k.n > 1}<em>{k.n}</em>{/if}</span>
    {/each}
    {#if L.rule !== null}<i class="rule" style="top:{L.rule}px;left:{L.ports[0].inset}px;right:{L.ports[0].inset}px"></i>{/if}
    {#each ends as { row, ports } (row.y)}
      {#each ports as p (p.port.id)}
        <div class="port" class:hot={target && hl.pull?.port === p.port.id} style="top:{row.y - CARD.port.row / 2}px;{p.side === 'left' ? `left:${row.text[0]}` : `right:${L.w - row.text[1]}`}px">
          {p.port.id}{#if p.port.protocol && p.port.protocol !== p.port.id}<em>{p.port.protocol}</em>{/if}
        </div>
      {/each}
    {/each}
  </div>

  <!-- far out the small print is noise: the glyph and the name are what is left to read -->
  <div class="far" aria-hidden="true">
    <span class="tile" style="left:{afar.tile.x}px;top:{afar.tile.y}px;width:{afar.tile.s}px;height:{afar.tile.s}px"><Glyph kind={m ? 'master' : data.kind} size={afar.tile.s * .64} /></span>
    <div class="name" style="left:{afar.name.x}px;top:{afar.name.y}px;font-size:{afar.name.size}px;line-height:{afar.name.line}px">{@render text(afar.name.lines)}</div>
    {#if tone}<i class="lamp"></i>{/if}
  </div>

  {#if trouble || flags.length}
    <div class="marks" style="top:{edgeInset(L.shape, 'top', L.w, L.h, L.w - 30) - 9}px">
      {#if trouble}<button class="trouble nodrag nopan" data-tone={trouble.severity === 'error' ? 'crit' : 'warn'} data-tooltip={trouble.said[0] + (trouble.said.length > 1 ? ` — and ${trouble.said.length - 1} more` : '')} aria-label="{trouble.said.length} {trouble.severity}: {trouble.said[0]}" onclick={(e) => { e.stopPropagation(); if (!ui.sideOpen || ui.tab !== 'problems') openTab('problems'); }}><Icon name="alert" size={12} /></button>{/if}
      {#if flags.length}<FlagBadge on={id} items={flags} />{/if}
    </div>
  {/if}
  {#if m}<button class="unfold nk-icon-button is-ghost nodrag nopan" onclick={(e) => { e.stopPropagation(); dg.setCollapsed(id, false); }} data-tooltip="Unfold this group" aria-label="unfold {data.label}"><Icon name="unfold" size={14} /></button>{/if}

  <!-- While a wire is being pulled the first of these is the whole card, and each port its whole row:
       let go anywhere on them (the ::after below). -->
  <Handle type="target" id="@in" position={Position.Left} class="nk-socket plain whole" style="{at(headIn, headY)};--x:{headIn - 6}px;--y:{headY - 6}px;--w:{L.w}px;--h:{L.h}px" />
  <Handle type="source" id="@out" position={Position.Right} class="nk-socket plain" style={at(L.w - headOut, headY)} />
  {#each ends as { row, ports } (row.y)}
    {#each ports as p (p.port.id)}
      {#each p.sockets as [side, lit] (side)}
        <Handle type={p.port.dir === 'out' ? 'source' : 'target'} id={side === p.side ? p.port.id : `${p.port.id} ${side}`} position={side === 'left' ? Position.Left : Position.Right}
          class="nk-socket pin {side} {lit ? 'is-connected' : ''}" style="{at(side === 'left' ? row.inset : L.w - row.inset, row.y)};--row:{ports.length > 1 ? L.w / 2 : L.w}px" data-tooltip={p.port.shape || undefined} />
      {/each}
    {/each}
  {/each}
</div>

<style>
  /* px on purpose: these are places in the document's own space, the same ones the wires and the export use */
  .card { position: relative; color: var(--text); cursor: grab; transition: opacity var(--t-med) var(--ease-mech); }
  .card.dim { opacity: .34; }
  .card.flash { animation: pulse .9s ease-out; }
  @keyframes pulse { 0% { filter: brightness(1.8); } 100% { filter: brightness(1); } }

  .near > *, .far > * { position: absolute; }
  .far { display: none; }
  :global([data-lod='far']) .near, :global([data-lod='tiny']) .near { display: none; }
  :global([data-lod='far']) .far, :global([data-lod='tiny']) .far { display: block; }
  :global([data-lod='far']) .card, :global([data-lod='tiny']) .card { --card-ring-w: 3; }
  :global([data-lod='far']) .card :global(.face), :global([data-lod='tiny']) .card :global(.face) { filter: none; }

  .tile { display: grid; place-items: center; border: 1px solid transparent; border-radius: 6px; border-radius: calc(5px * var(--corner-k, 1)); corner-shape: var(--corner, round); background: var(--tile); color: var(--ink); }
  .name { font: 600 14px/18px var(--font-sans); }
  .name span, .body span { display: block; white-space: pre; }
  .meta { display: flex; align-items: center; height: 14px; font: 400 10px/14px var(--font-mono); color: var(--muted); white-space: nowrap; }
  .meta b { margin-right: 6px; font-weight: 600; font-size: 9.5px; letter-spacing: .12em; color: var(--ink); }
  .state { display: inline-flex; align-items: center; gap: 5px; margin-left: auto; font-size: 9.5px; font-weight: 600; letter-spacing: .08em; }
  .body { font: 400 11.5px/16px var(--font-sans); color: var(--muted); }
  .held { display: inline-flex; align-items: center; gap: 4px; }
  .held em { font: 400 10px/16px var(--font-mono); color: var(--muted); }
  .rule { height: 1px; background: var(--line); }
  .port { height: 22px; font: 400 10.5px/22px var(--font-mono); color: var(--text-soft); white-space: nowrap; }
  .port em { margin-left: 5px; font-style: normal; color: var(--muted); }
  .port.hot, .port.hot em { color: var(--accent); }

  /* Status is a lamp: lit when done, unlit when there is nothing yet, and with a word beside it when there is more to say. */
  .lamp { display: block; flex: none; width: 6px; height: 6px; border-radius: 1.5px; background: var(--lamp); }
  .card[data-tone='ok'] { --lamp: var(--ok); }
  .card[data-tone='busy'], .card[data-tone='info'] { --lamp: var(--info); }
  .card[data-tone='warn'] { --lamp: var(--warn); }
  .card[data-tone='crit'] { --lamp: var(--err); }
  .card[data-tone='idle'] .lamp { background: none; box-shadow: inset 0 0 0 1.2px var(--port-any); }
  .far .lamp { top: 12px; right: 14px; width: 10px; height: 10px; border-radius: 2.5px; }
  .card[data-tone='idle'] .far .lamp { box-shadow: inset 0 0 0 2px var(--port-any); }

  /* Changed since the history was last opened: the kit's "new" mark, on the corner of the tile. */
  .recent { position: absolute; top: -3px; right: -3px; width: 8px; height: 8px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 2px var(--card-a); }

  /* On the outline, top right: the one place no shape puts a header or a port. */
  .marks { position: absolute; right: 16px; z-index: 3; display: flex; gap: 4px; }
  .trouble { display: grid; place-items: center; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 50%; background: color-mix(in srgb, var(--tone) 22%, var(--card-b)); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tone) 60%, transparent); color: var(--tone); cursor: pointer; }
  .trouble[data-tone='crit'] { --tone: var(--err); }
  .trouble[data-tone='warn'] { --tone: var(--warn); }
  .trouble:hover { background: color-mix(in srgb, var(--tone) 34%, var(--card-b)); }
  /* the way back out: there when wanted, quiet the rest of the time */
  .unfold { position: absolute; top: 9px; right: 9px; width: 24px; height: 24px; opacity: 0; transition: opacity var(--t-fast); }
  .card:hover .unfold, .unfold:focus-visible { opacity: 1; }

  /* ---- sockets: the kit's, on the card's own edge ---- */
  .card :global(.nk-socket) { width: 12px; height: 12px; z-index: 2; }
  .card :global(.nk-socket.plain) { z-index: 1; opacity: 0; }
  .card:hover :global(.nk-socket.plain) { opacity: 1; }
  /* from afar only the sockets with a wire in them are left */
  :global([data-lod='far']) .card :global(.nk-socket:not(.is-connected)), :global([data-lod='tiny']) .card :global(.nk-socket:not(.is-connected)) { opacity: 0; }
  :global(.pulling) .card:not(.pulled) :global(.nk-socket.whole)::after { inset: auto; left: calc(var(--x) * -1 - 1px); top: calc(var(--y) * -1 - 1px); width: var(--w); height: var(--h); border-radius: 12px; }
  :global(.pulling) .card:not(.pulled) :global(.nk-socket.whole) { scale: 1; }
  :global(.pulling) .card:not(.pulled) :global(.nk-socket.pin)::after { inset: -6px; width: var(--row); height: 22px; border-radius: 6px; }
  :global(.pulling) .card:not(.pulled) :global(.nk-socket.pin.right)::after { inset: -6px -6px auto auto; }
  :global(.pulling) .card:not(.pulled) :global(.nk-socket.pin) { scale: 1; box-shadow: 0 0 0 2px var(--accent-line), var(--drop); }
</style>
