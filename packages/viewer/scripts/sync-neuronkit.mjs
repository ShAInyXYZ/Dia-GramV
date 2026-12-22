// Copies the parts of NeuronKit the viewer uses into vendor/neuronkit/.
//
// NeuronKit is Shiny-Studio's UI kit (Apache-2.0). It is not on npm, so the
// viewer carries a copy of what it imports, with the kit's LICENSE and NOTICE
// beside it, as the licence asks. vite.config.ts maps `neuronkit` onto this
// folder, so the code reads exactly as the kit's own docs do and moving to a
// published package later is one line.
//
// Nothing is listed by hand. The script starts at the files the viewer imports
// and follows them — @import and url() in stylesheets, import in modules and
// components — so a kit that splits a file in two cannot leave half of it
// behind, and nothing the viewer does not reach is published with it.
//
//   npm run kit                         # from ../NeuronKit next to this repo
//   NEURONKIT_DIR=/path/to/kit npm run kit
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(process.env.NEURONKIT_DIR ?? path.join(here, '../../../../NeuronKit'));
const out = path.join(here, '../vendor/neuronkit');
if (!fs.existsSync(path.join(src, 'css/tokens.css'))) { console.error(`no NeuronKit at ${src} — set NEURONKIT_DIR`); process.exit(1); }

/** what main.ts and the components import; everything else is reached from here */
const ENTRIES = ['css/neuronkit.css', 'css/flow.css', 'js/neuronkit.js', 'svelte/index.js', 'icons/icons.svg'];

const CSS_REF = /@import\s+(?:url\()?\s*["']?([^"')\s;]+)|url\(\s*["']?([^"')]+)/g;
const JS_REF = /\b(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g;
const bare = (ref) => ref.replace(/[?#].*$/, '');

const files = new Map();      // path in the kit → its text, or null for a file copied as it is
const missing = [];
function follow(rel, from) {
  if (files.has(rel)) return;
  if (!fs.existsSync(path.join(src, rel))) { missing.push(`${rel} (from ${from})`); return; }
  const ext = path.extname(rel), dir = path.posix.dirname(rel);
  const to = (ref) => follow(path.posix.normalize(path.posix.join(dir, bare(ref))), rel);
  if (ext === '.css') {
    // The kit versions its links (tokens.css?v=…) for browsers that load it
    // straight. A bundler leaves such an import alone and the page comes out
    // unstyled, so the copy drops the suffix.
    const text = fs.readFileSync(path.join(src, rel), 'utf8').replace(/(\.(?:css|woff2|svg|png))\?v=[^"')\s;]+/g, '$1');
    files.set(rel, text);
    for (const m of text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(CSS_REF)) {
      const ref = m[1] ?? m[2];
      if (!/^(?:data:|https?:|#)/.test(ref)) to(ref);
    }
  } else if (ext === '.js' || ext === '.svelte') {
    const text = fs.readFileSync(path.join(src, rel), 'utf8');
    files.set(rel, null);
    for (const m of text.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|^\s*\/\/.*$/gm, '').matchAll(JS_REF)) to(m[1]);
  } else files.set(rel, null);
}
for (const e of ENTRIES) follow(e, 'the viewer');
if (missing.length) { console.error(`the kit refers to files it does not have:\n  ${missing.join('\n  ')}`); process.exit(1); }

// the licences: the kit's own, and the one beside each font family that came along
for (const f of ['LICENSE', 'NOTICE']) files.set(f, null);
const family = (f) => f.toLowerCase().replace(/[^a-z]/g, '');
const fonts = [...files.keys()].filter((f) => f.endsWith('.woff2')).map((f) => family(path.basename(f)));
for (const f of fs.readdirSync(path.join(src, 'fonts'))) {
  const m = /^(.+)-(?:LICENSE|OFL)\.txt$/.exec(f);
  if (m && fonts.some((x) => x.startsWith(family(m[1])))) files.set(`fonts/${f}`, null);
}

// Written beside the old copy and swapped in whole, so a run that stops half
// way leaves the viewer with the kit it had.
const next = `${out}.next`;
fs.rmSync(next, { recursive: true, force: true });
for (const [rel, text] of files) {
  const to = path.join(next, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  if (text === null) fs.copyFileSync(path.join(src, rel), to); else fs.writeFileSync(to, text);
  const want = text === null ? fs.statSync(path.join(src, rel)).size : Buffer.byteLength(text);
  if (fs.statSync(to).size !== want) { console.error(`${rel} did not copy whole — the old kit is still in place`); process.exit(1); }
}

const git = (...args) => { try { return execFileSync('git', args, { cwd: src, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const rev = git('rev-parse', '--short', 'HEAD') || 'unknown revision';
const ahead = git('status', '--porcelain', '--', ...[...files.keys()]) ? ', with changes not committed there yet' : '';
const { version } = JSON.parse(fs.readFileSync(path.join(src, 'package.json'), 'utf8'));
fs.writeFileSync(path.join(next, 'VENDORED.md'), `NeuronKit ${version} (${rev}${ahead}), copied by \`npm run kit\`. Do not edit here — change the kit, then sync.
© Shiny-Studio OÜ, Apache-2.0; see LICENSE and NOTICE. Fonts: SIL OFL 1.1, one licence per family in fonts/.
`);
fs.rmSync(out, { recursive: true, force: true });
fs.renameSync(next, out);
console.log(`NeuronKit ${version} (${rev}${ahead}) → ${path.relative(process.cwd(), out)}: ${files.size} files, ${Math.round([...files.keys()].reduce((a, f) => a + fs.statSync(path.join(out, f)).size, 0) / 1024)} kB`);
