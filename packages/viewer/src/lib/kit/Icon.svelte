<script lang="ts">
  // The kit's icons come from its sprite. The handful DGV needs that the kit
  // does not have — undo, frame, fold, snapshot, the C4 boxes — are drawn here
  // on the same grid: 24 units, 1.7 strokes, round caps and joins.
  import sprite from '../../../vendor/neuronkit/icons/icons.svg?url';
  let { name, size, rotate = 0 }: { name: string; size?: number; rotate?: 0 | 90 } = $props();

  const LOCAL: Record<string, string> = {
    undo: 'M9 14 4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3',
    redo: 'M15 14l5-5-5-5 M20 9H10a6 6 0 0 0 0 12h3',
    // a frame is a container with its label cut into the top edge; a node is a single card
    frame: 'M9 5H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-4 M10.5 4h3 M12 10.5v5M9.5 13h5',
    node: 'M5 6h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z M12 9.5v5M9.5 12h5',
    'layout-v': 'M9 3h6v4H9zM9 10h6v4H9zM9 17h6v4H9z M12 7v3M12 14v3',
    'layout-h': 'M3 9h4v6H3zM10 9h4v6h-4zM17 9h4v6h-4z M7 12h3M14 12h3',
    fit: 'M4 9V5a1 1 0 0 1 1-1h4 M20 9V5a1 1 0 0 0-1-1h-4 M4 15v4a1 1 0 0 0 1 1h4 M20 15v4a1 1 0 0 1-1 1h-4',
    // the folded group's own motif: a card with two plates behind it
    fold: 'M4 11h9a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Z M7 8h9a1 1 0 0 1 1 1v9 M10 5h8a1 1 0 0 1 1 1v8',
    unfold: 'M9 15 4 20 M4 16v4h4 M15 9l5-5 M16 4h4v4 M9 9H5a1 1 0 0 1-1-1V5 M15 15h4a1 1 0 0 1 1 1v3',
    route: 'M5 5v6a3 3 0 0 0 3 3h8 M13 11l3 3-3 3',
    snapshot: 'M3 8V5a1 1 0 0 1 1-1h3 M17 4h3a1 1 0 0 1 1 1v3 M21 16v3a1 1 0 0 1-1 1h-3 M7 20H4a1 1 0 0 1-1-1v-3 M8 9h8a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1Z',
    // a pennant on a pole: something pinned to an element for a person to read
    flag: 'M6 21V4 M6 4h12l-3 4.5 3 4.5H6',
    // a clock with its hand run back
    history: 'M3 12a9 9 0 1 0 2.6-6.4 M3 4v4.5h4.5 M12 7.5V12l3 2',
    // C4's zoom levels: a box inside a box inside a box
    c4: 'M3 4h18v16H3z M7 8h10v8H7z M10 11h4v2h-4z',
    sidebar: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z M9 5v14',
    dock: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z M15 5v14',
    json: 'M8 4H7a2 2 0 0 0-2 2v3a2 2 0 0 1-2 2 2 2 0 0 1 2 2v3a2 2 0 0 0 2 2h1 M16 4h1a2 2 0 0 1 2 2v3a2 2 0 0 0 2 2 2 2 0 0 0-2 2v3a2 2 0 0 1-2 2h-1',
    svg: 'M4 18l5-9 4 6 2-3 5 6z M16 7.5h.01',
  };
  const d = $derived(LOCAL[name]);
  const px = $derived(size ? `${size}px` : undefined);
</script>

{#if d}
  <svg class="nk-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
       style:width={px} style:height={px} style:transform={rotate ? `rotate(${rotate}deg)` : undefined}>
    {#each d.split(' M') as seg, i}<path d={(i ? 'M' : '') + seg} />{/each}
  </svg>
{:else}
  <svg class="nk-icon" aria-hidden="true" style:width={px} style:height={px} style:transform={rotate ? `rotate(${rotate}deg)` : undefined}><use href="{sprite}#{name}" /></svg>
{/if}
