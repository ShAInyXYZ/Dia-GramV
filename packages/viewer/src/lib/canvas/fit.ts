// Where the canvas looks. A card's size is known before it is drawn, so none of
// this waits for the browser to measure anything: switching diagrams or folding
// one lands on the right view at once.
import { tick } from 'svelte';
import { getViewportForBounds, type useSvelteFlow } from '@xyflow/svelte';
import { dg } from '../stores/diagram.svelte';
import { flash } from '../stores/hl.svelte';
import { wires } from '../stores/wires.svelte';
import { absPos, nodeW, nodeH } from '../model/flow';

type Flow = ReturnType<typeof useSvelteFlow>;

// Fitting the whole diagram leaves room at the top for the floating toolbar,
// so the first card is never drawn underneath it — and never enlarges a small
// diagram past life size.
export const FIT = { padding: { top: '84px', right: '40px', bottom: '40px', left: '40px' }, maxZoom: 1, duration: 300 } as const;

/** Bring cards into view: the ones named, or everything. */
export async function show(flow: Flow, ids?: string[], duration: number = FIT.duration) {
  await tick();   // a panel that opens along with this takes its room first
  const nodes = dg.flowNodes, picked = ids ? nodes.filter((n) => ids.includes(n.id)) : nodes;
  const host = document.querySelector('.svelte-flow');
  if (!picked.length || !host) return;
  const at = picked.map((n) => ({ ...absPos(nodes, n), w: nodeW(n), h: nodeH(n) }));
  // everything is everything: a wire that swings wide of the cards, and what it says
  if (!ids) for (const w of wires.all) { for (const p of w.along) at.push({ ...p, w: 0, h: 0 }); if (w.label) at.push(w.label); }
  const x = Math.min(...at.map((r) => r.x)), y = Math.min(...at.map((r) => r.y));
  const box = { x, y, width: Math.max(...at.map((r) => r.x + r.w)) - x, height: Math.max(...at.map((r) => r.y + r.h)) - y };
  flow.setViewport(getViewportForBounds(box, host.clientWidth, host.clientHeight, .05, FIT.maxZoom, FIT.padding), { duration });
}

/** Go to one element: select it, pulse it, and bring it — a wire with both its ends — into view. */
export function goTo(flow: Flow, id: string) {
  const n = dg.node(id), e = n ? undefined : dg.edge(id);
  if (!n && !e) return;
  flash(id);
  dg.select({ type: e ? 'edge' : n!.type === 'frame' ? 'frame' : 'node', id });
  show(flow, e ? [e.source, e.target] : [id]);
}
