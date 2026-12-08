// Co-op screen on a short landscape phone (iPhone in Safari): can JOIN be reached by scrolling?
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
const server = spawn('npx', ['vite', 'preview', '--port', '4248', '--strictPort'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(1500);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 750, height: 340 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto('http://localhost:4248/?debug=1&rs=2');
await page.waitForSelector('#btn-coop');
await page.evaluate(() => document.querySelector('#btn-coop').click());
await page.waitForSelector('#btn-join');
await wait(400);
await page.screenshot({ path: '/tmp/shots/coop-top.png' });
const info = await page.evaluate(() => {
  const m = document.querySelector('#btn-join').closest('.modal');
  const r = document.querySelector('#btn-join').getBoundingClientRect();
  return { modalH: m.clientHeight, scrollH: m.scrollHeight, joinBottom: r.bottom, vh: innerHeight, overflowY: getComputedStyle(m).overflowY, touch: getComputedStyle(m).touchAction };
});
console.log(JSON.stringify(info));
// Swipe up inside the panel like a finger would.
const box = await page.evaluate(() => { const r = document.querySelector('#btn-join').closest('.modal').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * 0.7 }; });
const cdp = await ctx.newCDPSession(page);
await cdp.send('Input.synthesizeScrollGesture', { x: Math.round(box.x), y: Math.round(box.y), yDistance: -400, gestureSourceType: 'touch', speed: 800 });
await wait(500);
const after = await page.evaluate(() => { const m = document.querySelector('#btn-join').closest('.modal'); const r = document.querySelector('#btn-join').getBoundingClientRect(); return { scrollTop: m.scrollTop, joinBottom: r.bottom, vh: innerHeight }; });
console.log(JSON.stringify(after));
await page.screenshot({ path: '/tmp/shots/coop-scrolled.png' });
await browser.close(); server.kill();
