import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

// base './' keeps every asset path relative so the build works on GitHub Pages
// project sites and custom domains alike. The game builds into dist/play/ and
// scripts/assemble-site.mjs puts the website (site/) around it in dist/.
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    target: 'es2020',
    outDir: 'dist/play',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: { manualChunks: { phaser: ['phaser'] } },
    },
  },
  server: { host: true },
});
