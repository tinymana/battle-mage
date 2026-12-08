/**
 * Controller playtest: fake gamepads in the layouts that broke right-stick aiming (only left/right).
 *   npm run build && node tests/e2e/controller.mjs
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const PORT = 4190;
const GAME = `http://localhost:${PORT}/?debug=1&rs=2`;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const results = [];
function check(name, ok, info = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? `  (${info})` : ''}`);
  if (!ok) failures++;
}

/** Install a pad: id, mapping and resting axes. */
const setPad = (page, id, axes, mapping = '') => page.evaluate(([i, a, m]) => { window.__pad.id = i; window.__pad.axes = a; window.__pad.mapping = m; }, [id, axes, mapping]);
const axis = (page, i, v) => page.evaluate(([i, v]) => { window.__pad.axes[i] = v; }, [i, v]);
const aim = (page) => page.evaluate(() => { const s = window.__BM.state(); return { x: Math.round(s.aimX * 100) / 100, y: Math.round(s.aimY * 100) / 100 }; });
/** Push one axis, wait a few frames, read the aim, let go. */
async function push(page, i, v) {
  await axis(page, i, v);
  await wait(250);
  const a = await aim(page);
  await axis(page, i, 0);
  await wait(120);
  return a;
}

try {
  await wait(1500);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 640 } });
  await ctx.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false }));
    window.__pad = { id: 'none', axes: [0, 0, 0, 0], buttons, mapping: 'standard' };
    navigator.getGamepads = () => [{ id: window.__pad.id, index: 0, connected: true, mapping: window.__pad.mapping, axes: window.__pad.axes, buttons: window.__pad.buttons, timestamp: performance.now() }];
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(GAME);
  await page.waitForSelector('#btn-play', { timeout: 15000 });
  await page.click('#btn-play');
  await page.click('#mode-standard');
  await page.waitForFunction(() => !!window.__BM && window.__BM.state().wave === 1, null, { timeout: 15000 });
  await page.evaluate(() => window.__BM.god(true));

  // 1. PlayStation / DirectInput layout, triggers reading 0 until first pulled: lx ly rx L2 R2 ry.
  await setPad(page, 'Fake PS DirectInput (triggers at 0)', [0, 0, 0, 0, 0, 0]);
  await wait(200);
  let up = await push(page, 5, -1);
  let down = await push(page, 5, 1);
  let right = await push(page, 2, 1);
  check('PlayStation-style pad, untouched triggers: right stick aims UP', up.y < -0.9, JSON.stringify(up));
  check('playing on a pad switches the HUD to controller button icons', await page.evaluate(() => document.body.classList.contains('padmode') && getComputedStyle(document.querySelector('.slot .key .pad-ic')).display !== 'none'));
  check('...DOWN', down.y > 0.9, JSON.stringify(down));
  check('...RIGHT', right.x > 0.9, JSON.stringify(right));
  // Pull both triggers once: they rest at -1 from then on (how Chrome reports them).
  await axis(page, 3, 1); await axis(page, 4, 1); await wait(150);
  await axis(page, 3, -1); await axis(page, 4, -1); await wait(400);
  up = await push(page, 5, -1);
  check('...still aims UP after the triggers have been pulled', up.y < -0.9, JSON.stringify(up));

  // 2. Xbox in Firefox (XInput): lx ly L2 rx ry R2, triggers resting at -1.
  await setPad(page, 'Fake XInput Firefox', [0, 0, -1, 0, 0, -1]);
  await wait(200);
  up = await push(page, 4, -1);
  const left = await push(page, 3, -1);
  check('Xbox-in-Firefox layout: UP and LEFT both work', up.y < -0.9 && left.x < -0.9, JSON.stringify({ up, left }));

  // 3. Generic pad: sticks on 2/3, two extra axes, a hat. The first guess may be wrong; moving the stick fixes it.
  await setPad(page, 'Fake Generic HID', [0, 0, 0, 0, 0, 0, 1.2857]);
  await wait(200);
  for (const [i, v] of [[2, 1], [2, -1], [3, 1], [3, -1]]) await push(page, i, v);
  await wait(600); // the stick rests a moment, as it always does in play
  up = await push(page, 3, -1);
  check('generic pad: after a quick wiggle the right stick is learned and UP works', up.y < -0.9, JSON.stringify(up));

  // 4. Standard mapping (the normal case) still uses axes 2/3.
  await setPad(page, 'Fake Standard Pad', [0, 0, 0, 0], 'standard');
  await wait(200);
  up = await push(page, 3, -1);
  check('standard-layout pad: UP works', up.y < -0.9, JSON.stringify(up));

  // 5. CONTROLLER SETUP for a pad nothing could guess: right stick on axes 4 (X) and 1?.. no: 6 (Y, reversed).
  await setPad(page, 'Fake Weird Pad', [0, 0, -1, -1, 0, 0, 0]);
  await page.evaluate(() => window.__BM && window.__BM.quit && window.__BM.quit());
  await page.goto(GAME);
  await page.waitForSelector('#btn-play', { timeout: 15000 });
  await setPad(page, 'Fake Weird Pad', [0, 0, -1, -1, 0, 0, 0]);
  await page.click('text=OPTIONS');
  await page.click('#btn-controller');
  await page.waitForSelector('#pad-setup');
  await page.waitForFunction(() => document.querySelector('#pad-setup')?.textContent?.includes('FAKE WEIRD PAD'), null, { timeout: 5000 }).catch(() => {});
  const setupText = await page.textContent('#pad-setup');
  check('Options has CONTROLLER SETUP showing the controller', setupText.includes('FAKE WEIRD PAD'), setupText.slice(0, 160));
  await page.click('#btn-pad-setup');
  await wait(150);
  await axis(page, 6, 1); // this pad's "up" reads positive
  await wait(500);
  await axis(page, 6, 0);
  await wait(200);
  await axis(page, 4, 1);
  await wait(500);
  await axis(page, 4, 0);
  await wait(200);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('battle-mage.pads') || '{}')['Fake Weird Pad']);
  check('setup records the stick: X = axis 4, Y = axis 6 reversed', saved && saved.rx === 4 && saved.ry === 6 && saved.iy === true && saved.ix === false, JSON.stringify(saved));
  check('...and says ALL SET', (await page.textContent('#pad-prompt')).includes('ALL SET'));
  await axis(page, 6, 1);
  await wait(150);
  const rot = await page.evaluate(() => getComputedStyle(document.querySelector('.pad-arrow')).transform);
  await axis(page, 6, 0);
  const m = rot.match(/matrix\(([^,]+),\s*([^,]+)/);
  const deg = m ? (Math.atan2(Number(m[2]), Number(m[1])) * 180) / Math.PI : NaN;
  check('the test arrow points UP when the stick is pushed up', Math.abs(deg + 90) < 2, `${Math.round(deg)} deg`);
  await page.screenshot({ path: new URL('./out/controller-setup.png', import.meta.url).pathname });
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelectorAll('.modal .close').forEach((b) => b.click()));
  await page.click('#btn-play');
  await page.click('#mode-standard');
  await page.waitForFunction(() => !!window.__BM && window.__BM.state().wave === 1, null, { timeout: 15000 });
  up = await push(page, 6, 1);
  check('in game, that pad now aims UP with its setup', up.y < -0.9, JSON.stringify(up));

  // 6. Mac-style pad: LB/RB numbered 6/7 (where the standard layout has the triggers). Teach the buttons, then LB unleashes.
  await page.evaluate(() => window.__BM.quit && window.__BM.quit());
  await page.goto(GAME);
  await page.waitForSelector('#btn-play', { timeout: 15000 });
  await setPad(page, 'Fake Mac Xbox Pad', [0, 0, 0, 0, 0, 0]);
  await page.evaluate(() => { for (let i = 0; i < 17; i++) window.__pad.buttons[i] = { pressed: false, value: 0, touched: false }; });
  await page.click('text=OPTIONS');
  await page.click('#btn-controller');
  await page.waitForSelector('#btn-pad-buttons');
  await page.click('#btn-pad-buttons');
  const tap = (i) => page.evaluate(async (i) => { window.__pad.buttons[i] = { pressed: true, value: 1, touched: true }; await new Promise((r) => setTimeout(r, 160)); window.__pad.buttons[i] = { pressed: false, value: 0, touched: false }; await new Promise((r) => setTimeout(r, 160)); }, i);
  for (const i of [0, 1, 3, 4, 6, 7, 8, 9, 11]) await tap(i); // A B X Y LB RB LT RT START
  await page.waitForFunction(() => document.querySelector('#pad-btn-prompt')?.textContent?.includes('SAVED'), null, { timeout: 5000 }).catch(() => {});
  const savedBtns = await page.evaluate(() => JSON.parse(localStorage.getItem('battle-mage.padButtons') || '{}')['Fake Mac Xbox Pad']);
  check('SET UP BUTTONS saves the taught layout (LB = 6, RB = 7)', savedBtns?.lb === 6 && savedBtns?.rb === 7 && savedBtns?.a === 0, JSON.stringify(savedBtns));
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelectorAll('.modal .close').forEach((b) => b.click()));
  await page.click('#btn-play');
  await page.click('#mode-standard');
  await page.waitForFunction(() => !!window.__BM && window.__BM.state().wave === 1, null, { timeout: 15000 });
  await page.evaluate(() => { window.__BM.god(true); window.__BM.panic(); });
  await wait(200);
  await tap(6);
  await wait(300);
  check('...and that pad\'s LB now UNLEASHES', await page.evaluate(() => window.__BM.state().panicActive));
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
} catch (e) {
  check('exception', false, String(e?.message ?? e).slice(0, 300));
} finally {
  server.kill();
}
console.log(results.join('\n'));
console.log(failures ? `\n${failures} FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failures ? 1 : 0);
