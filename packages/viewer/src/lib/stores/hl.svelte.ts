// Highlight + transient canvas UI state shared by nodes, edges, frames.
import { EDGE_STYLE } from '@dgv/core';

export type EdgeStyle = 'routed' | 'floating' | 'straight';
export const EDGE_STYLES: EdgeStyle[] = ['routed', 'floating', 'straight'];
/** What the reader calls each style, and what it does. */
export const EDGE_LABEL: Record<EdgeStyle, [string, string]> = { routed: ['Stepped', 'around the cards, never under one'], floating: ['Curved', 'the short way, behind the cards'], straight: ['Straight', 'a line between the two'] };
export const DEFAULT_EDGE_STYLE = EDGE_STYLE as EdgeStyle;

export const hl = $state<{
  activeId: string | null; neighbors: Set<string> | null;
  colorBy: 'kind' | 'status'; edgeStyle: EdgeStyle;
  flash: string | null;       // node/edge id pulsed once after "go to problem"
  dropFrame: string | null;   // frame that would adopt the node being dragged
  kindFilter: string | null;  // legend spotlight: only this node kind stays lit
  edgeFilter: string | null;  // legend spotlight: only this edge kind stays lit
  wireHover: string | null;   // the wire under the pointer
  // a wire being pulled: the card it comes from, and the card and port it is over
  pull: { from: string; to: string | null; port: string | null } | null;
  // the flag bubble that is open: which element, and where on screen it was opened from
  flagOpen: { on: string; x: number; y: number } | null;
}>({ activeId: null, neighbors: null, colorBy: 'kind', edgeStyle: DEFAULT_EDGE_STYLE, flash: null, dropFrame: null, kindFilter: null, edgeFilter: null, wireHover: null, pull: null, flagOpen: null });

export function flash(id: string) { hl.flash = id; setTimeout(() => { if (hl.flash === id) hl.flash = null; }, 900); }
