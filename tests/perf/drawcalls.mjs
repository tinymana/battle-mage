import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
const server = spawn('npx', ['vite', 'preview', '--port', '4242', '--strictPort'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(1500);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 640 } });
await page.addInitScript(() => {
  window.__dc = 0; window.__binds = 0;
  const wrap = (proto) => {
    for (const fn of ['drawElements', 'drawArrays']) { const o = proto[fn]; proto[fn] = function (...a) { window.__dc++; return o.apply(this, a); }; }
    const b = proto.bindTexture; proto.bindTexture = function (...a) { window.__binds++; return b.apply(this, a); };
    for (const fn of ['texImage2D', 'texSubImage2D']) { const o = proto[fn]; proto[fn] = function (...a) { window.__up = (window.__up ?? 0) + 1; return o.apply(this, a); }; }
  };
  wrap(WebGLRenderingContext.prototype); if (window.WebGL2RenderingContext) wrap(WebGL2RenderingContext.prototype);
});
await page.goto('http://localhost:4242/?debug=1&rs=2');
await page.waitForSelector('#btn-play');
await page.click('#btn-play');
await page.click('#mode-standard');
await page.waitForFunction(() => window.__BM && window.__BM.state().wave === 1 && window.__BM.state().hd.player === 'hd_wizard', null, { timeout: 30000 });
await page.evaluate(() => { window.__BM.god(true); window.__BM.grant('fireball'); window.__BM.grant('lightning_bolt'); });
const sample = async (label) => {
  const r = await page.evaluate(async () => {
    const d0 = window.__dc, b0 = window.__binds, u0 = window.__up ?? 0; let n = 0; const t0 = performance.now();
    await new Promise((res) => { const f = () => { n++; if (n < 120) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    const sc = window.__BM.scene;
    const vis = sc ? sc.children.list.filter((o) => o.visible) : [];
    const byTex = {};
    for (const o of vis) { const k = o.texture?.key ?? o.type; byTex[k] = (byTex[k] ?? 0) + 1; }
    return { uploadsPerSec: (((window.__up ?? 0) - u0) / ((performance.now() - t0) / 1000)).toFixed(1), dc: ((window.__dc - d0) / n).toFixed(0), binds: ((window.__binds - b0) / n).toFixed(0), visible: vis.length, total: sc ? sc.children.list.length : 0, top: Object.entries(byTex).sort((a, b) => b[1] - a[1]).slice(0, 12) };
  });
  console.log(label, JSON.stringify(r));
};
await sample('calm wave 1:');
await page.keyboard.down('ArrowRight');
for (let k = 0; k < 6; k++) {
  await page.evaluate(() => { const s = window.__BM.state(); for (let i = s.enemies; i < 70; i++) window.__BM.spawnAt(['goblin', 'orc', 'skeleton', 'goblin_archer', 'imp'][i % 5], 60 + Math.random() * 360, 40 + Math.random() * 160); });
  await wait(700);
}
await sample('heavy fight:');
await browser.close();
server.kill();
