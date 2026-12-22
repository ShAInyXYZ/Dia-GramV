// NeuronKit is plain JS and Svelte; these are the corners of it the viewer touches.
declare module 'neuronkit' {
  export function init(root?: Document | Element, opts?: { icons?: string }): void;
  export function enhance(root: Element | Document): void;
  export function toast(text: string, tone?: 'ok' | 'warn' | 'crit' | 'info'): void;
  export function icon(name: string, cls?: string): SVGSVGElement;
  export const format: Record<string, (...a: any[]) => string>;
}
declare module 'neuronkit/svelte' {
  import type { Component } from 'svelte';
  export const Button: Component<any>;
  export const IconButton: Component<any>;
  export const Switch: Component<any>;
  export const Select: Component<any>;
  export const Tabs: Component<any>;
  export const Dialog: Component<any>;
  export const Menu: Component<any>;
  export const CommandPalette: Component<any>;
  export const Led: Component<any>;
  export function nk(node: HTMLElement, handlers?: { onchange?: (v: any, e: Event) => void; onconfirm?: (a: string, e: Event) => void }): { update(h: any): void; destroy(): void };
  export function nkId(prefix?: string): string;
}
declare module 'neuronkit/css';
declare module '*.svg?url' { const url: string; export default url; }
