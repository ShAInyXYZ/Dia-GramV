// The ways out: a picture of what is on screen, the file, the C4 model.
import { toStructurizr } from '@dgv/core';
import { dg } from './stores/diagram.svelte';

function download(name: string, body: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
}
/** Named for what it is a picture OF: folded views and full ones land in different files. */
export const snapshot = () => download(`${dg.name}${dg.simple ? '-simple' : ''}.svg`, dg.snapshotSVG(), 'image/svg+xml');
export const exportJson = () => download(`${dg.name}.dgv.json`, JSON.stringify(dg.doc, null, 2), 'application/json');
/** From the document, not the screen: a fold is a way of looking, and C4 has no idea of it. */
export const exportC4 = () => download(`${dg.name}.dsl`, toStructurizr(dg.doc), 'text/plain');
