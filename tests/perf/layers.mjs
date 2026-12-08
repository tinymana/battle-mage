import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
const server = spawn('npx', ['vite', 'preview', '--port', '4241', '--strictPort'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(1500);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 640 } });
await page.goto('http://localhost:4241/?debug=1&rs=4');
await page.waitForSelector('#btn-play');
await page.click('#btn-play');
await page.click('#mode-standard');
await page.waitForFunction(() => window.__BM && window.__BM.state().wave === 1 && window.__BM.state().hd.player === 'hd_wizard', null, { timeout: 30000 });
await wait(1500);
const out = await page.evaluate(() => {
  const g = window.Phaser ? null : null;
  const game = window.__game || (window.__BM && window.__BM.game);
  const sc = window.__BM.scene;
  if (!sc) return 'no scene handle';
  const rows = [];
  const W = 480, H = 240;
  const walk = (list, depthPath) => {
    for (const o of list) {
      if (!o.visible) continue;
      let area = 0;
      if (o.type === 'Graphics') area = -1;
      else if (o.displayWidth) area = (o.displayWidth * o.displayHeight) / (W * H);
      if (o.list) walk(o.list, depthPath + '/' + o.type);
      else if (area > 0.25 || area === -1) rows.push(`${o.type} ${o.texture?.key ?? ''} depth ${o.depth} cover ${area === -1 ? 'gfx' : area.toFixed(2)} blend ${o.blendMode} alpha ${o.alpha}`);
    }
  };
  walk(sc.children.list, '');
  return rows.join('\n') + `\n\ntotal objects ${sc.children.list.length}, visible ${sc.children.list.filter((o) => o.visible).length}`;
});
console.log(out);
await browser.close();
server.kill();
