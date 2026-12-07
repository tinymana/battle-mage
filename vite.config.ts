import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

// base './' keeps every asset path relative so the build works on GitHub Pages
// project sites (https://tinymana.github.io/battle-mage/) and custom domains alike.
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: { manualChunks: { phaser: ['phaser'] } },
    },
  },
  server: { host: true },
});
