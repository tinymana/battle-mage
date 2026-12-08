import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
const RS = process.argv[2] ?? '1';
const server = spawn('npx', ['vite', 'preview', '--port', '4243', '--strictPort'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(1500);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 640 } });
await page.goto(`http://localhost:4243/?debug=1&rs=${RS}`);
await page.waitForSelector('#btn-play');
await page.click('#btn-play');
await page.click('#mode-standard');
await page.waitForFunction(() => window.__BM && window.__BM.state().wave === 1 && window.__BM.state().hd.player === 'hd_wizard', null, { timeout: 30000 });
await page.evaluate(() => { window.__BM.god(true); window.__BM.grant('fireball'); window.__BM.grant('lightning_bolt'); });
await page.keyboard.down('ArrowRight');
const fill = () => page.evaluate(() => { const s = window.__BM.state(); for (let i = s.enemies; i < 70; i++) window.__BM.spawnAt(['goblin', 'orc', 'skeleton', 'goblin_archer', 'imp'][i % 5], 60 + Math.random() * 360, 40 + Math.random() * 160); });
for (let k = 0; k < 4; k++) { await fill(); await wait(600); }
await browser.startTracing(page, { path: '/tmp/trace.json', categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8.execute', 'blink'] });
for (let k = 0; k < 8; k++) { await fill(); await wait(600); }
await browser.stopTracing();
await browser.close();
server.kill();
const fs = await import('node:fs');
const ev = JSON.parse(fs.readFileSync('/tmp/trace.json', 'utf8')).traceEvents;
const main = ev.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain');
const tid = main?.tid;
const sum = new Map();
for (const e of ev) {
  if (e.tid !== tid || e.ph !== 'X' || !e.dur) continue;
  sum.set(e.name, (sum.get(e.name) ?? 0) + e.dur / 1000);
}
const span = (Math.max(...ev.filter((e) => e.ts).map((e) => e.ts)) - Math.min(...ev.filter((e) => e.ts).map((e) => e.ts))) / 1000;
console.log(`trace ${span.toFixed(0)} ms`);
for (const [k, v] of [...sum.entries()].sort((a, b) => b[1] - a[1]).slice(0, 22)) console.log(`${v.toFixed(0).padStart(7)} ms  ${k}`);
