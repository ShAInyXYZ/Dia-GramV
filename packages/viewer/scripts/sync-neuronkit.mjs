// Copies the parts of NeuronKit the viewer uses into vendor/neuronkit/.
//
// NeuronKit is Shiny-Studio's UI kit (Apache-2.0). It is not on npm, so the
// viewer carries a copy of what it imports — the tokens, the components, the
// icon sprite, the fonts and the Svelte wrappers — with the kit's LICENSE and
// NOTICE beside them, as the licence asks. vite.config.ts maps `neuronkit`
// onto this folder, so the code reads exactly as the kit's own docs do and
// moving to a published package later is one line.
//
//   npm run kit                         # from ../NeuronKit next to this repo
//   NEURONKIT_DIR=/path/to/kit npm run kit
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(process.env.NEURONKIT_DIR ?? path.join(here, '../../../../NeuronKit'));
const out = path.join(here, '../vendor/neuronkit');
if (!fs.existsSync(path.join(src, 'css/tokens.css'))) { console.error(`no NeuronKit at ${src} — set NEURONKIT_DIR`); process.exit(1); }

fs.rmSync(out, { recursive: true, force: true });
const copy = (rel) => fs.cpSync(path.join(src, rel), path.join(out, rel), { recursive: true });
// assets/ holds the two files the voice styles refer to (grain, dial): unused here, but a missing file is a 404 waiting for the day someone uses it
for (const d of ['css', 'fonts', 'svelte', 'assets']) copy(d);
copy('icons/icons.svg');
for (const f of ['neuronkit.js', 'format.js', 'edge-router.js']) copy(`js/${f}`);
for (const f of ['LICENSE', 'NOTICE']) copy(f);
// the social poster styles are the one opt-in sheet the viewer never loads
fs.rmSync(path.join(out, 'css/social.css'), { force: true });

let rev = 'unknown';
try { rev = execSync('git rev-parse --short HEAD', { cwd: src }).toString().trim(); } catch {}
const version = JSON.parse(fs.readFileSync(path.join(src, 'package.json'), 'utf8')).version;
fs.writeFileSync(path.join(out, 'VENDORED.md'), `NeuronKit ${version} (${rev}), copied by \`npm run kit\`. Do not edit here — change the kit, then sync.\n© Shiny-Studio OÜ, Apache-2.0; see LICENSE and NOTICE. Fonts: Manrope and IBM Plex Mono, SIL OFL 1.1 (fonts/).\n`);
console.log(`NeuronKit ${version} (${rev}) → ${path.relative(process.cwd(), out)}`);
