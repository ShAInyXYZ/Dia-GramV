// Shell UI state: the rail, the dock and its tab, the palette, the theme, and the last pointer position.
export type Tab = 'inspect' | 'problems' | 'history';
export type Theme = 'dark' | 'light';

const read = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };

export const ui = $state<{
  sideOpen: boolean; tab: Tab; sideW: number;
  railOpen: boolean;
  quickAdd: { x: number; y: number } | null;   // screen coords
  mouse: { x: number; y: number };
  palette: boolean;
  creating: boolean;
  theme: Theme;
}>({
  sideOpen: false, tab: 'inspect', sideW: Number(read('dgv.dock')) || 380,
  railOpen: read('dgv.rail') ? read('dgv.rail') === 'open' : (typeof innerWidth === 'undefined' || innerWidth >= 1180),
  quickAdd: null, mouse: { x: 400, y: 300 }, palette: false, creating: false,
  theme: read('dgv.theme') === 'light' ? 'light' : 'dark',
});

export function setRail(open: boolean) { ui.railOpen = open; write('dgv.rail', open ? 'open' : 'closed'); }
export function setDockWidth(w: number) { ui.sideW = w; write('dgv.dock', String(Math.round(w))); }
export function setTheme(t: Theme) {
  ui.theme = t; write('dgv.theme', t);
  if (t === 'light') document.documentElement.setAttribute('data-theme', 'light'); else document.documentElement.removeAttribute('data-theme');
}
/** open the dock on a tab; the same tab again closes it */
export function openTab(tab: Tab) { if (ui.sideOpen && ui.tab === tab) ui.sideOpen = false; else { ui.sideOpen = true; ui.tab = tab; } }

/** true when the keyboard focus is in a text field (shortcuts must stay out of the way) */
export function typing(e: Event) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}
