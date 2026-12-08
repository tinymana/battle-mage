/**
 * Co-op with controllers: host and guest each play with a (fake) gamepad.
 *
 *   npm run build && node tests/e2e/coop_pad.mjs
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const PORT = 4191;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const results = [];
function check(name, ok, info = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? `  (${info})` : ''}`);
  if (!ok) failures++;
}
async function waitFor(page, fn, arg, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await page.evaluate(fn, arg)) return true;
    await wait(150);
  }
  return false;
}

try {
  await wait(1500);
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
  });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 640 } });
  // A fake standard-mapping pad in every tab (each tab drives its own window.__pad).
  await ctx.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false }));
    window.__pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', axes: [0, 0, 0, 0], buttons, mapping: 'standard' };
    navigator.getGamepads = () => [{ id: window.__pad.id, index: 0, connected: true, mapping: window.__pad.mapping, axes: window.__pad.axes, buttons: window.__pad.buttons, timestamp: performance.now() }];
  });
  const errors = [];
  const A = await ctx.newPage();
  A.on('pageerror', (e) => errors.push(`host: ${e.message}`));
  await A.goto(`http://localhost:${PORT}/?debug=1&rs=2&net=local`);
  await A.waitForSelector('#btn-coop', { timeout: 15000 });
  // Menu navigation with the pad: D-pad down moves the highlight, B closes a panel.
  const press = (page, i) => page.evaluate(async (i) => { window.__pad.buttons[i].pressed = true; await new Promise((r) => setTimeout(r, 90)); window.__pad.buttons[i].pressed = false; await new Promise((r) => setTimeout(r, 90)); }, i);
  await press(A, 13);
  const f1 = await A.evaluate(() => document.querySelector('.pad-focus')?.textContent ?? '');
  await press(A, 13);
  const f2 = await A.evaluate(() => document.querySelector('.pad-focus')?.textContent ?? '');
  check('PAD MENU: D-pad lights up a menu button, then moves the highlight down', !!f1 && !!f2 && f2 !== f1 && f2 !== 'PLAY', `${f1} -> ${f2}`);
  await A.evaluate(() => document.querySelector('#btn-coop').focus());
  await A.click('#btn-coop');
  await A.waitForSelector('#coop');
  await press(A, 1);
  check('PAD MENU: B closes the co-op panel', (await A.locator('#coop').count()) === 0);
  await A.click('#btn-coop');
  await A.fill('#coop .name-input >> nth=0', 'MERLIN');
  await A.click('#btn-host');
  await A.waitForSelector('#coop-pin', { timeout: 8000 });
  const pin = (await A.textContent('#coop-pin')).trim();
  check('hosting opens a room with a 4-digit PIN', /^\d{4}$/.test(pin), pin);

  const B = await ctx.newPage();
  B.on('pageerror', (e) => errors.push(`guest: ${e.message}`));
  await B.goto(`http://localhost:${PORT}/?join=${pin}&net=local&debug=1&rs=2`);
  await B.waitForSelector('#coop .pin-input', { timeout: 15000 });
  check('the invite link opens the join screen with the PIN filled in', (await B.inputValue('#coop .pin-input')) === pin);
  await B.fill('#coop .name-input >> nth=0', 'ROBIN');
  await B.click('.hero-card[data-hero=ranger]');
  await B.screenshot({ path: new URL('./out/coop-join.png', import.meta.url).pathname });
  await B.click('#btn-join');
  await B.waitForSelector('#coop-lobby', { timeout: 10000 });
  const lobbyOk = await waitFor(A, () => document.querySelector('#btn-coop-start')?.textContent?.includes('2 HEROES'));
  check('the host lobby shows both heroes', lobbyOk, await A.textContent('#btn-coop-start'));
  await A.click('#btn-coop-start');

  const streaming = await waitFor(B, () => (window.__BMG?.state().snaps ?? 0) > 2 && window.__BMG.state().enemies > 0, null, 10000);
  const gs = await B.evaluate(() => window.__BMG?.state());
  check('the guest receives the arena: snapshots, enemies, wave 1', streaming && gs.wave === 1, JSON.stringify({ snaps: gs?.snaps, enemies: gs?.enemies, wave: gs?.wave }));
  check('the guest sees the host hero', gs?.heroes?.length === 1);
  const hs = await A.evaluate(() => window.__BM.state().coop);
  check('the host has the guest as a Ranger in the arena', hs?.heroes?.[0]?.hero === 'ranger' && hs.heroes[0].name === 'ROBIN', JSON.stringify(hs?.heroes));

  const ax = (page, i, v) => page.evaluate(([i, v]) => { window.__pad.axes[i] = v; }, [i, v]);
  // Guest: left stick right moves the guest hero (seen in the host game).
  await B.bringToFront();
  const gx0 = (await A.evaluate(() => window.__BM.state().coop.heroes[0].x));
  await ax(B, 0, 1);
  await wait(900);
  await ax(B, 0, 0);
  const gMoved = await waitFor(A, (x) => window.__BM.state().coop.heroes[0].x > x + 30, gx0, 4000);
  check('GUEST: left stick moves the guest hero', gMoved, `${gx0} -> ${(await A.evaluate(() => window.__BM.state().coop.heroes[0].x))}`);
  const p0 = await A.evaluate(() => window.__BM.state().projectiles);
  await ax(B, 3, -1);
  const gFired = await waitFor(A, (p) => window.__BM.state().projectiles > p, p0, 4000);
  await ax(B, 3, 0);
  check('GUEST: right stick fires', gFired);
  // Host: left stick moves the host hero.
  await A.bringToFront();
  const hx0 = await A.evaluate(() => window.__BM.state().x);
  await ax(A, 0, -1);
  await wait(900);
  await ax(A, 0, 0);
  const hx1 = await A.evaluate(() => window.__BM.state().x);
  check('HOST: left stick moves the host hero', hx1 < hx0 - 20, `${hx0} -> ${hx1}`);
  const gsrc = await B.evaluate(() => window.__BMG?.state?.().source ?? null);
  console.log('guest input source:', gsrc);
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
} catch (e) {
  failures++;
  results.push(`FAIL  exception: ${e.message.split('\n')[0]}`);
}
server.kill();
console.log(results.join('\n'));
console.log(failures ? `\n${failures} FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failures ? 1 : 0);
