<script lang="ts">
  import { SvelteFlow, Background, BackgroundVariant, Controls, MiniMap, ConnectionMode, useSvelteFlow, type Connection } from '@xyflow/svelte';
  import DgvNode from './DgvNode.svelte';
  import FrameNode from './FrameNode.svelte';
  import MasterNode from './MasterNode.svelte';
  import DgvEdge from './DgvEdge.svelte';
  import QuickAdd from './QuickAdd.svelte';
  import FlagPop from './FlagPop.svelte';
  import { dg } from '../stores/diagram.svelte';
  import { hl } from '../stores/hl.svelte';
  import { ui } from '../stores/ui.svelte';
  import type { FNode, FEdge } from '../model/flow';
  import { FIT } from './fit';

  const nodeTypes = { dgv: DgvNode, frame: FrameNode, master: MasterNode } as any;
  const edgeTypes = { dgv: DgvEdge } as any;
  const flow = useSvelteFlow();
  let wrap = $state<HTMLElement>();

  function onNodeClick({ node }: { node: FNode }) {
    if (node.type === 'frame') { dg.setActive(null); return; }
    // A master answers for its members, so it lights up its own wires like any node.
    dg.setActive(hl.activeId === node.id ? null : node.id);
    // The one place the panel opens itself. Anything else that pops it up —
    // adding a card, wiring two together — interrupts work the user is in the
    // middle of; clicking a card is the moment they asked about one thing.
    ui.sideOpen = true; ui.tab = 'inspect';
  }
  function onPaneClick() { dg.setActive(null); ui.quickAdd = null; hl.flagOpen = null; }
  // double-click on empty canvas → quick-add at the cursor
  function onDblClick(e: MouseEvent) {
    if (!(e.target as HTMLElement).closest('.svelte-flow__pane')) return;
    if (!dg.name || dg.simple) return;   // the folded view is for reading, not editing
    ui.quickAdd = { x: e.clientX, y: e.clientY };
  }
  function pick(kind: string) {
    const at = ui.quickAdd!; ui.quickAdd = null;
    const p = flow.screenToFlowPosition({ x: at.x, y: at.y });
    dg.addNode(kind, { x: Math.round(p.x / 12) * 12, y: Math.round(p.y / 12) * 12 });
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="wrap" bind:this={wrap} ondblclick={onDblClick} onmousemove={(e) => (ui.mouse = { x: e.clientX, y: e.clientY })}>
  <!-- Folded, the canvas shows a view: geometry is derived, so dragging and
       deleting are off and nothing here can reach the file. -->
  <SvelteFlow
    bind:nodes={dg.flowNodes} bind:edges={dg.flowEdges} {nodeTypes} {edgeTypes}
    fitView fitViewOptions={FIT} colorMode={ui.theme} minZoom={0.05} maxZoom={3}
    connectionMode={ConnectionMode.Loose}
    nodesConnectable={!dg.simple}
    deleteKey={dg.simple ? [] : ['Delete', 'Backspace']}
    snapGrid={[12, 12]}
    zoomOnDoubleClick={false}
    onnodeclick={onNodeClick as any}
    onpaneclick={onPaneClick}
    onmovestart={() => (hl.flagOpen = null)}
    onnodedrag={({ nodes }: { nodes: FNode[] }) => dg.onDrag(nodes)}
    onnodedragstop={({ nodes }: { nodes: FNode[] }) => dg.afterDrag(nodes)}
    onbeforeconnect={(c: Connection) => dg.connect(c.source, c.target, c.sourceHandle, c.targetHandle) ?? false}
    onbeforedelete={async ({ nodes, edges }: { nodes: FNode[]; edges: FEdge[] }) => { dg.remove([...nodes.map((n) => n.id), ...edges.map((e) => e.id)]); return false; }}
    onselectionchange={({ nodes, edges }: { nodes: FNode[]; edges: FEdge[] }) => dg.onSelectionChange(nodes, edges)}
  >
    <!-- dots at the 24px grid; cards snap to 12 so they always land on a dot or halfway between -->
    <Background variant={BackgroundVariant.Dots} gap={24} size={1.4} />
    <Controls showLock={false} fitViewOptions={FIT} />
    <MiniMap width={148} height={104} nodeColor={(n: any) => (n.type === 'frame' ? 'var(--line)' : 'var(--faint)')} pannable zoomable />
  </SvelteFlow>
  {#if ui.quickAdd}<QuickAdd at={ui.quickAdd} onpick={pick} onclose={() => (ui.quickAdd = null)} />{/if}
  {#if wrap}<FlagPop host={wrap} />{/if}
</div>

<style>
  .wrap { position: absolute; inset: 0; }
</style>
