// How the catalog's vocabulary is drawn in NeuronKit.
//
// The kit's rule is that colour is signal: kinds are told apart by silhouette
// and printed label, and colour only says state or interaction. The one
// exception the kit makes itself is data type on a graph — a desaturated
// palette that is always paired with a shape — and a node kind is exactly that:
// a type, with a silhouette. So a kind's role picks one of the kit's `--port-*`
// inks, used only on its printed label; the card itself stays neutral metal.
import { NODE_KINDS } from '@dgv/core';

const ROLE_INK: Record<string, string> = {
  client: '--port-image', compute: '--port-model', iface: '--port-video', code: '--port-audio',
  adapter: '--port-control', store: '--port-text', broker: '--port-json', external: '--port-any', infra: '--faint',
};
export const roleInk = (role?: string) => `var(${ROLE_INK[role ?? ''] ?? '--port-any'})`;
export const kindInk = (kind: string) => roleInk(NODE_KINDS[kind]?.role);

/** Build status → the kit's tone words (ok · warn · crit · info · busy · idle). */
export const STATUS_TONE: Record<string, string> = { todo: 'idle', wip: 'busy', done: 'ok', blocked: 'warn', failed: 'crit', update: 'info' };
export const statusTone = (s?: string) => STATUS_TONE[s ?? ''] ?? 'idle';

/** A tone word → the token that paints it. */
export const TONE_INK: Record<string, string> = { ok: 'var(--ok)', warn: 'var(--warn)', crit: 'var(--err)', info: 'var(--info)', busy: 'var(--info)', idle: 'var(--faint)' };

/** A frame's tone is the author's own grouping colour — content, like a swatch — so it borrows the data palette. */
export const FRAME_INK: Record<string, string> = {
  neutral: 'var(--faint)', amber: 'var(--port-model)', cyan: 'var(--port-video)', violet: 'var(--port-audio)', green: 'var(--port-file)', rose: 'var(--port-control)',
};
export const frameInk = (tone?: string) => FRAME_INK[tone ?? 'neutral'] ?? FRAME_INK.neutral;
