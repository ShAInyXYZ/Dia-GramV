import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';

const kit = (p: string) => fileURLToPath(new URL(`./vendor/neuronkit/${p}`, import.meta.url));

// dev: vite serves the app, the API comes from `dgv serve` on 7710
export default defineConfig({
  plugins: [svelte()],
  // NeuronKit is vendored (npm run kit); the aliases make it read like the package.
  resolve: {
    alias: [
      { find: /^neuronkit\/svelte$/, replacement: kit('svelte/index.js') },
      { find: /^neuronkit\/css$/, replacement: kit('css/neuronkit.css') },
      { find: /^neuronkit\/css\/(.*)$/, replacement: kit('css/$1') },
      { find: /^neuronkit\/(.*)$/, replacement: kit('$1') },
      { find: /^neuronkit$/, replacement: kit('js/neuronkit.js') },
    ],
  },
  server: { port: 5190, proxy: { '/api': { target: 'http://127.0.0.1:7710', changeOrigin: false } } },
  // one page, served from the same machine: one file is the right number of files
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 900 },
});
