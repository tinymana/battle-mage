/**
 * Writes public/assets/manifest.json from src/art/manifest.ts so artists and
 * tools can read sprite names, sizes, frame counts and pivots without TypeScript.
 *   npm run manifest
 */
import { writeFileSync } from 'node:fs';
import { ARENAS, ASSET_MANIFEST, BACKGROUNDS } from '../src/art/manifest';
import { AUDIO_FILES } from '../src/audio/audio';

const out = {
  generated: new Date().toISOString().slice(0, 10),
  note: 'Generated from src/art/manifest.ts — edit that file, then run `npm run manifest`.',
  sprites: ASSET_MANIFEST,
  arenas: ARENAS,
  backgrounds: BACKGROUNDS,
  audioOverrides: AUDIO_FILES,
};
writeFileSync('public/assets/manifest.json', JSON.stringify(out, null, 2) + '\n');
console.log(`wrote ${ASSET_MANIFEST.length} sprite entries`);
