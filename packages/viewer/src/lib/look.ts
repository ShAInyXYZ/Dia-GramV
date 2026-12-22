// How the catalog's vocabulary is drawn in NeuronKit.
//
// The kit's rule is that colour is signal: colour says state or interaction,
// and the card itself stays neutral metal. The one exception the kit makes is
// data type on a graph — a quiet palette always paired with a shape — and a
// node kind is exactly that: a type, with an outline and a glyph. So a kind's
// role picks one of those inks (app.css), used on its glyph and its printed
// kind and nowhere else.
import { NODE_KINDS, STATUS_TONE } from '@dgv/core';

export const roleInk = (role?: string) => `var(--ink-${role || 'external'})`;
export const kindInk = (kind: string) => roleInk(NODE_KINDS[kind]?.role);

/** Build status → the kit's tone words (ok · warn · crit · info · busy · idle). */
export const statusTone = (s?: string): string => (STATUS_TONE as Record<string, string>)[s ?? ''] ?? 'idle';

/** A tone word → the token that paints it. */
export const TONE_INK: Record<string, string> = { ok: 'var(--ok)', warn: 'var(--warn)', crit: 'var(--err)', info: 'var(--info)', busy: 'var(--info)', idle: 'var(--faint)' };

/** A frame's tone is the author's own grouping colour — content, like a swatch — so it borrows the data palette. */
const FRAME_INK: Record<string, string> = {
  neutral: 'var(--faint)', amber: 'var(--port-model)', cyan: 'var(--port-video)', violet: 'var(--port-audio)', green: 'var(--port-file)', rose: 'var(--port-control)',
};
export const frameInk = (tone?: string) => FRAME_INK[tone ?? 'neutral'] ?? FRAME_INK.neutral;
