// Copies the static website (site/) into dist/, alongside the game in dist/play/.
//   npm run build   (runs vite build first, then this)
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

if (!existsSync('dist/play/index.html')) throw new Error('Build the game first (vite build -> dist/play).');
JSON.parse(readFileSync('site/devnotes.json', 'utf8')); // fail the build on a broken dev notes file
cpSync('site', 'dist', { recursive: true });

// Offline install (PWA): a service worker for the game with its exact file list.
// Core files are cached on install; everything else except the streamed music is warmed in the background.
const files = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(relative('dist/play', p).split('\\').join('/'));
  }
};
walk('dist/play');
const isCore = (f) => f === 'index.html' || f === 'manifest.webmanifest' || /\.(js|css)$/.test(f) || f.startsWith('assets/fonts/') || f.startsWith('assets/icons/icon-');
const skip = (f) => f === 'sw.js' || f.startsWith('assets/audio/music/');
const core = ['./', ...files.filter((f) => isCore(f) && !skip(f))];
const warm = files.filter((f) => !isCore(f) && !skip(f));
const version = `${JSON.parse(readFileSync('package.json', 'utf8')).version}-${Date.now().toString(36)}`;
const sw = readFileSync('scripts/sw-template.js', 'utf8')
  .replace('__VERSION__', version)
  .replace('__CORE__', JSON.stringify(core))
  .replace('__WARM__', JSON.stringify(warm));
writeFileSync('dist/play/sw.js', sw);
console.log(`service worker: ${core.length} core + ${warm.length} warm files (${version})`);
writeFileSync('dist/.nojekyll', '');
console.log('site assembled: dist/ (website) + dist/play/ (game)');
