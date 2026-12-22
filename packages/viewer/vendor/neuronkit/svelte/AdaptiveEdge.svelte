<script>
  // NeuronKit "Adaptive" edge for SvelteFlow. The
  // wire leaves and lands perpendicular to its sockets, routes orthogonally
  // around every node box in the way (20px clearance, turns penalised, no
  // 180° reversals), and bevels its corners to the card radius. Re-routes live
  // as nodes move. Register it:  edgeTypes={{ adaptive: AdaptiveEdge }}
  import { BaseEdge, useNodes, Position } from "@xyflow/svelte";
  import { routeOrthogonal, toBeveledPath, DIR, STUB, BEVEL } from "../js/edge-router.js";

  let { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, style, interactionWidth } = $props();
  const nodes = useNodes();

  // every measured node is an obstacle (frames are containers, not blockers);
  // child positions are resolved to absolute through their parents.
  const obstacles = $derived.by(() => {
    const all = nodes.current ?? [];
    const byId = new Map(all.map((n) => [n.id, n]));
    const list = [];
    for (const n of all) {
      if (n.type === "frame" || n.hidden) continue;
      const w = n.measured?.width ?? n.width ?? 0, h = n.measured?.height ?? n.height ?? 0;
      if (!w || !h) continue;
      let x = n.position.x, y = n.position.y;
      for (let p = n.parentId; p; ) { const pn = byId.get(p); if (!pn) break; x += pn.position.x; y += pn.position.y; p = pn.parentId; }
      list.push({ x, y, w, h });
    }
    return list;
  });

  const exitDir = (p) => (p === Position.Left ? DIR.W : p === Position.Top ? DIR.N : p === Position.Bottom ? DIR.S : DIR.E);
  const arriveDir = (p) => (p === Position.Right ? DIR.W : p === Position.Bottom ? DIR.N : p === Position.Top ? DIR.S : DIR.E);
  const off = (d) => (d === DIR.E ? { x: STUB, y: 0 } : d === DIR.W ? { x: -STUB, y: 0 } : d === DIR.S ? { x: 0, y: STUB } : { x: 0, y: -STUB });

  const path = $derived.by(() => {
    const e = exitDir(sourcePosition), a = arriveDir(targetPosition);
    const eo = off(e), ao = off(a);
    const pts = routeOrthogonal({ x: sourceX + eo.x, y: sourceY + eo.y }, { x: targetX - ao.x, y: targetY - ao.y }, obstacles, e, a);
    return toBeveledPath([{ x: sourceX, y: sourceY }, ...pts, { x: targetX, y: targetY }], BEVEL);
  });
</script>

<BaseEdge {id} {path} {markerEnd} {style} {interactionWidth} />
