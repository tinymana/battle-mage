/**
 * Online co-op playtest over a same-browser channel (?net=local): two tabs, one hosts and one joins through the
 * invite link. Checks the lobby, snapshot streaming, guest movement and firing reaching the host, and down/revive.
 *
 *   npm run build && node tests/e2e/coop.mjs
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const PORT = 4188;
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
  const errors = [];
  const A = await ctx.newPage();
  A.on('pageerror', (e) => errors.push(`host: ${e.message}`));
  await A.goto(`http://localhost:${PORT}/?debug=1&rs=2&net=local`);
  await A.waitForSelector('#btn-coop', { timeout: 15000 });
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

  await B.bringToFront();
  const x0 = hs.heroes[0].x;
  await B.keyboard.down('d');
  await wait(900);
  await B.keyboard.up('d');
  const moved = await waitFor(A, (x) => window.__BM.state().coop.heroes[0].x > x + 30, x0, 4000);
  check('guest movement shows up in the host game', moved, `${x0} -> ${(await A.evaluate(() => window.__BM.state().coop.heroes[0].x))}`);
  await B.keyboard.down('ArrowUp');
  const fired = await waitFor(A, () => window.__BM.state().projectiles > 0, null, 4000);
  await B.keyboard.up('ArrowUp');
  check('the guest\'s arrows are fired in the host game', fired);

  // Hero special: the Ranger's Arrow Volley (Q) fires a ring of 12 arrows in the host's game.
  await wait(400);
  await B.keyboard.press('q');
  const volley = await waitFor(A, () => window.__BM.state().projectiles >= 10, null, 3000);
  check('the guest\'s special (Arrow Volley) fires in the host game', volley, `${await A.evaluate(() => window.__BM.state().projectiles)} arrows`);
  const statics = await waitFor(B, () => window.__BMG.state().statics > 0, null, 3000);
  check('the guest sees the arena props mirrored from the host', statics, String(await B.evaluate(() => window.__BMG.state().statics)));

  // Down + revive: no lives left, the ranger drops, the host stands over her.
  await A.evaluate(() => window.__BM.coopHurt(0, 999));
  const down = await waitFor(A, () => window.__BM.state().coop.heroes[0].down, null, 2000);
  const guestDown = await waitFor(B, () => window.__BMG.state().down, null, 3000);
  check('with no lives left a hero goes DOWN (host and guest agree)', down && guestDown);
  await A.bringToFront();
  const r = await A.evaluate(() => window.__BM.state().coop.heroes[0]);
  await A.evaluate(({ x, y }) => window.__BM.tp(x, y), r);
  const revived = await waitFor(A, () => !window.__BM.state().coop.heroes[0].down, null, 12000);
  check('standing over a downed teammate revives them', revived);
  await A.bringToFront();
  await A.evaluate(() => window.__BM.scene.setPaused(true));
  const notice = await waitFor(B, () => document.querySelector('#coop-notice')?.textContent === 'HOST PAUSED', null, 3000);
  check('pausing the host shows HOST PAUSED on the guest', notice);
  await A.evaluate(() => window.__BM.scene.setPaused(false));
  const gone = await waitFor(B, () => !document.querySelector('#coop-notice'), null, 3000);
  check('...and it clears when the host resumes', gone);
  await B.screenshot({ path: new URL('./out/coop-guest.png', import.meta.url).pathname });
  await A.screenshot({ path: new URL('./out/coop-host.png', import.meta.url).pathname });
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
