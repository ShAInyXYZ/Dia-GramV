/**
 * One glyph per node kind, on the kit's icon grid: 24 units, 1.7 strokes, round
 * caps and joins. Where NeuronKit already has the icon this is the kit's own
 * drawing; the rest are drawn to sit beside them.
 *
 * The card's tile, the key, the quick-add list, a folded group and the SVG
 * export all draw from here, so a kind has one face everywhere.
 */
export const GLYPHS = {
  ui: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z M3 9h18 M6 6.5h.01 M9 6.5h.01',
  device: 'M8.5 3h7a1.7 1.7 0 0 1 1.7 1.7v14.6a1.7 1.7 0 0 1-1.7 1.7h-7a1.7 1.7 0 0 1-1.7-1.7V4.7A1.7 1.7 0 0 1 8.5 3Z M11 18h2',
  service: 'M5.5 4h13A1.5 1.5 0 0 1 20 5.5v4a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 9.5v-4A1.5 1.5 0 0 1 5.5 4Z M5.5 13h13a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-4A1.5 1.5 0 0 1 5.5 13Z M8 7.5h.01 M8 16.5h.01 M12 7.5h4 M12 16.5h4',
  worker: 'M20 11a8 8 0 0 0-14.3-4.9L4 8 M4 4v4h4 M4 13a8 8 0 0 0 14.3 4.9L20 16 M20 20v-4h-4 M12 12h.01',
  api: 'M9 7.5V3 M15 7.5V3 M6 7.5h12v3.5a5.5 5.5 0 0 1-5.5 5.5h-1A5.5 5.5 0 0 1 6 11V7.5Z M12 16.5V21',
  module: 'M20 7.5 12 3 4 7.5v9l8 4.5 8-4.5Z M4 7.5l8 4.5 8-4.5 M12 12v9',
  program: 'M5.5 4.5h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2Z M7.5 9.5l3 2.5-3 2.5 M12.5 15h4',
  sidecar: 'M4.5 4h8A1.5 1.5 0 0 1 14 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 3 18.5v-13A1.5 1.5 0 0 1 4.5 4Z M14 9.5h5.5A1.5 1.5 0 0 1 21 11v5a1.5 1.5 0 0 1-1.5 1.5H14',
  model: 'M8 6.5h8A1.5 1.5 0 0 1 17.5 8v8a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 16V8A1.5 1.5 0 0 1 8 6.5Z M10 10h4v4h-4Z M9.5 3.5v3 M14.5 3.5v3 M9.5 17.5v3 M14.5 17.5v3 M3.5 9.5h3 M3.5 14.5h3 M17.5 9.5h3 M17.5 14.5h3',
  db: 'M4.5 6c0-1.55 3.36-2.8 7.5-2.8s7.5 1.25 7.5 2.8-3.36 2.8-7.5 2.8S4.5 7.55 4.5 6Z M4.5 6v12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V6 M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8',
  cache: 'M13 2.5 4 13.5h7l-1 8 9-11h-7Z',
  storage: 'M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5V17a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17Z',
  queue: 'M4 6v12 M8 6v12 M12 6v12 M15.5 12H21 M18.5 9.5 21 12l-2.5 2.5',
  bridge: 'M4 8.5h15.5 M16 5l3.5 3.5L16 12 M20 15.5H4.5 M8 12l-3.5 3.5L8 19',
  external: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z M3.5 12h17 M12 3.5c2.5 2.6 3.8 5.4 3.8 8.5s-1.3 5.9-3.8 8.5c-2.5-2.6-3.8-5.4-3.8-8.5S9.5 6.1 12 3.5Z',
  infra: 'M10 3.5h4a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z M4.5 15.5h4a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z M15.5 15.5h4a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z M12 8.5V12 M6.5 15.5V12h11v3.5',
  // a folded group: a card with two more behind it
  master: 'M4.5 10.5h8A1.5 1.5 0 0 1 14 12v6.5a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 3 18.5V12a1.5 1.5 0 0 1 1.5-1.5Z M6.5 7.2h9.3a1.5 1.5 0 0 1 1.5 1.5V16 M10 4h9a1.5 1.5 0 0 1 1.5 1.5v7',
};
export const glyphOf = (kind) => GLYPHS[kind] ?? GLYPHS.service;
