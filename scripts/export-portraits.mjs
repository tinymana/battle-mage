/**
 * Renders bestiary portraits and spell icons from the game's own pixel maps
 * into site/assets/portraits/ (for the website). Uses the Vite dev server +
 * headless Chrome so the exact in-game art code runs.
 *   node scripts/export-portraits.mjs
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const PORT = 4190;
const OUT = new URL('../site/assets/portraits/', import.meta.url).pathname;
const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 2500));
try {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' });
  const page = await browser.newPage();
  await page.goto(`http://localhost:${PORT}/`);
  const files = await page.evaluate(async () => {
    const m = await import('/src/art/textures.ts');
    const { ENEMIES } = await import('/src/config/enemies.ts');
    const { SPELLS } = await import('/src/config/spells.ts');
    const out = {};
    for (const [id, def] of Object.entries(ENEMIES)) if (id !== 'illusion' && id !== 'king_captain') out[`${id}.png`] = m.portraitUrl(def.sprite, 8);
    for (const id of Object.keys(SPELLS)) out[`icon_${id}.png`] = m.iconUrl(id, 6);
    for (const id of ['cow', 'chicken']) out[`${id}.png`] = m.portraitUrl(id, 8);
    return out;
  });
  let n = 0;
  for (const [name, url] of Object.entries(files)) {
    if (!url) continue;
    writeFileSync(OUT + name, Buffer.from(url.split(',')[1], 'base64'));
    n++;
  }
  console.log(`exported ${n} images to site/assets/portraits/`);
  await browser.close();
} finally {
  server.kill();
}
