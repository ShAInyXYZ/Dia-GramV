/**
 * Where every wire on the canvas runs.
 *
 * Which side a wire leaves from, which lane it takes and where its label fits
 * depend on all the other wires, so core works them out together (wires.js) and
 * each edge only draws its own. The same call lays out the SVG export: what is
 * saved is what is on screen.
 */
import { frameTitle, layWires } from '@dgv/core';
import { dg } from './diagram.svelte';
import { hl } from './hl.svelte';
import { absPos, isFrame, nodeH, nodeW, type FrameData, type NodeData } from '../model/flow';

export type Label = { x: number; y: number; w: number; h: number; text: string; full?: string };
export type Wire = { id: string; d: string; tip: { x: number; y: number }; ang: number; along: { x: number; y: number }[]; label: Label | null };
export type Side = 'left' | 'right' | 'both';
type Laid = { wires: Map<string, Wire>; sockets: Map<string, Record<string, Side>> };

let last: Laid | null = null, lastKey = '';

class Wires {
  private laid = $derived.by<Laid>(() => {
    const all = dg.flowNodes, moving = dg.moving;
    const byId = new Map(all.map((n) => [n.id, n]));
    const nodes = [], keep = [];
    // Svelte Flow hands back new arrays on every click and every frame of a drag.
    // The key is what the wires depend on: while it stands, so do they.
    let key = hl.edgeStyle + (moving ? ' moving' : '');
    for (const n of all) {
      const { x, y } = absPos(byId, n), w = nodeW(n), h = nodeH(n);
      if (isFrame(n)) { const f = n.data as FrameData; keep.push(frameTitle(f, x, y)); key += `|${x},${y},${f.label}`; continue; }
      const node = n.data as NodeData;
      nodes.push({ id: n.id, x, y, w, h, node });
      key += `|${n.id},${x},${y},${w},${h},${node.kind}`;
      for (const p of node.ports ?? []) key += `;${p.id},${p.dir},${p.protocol}`;
    }
    const edges = dg.flowEdges.map((e) => ({ id: e.id, source: e.source, target: e.target, ...e.data }));
    for (const e of edges) key += `|${e.id},${e.source},${e.target},${e.sourcePort},${e.targetPort},${e.label},${e.protocol}`;
    if (last && key === lastKey) return last;
    lastKey = key;
    return (last = layWires({ nodes, edges, keep, style: hl.edgeStyle }, moving ? last : null));
  });

  get(id: string) { return this.laid.wires.get(id); }
  get all() { return [...this.laid.wires.values()]; }
  /** the ports of a card that have a wire on them, and on which side */
  on(id: string): Record<string, Side> { return this.laid.sockets.get(id) ?? NONE; }
}
const NONE: Record<string, Side> = {};
export const wires = new Wires();
