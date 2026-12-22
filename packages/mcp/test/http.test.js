import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startHttp } from '../src/http.js';

test('the viewer is always given a map: a file without positions is laid out as it is read, not on disk', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgv-http-')), file = path.join(dir, 'bare.dgv.json');
  const raw = JSON.stringify({ dgv: 1, meta: { title: 'Bare' }, nodes: ['a', 'b', 'c'].map((id) => ({ id, kind: 'service', label: id })), edges: [{ id: 'ab', source: 'a', target: 'b' }, { id: 'bc', source: 'b', target: 'c' }], frames: [] });
  fs.writeFileSync(file, raw);
  const s = await startHttp({ dir, port: 0 });
  try {
    const base = `http://127.0.0.1:${s.server.address().port}`;
    const doc = await (await fetch(`${base}/api/diagrams/bare`)).json();
    assert.equal(new Set(doc.nodes.map((n) => `${n.position.x},${n.position.y}`)).size, 3, 'every card has a place of its own');
    assert.equal(fs.readFileSync(file, 'utf8'), raw, 'looking at a file does not change it');
    assert.equal((await fetch(`${base}/api/diagrams/nope`)).status, 404);
  } finally {
    s.close(); s.server.closeAllConnections();
    fs.rmSync(dir, { recursive: true });
  }
});
