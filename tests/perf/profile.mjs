/** Stress scene + CPU profile (not part of the test suite).  node tests/perf/profile.mjs [throttle] [rs] */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
const THROTTLE = Number(process.argv[2] ?? 4);
const RS = process.argv[3] ?? '4';
const server = spawn('npx', ['vite', 'preview', '--port', '4240', '--strictPort'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(1500);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 640 } });
await page.goto(`http://localhost:4240/?debug=1&rs=${RS}`);
await page.waitForSelector('#btn-play');
await page.click('#btn-play');
await page.click('#mode-standard');
await page.waitForFunction(() => window.__BM && window.__BM.state().wave === 1 && window.__BM.state().hd.player === 'hd_wizard', null, { timeout: 30000 });
await page.evaluate(() => { window.__BM.god(true); window.__BM.grant('fireball'); window.__BM.grant('lightning_bolt'); });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
// Stress: keep ~70 enemies on screen, fire constantly.
await page.keyboard.down('ArrowRight');
const stress = setInterval(() => page.evaluate(() => {
  const s = window.__BM.state();
  for (let i = s.enemies; i < 70; i++) window.__BM.spawnAt(['goblin', 'orc', 'skeleton', 'goblin_archer', 'imp'][i % 5], 60 + Math.random() * 360, 40 + Math.random() * 160);
}).catch(() => {}), 700);
await wait(3000);
await page.evaluate(() => { window.__ft = []; let last = performance.now(); const f = (t) => { window.__ft.push(t - last); last = t; if (window.__ft.length < 100000) requestAnimationFrame(f); }; requestAnimationFrame(f); });
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
await cdp.send('Profiler.start');
await wait(8000);
const { profile } = await cdp.send('Profiler.stop');
clearInterval(stress);
const ft = await page.evaluate(() => window.__ft);
const st = await page.evaluate(() => window.__BM.state());
const sorted = [...ft].sort((a, b) => a - b);
const avg = ft.reduce((a, b) => a + b, 0) / ft.length;
console.log(`throttle ${THROTTLE}x rs ${RS}: frames ${ft.length}, avg ${avg.toFixed(1)}ms (${(1000 / avg).toFixed(0)} fps), p50 ${sorted[Math.floor(sorted.length * 0.5)].toFixed(1)}, p95 ${sorted[Math.floor(sorted.length * 0.95)].toFixed(1)}, enemies ${st.enemies}`);
// Self time by function.
const self = new Map();
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const dt = profile.timeDeltas;
const counts = new Map();
profile.samples.forEach((id, i) => counts.set(id, (counts.get(id) ?? 0) + (dt[i] ?? 0)));
let total = 0;
for (const [id, t] of counts) {
  const n = byId.get(id);
  const cf = n.callFrame;
  const key = `${cf.functionName || '(anon)'} ${cf.url.split('/').pop()}:${cf.lineNumber}`;
  self.set(key, (self.get(key) ?? 0) + t);
  total += t;
}
const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 28);
for (const [k, t] of top) console.log(`${((t / total) * 100).toFixed(1).padStart(5)}%  ${k}`);
await browser.close();
server.kill();
