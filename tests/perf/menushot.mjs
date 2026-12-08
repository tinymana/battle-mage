// Screenshots the main menu at a few viewport sizes (title art crop check).
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
const server = spawn('npx', ['vite', 'preview', '--port', '4245', '--strictPort'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(1500);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
for (const [w, h, name] of [[844, 390, 'phone'], [1050, 660, 'duo'], [1280, 720, 'desktop'], [1024, 768, 'ipad']]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto('http://localhost:4245/?debug=1&title=1&rs=2');
  await page.waitForSelector('#menu.title-mode');
  await wait(800);
  await page.screenshot({ path: `/tmp/shots/title-${name}.png` });
  await page.keyboard.press('Enter');
  await wait(700);
  await page.screenshot({ path: `/tmp/shots/menu-${name}.png` });
  await page.close();
}
await browser.close(); server.kill();
