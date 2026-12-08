/**
 * Arcade systems playtest: livestock rescue (Robotron family bonus 1000→5000),
 * trampling + witch curses, Killer Instinct combo counter + combo breaker,
 * extra lives, party wave transitions, and twin-stick aim on a NON-standard
 * gamepad layout (right stick on axes 2/5, triggers on 3/4).
 *
 *   npm run build && node tests/e2e/arcade.mjs
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const PORT = 4185;
const GAME_URL = `http://localhost:${PORT}/?debug=1&rs=2`;
const OUT = new URL('./out/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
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
    await wait(120);
  }
  return false;
}
const state = (page) => page.evaluate(() => window.__BM.state());

try {
  await wait(1500);
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 640 } });
  // A fake DirectInput-style pad: LS 0/1, RS 2/5, L2/R2 on 3/4 resting at -1.
  await ctx.addInitScript(() => {
    const axes = [0, 0, 0, -1, -1, 0];
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0, touched: false }));
    window.__pad = { axes, buttons, mapping: '' };
    navigator.getGamepads = () => [{ id: 'Fake DirectInput Pad', index: 0, connected: true, mapping: window.__pad.mapping, axes: window.__pad.axes, buttons: window.__pad.buttons, timestamp: performance.now() }];
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(GAME_URL);
  await page.waitForSelector('#btn-play', { timeout: 15000 });
  await page.click('#btn-play');
  await page.click('#mode-standard');
  await waitFor(page, () => !!window.__BM && window.__BM.state().wave === 1);
  await page.evaluate(() => window.__BM.god(true));

  // ── Hi-res characters ──
  const hdOk = await waitFor(page, () => window.__BM.state().hd.player === 'hd_wizard', null, 15000);
  const hd = (await state(page)).hd;
  check('hi-res atlases stream in and replace the pixel wizard', hdOk, hd.player);
  check('the painted arena replaces the pixel floor', hd.arena === 'arenahd_goblin_forest', hd.arena);
  await page.evaluate(() => { for (const id of ['goblin', 'orc', 'skeleton', 'witch', 'knight']) window.__BM.spawnAt(id, 200 + Math.random() * 120, 80 + Math.random() * 80); });
  await page.waitForTimeout(600);
  const hd2 = (await state(page)).hd;
  check('enemies and livestock draw hi-res', hd2.enemies.length > 0 && hd2.enemies.every((k) => k.startsWith('hd_')) && hd2.animals.every((k) => k.startsWith('hd_')), JSON.stringify(hd2));
  await page.screenshot({ path: `${OUT}arcade-hd.png` });

  // ── Peek-a-boo HUD: pieces fade out when the hero walks under them ──
  await page.evaluate(() => window.__BM.tp(40, 46));
  const faded = await waitFor(page, () => Number(getComputedStyle(document.querySelector('.hud-tl')).opacity) < 0.35, null, 3000);
  await page.evaluate(() => window.__BM.tp(240, 130));
  const back = await waitFor(page, () => Number(getComputedStyle(document.querySelector('.hud-tl')).opacity) > 0.95, null, 3000);
  check('HUD peeks away when the hero is under it, and comes back', faded && back);

  // ── Soundtrack ──
  const ok = await waitFor(page, () => window.__BM.state().music.playing.includes('battle'), null, 8000);
  check('the battle track streams during a wave', ok, JSON.stringify((await state(page)).music));
  await page.evaluate(() => window.__BM.skipTo(5));
  const bossMusic = await waitFor(page, () => window.__BM.state().music.playing.includes('boss'), null, 8000);
  check('boss waves switch to the boss track', bossMusic, JSON.stringify((await state(page)).music));
  await page.evaluate(() => window.__BM.skipTo(100));
  const king = await waitFor(page, () => window.__BM.state().music.playing.includes('king'), null, 8000);
  check('wave 100 plays the Mad King theme', king, JSON.stringify((await state(page)).music));
  await page.evaluate(() => window.__BM.skipTo(1));
  await waitFor(page, () => window.__BM.state().animals.length > 0);

  // ── Herd + rescue bonus ──
  await waitFor(page, () => window.__BM.state().animals.length > 0);
  let s = await state(page);
  check('wave 1 puts cows and chickens on the field', s.herd >= 3 && s.animals.length === s.herd, s.animals.map((a) => a.kind).join(','));
  await page.screenshot({ path: `${OUT}arcade-herd.png` });
  const gains = [];
  for (let i = 0; i < 3; i++) {
    const before = (await state(page)).score;
    // Clear the field first so nothing tramples the animal before we reach it.
    await page.evaluate(() => window.__BM.killAll && window.__BM.killAll());
    const a = (await state(page)).animals[0];
    if (!a) break;
    await page.evaluate(({ x, y }) => window.__BM.tp(x, y), a);
    await waitFor(page, (n) => window.__BM.state().rescued >= n, i + 1, 3000);
    gains.push((await state(page)).score - before);
  }
  check('rescues pay 1000, 2000, 3000 (Robotron escalating bonus)', gains[0] >= 1000 && gains[0] < 1500 && gains[1] >= 2000 && gains[1] < 2500 && (gains[2] >= 3000 && gains[2] < 3500) || (s.herd === 3 && gains[2] >= 8000 && gains[2] < 8500), gains.join(' / ') + (s.herd === 3 ? ' (3rd = 3000 + 5000 farm saved)' : ''));

  // ── Brutes trample, witches curse ──
  await page.evaluate(() => window.__BM.skipTo(6));
  await waitFor(page, () => window.__BM.state().animals.length >= 2);
  await page.evaluate(() => window.__BM.tp(30, 30));
  s = await state(page);
  const cow = s.animals[0];
  await page.evaluate(({ x, y }) => window.__BM.spawnAt('orc', x + 2, y), cow);
  await waitFor(page, (n) => window.__BM.state().lost > n, s.lost, 3000);
  const afterOrc = await state(page);
  check('an orc tramples livestock', afterOrc.lost > s.lost, `lost ${afterOrc.lost}`);
  // Robotron rule: a plain goblin running into an animal hurts it (health bar), it doesn't just walk past.
  const victim = afterOrc.animals.find((x) => x.kind === 'cow') ?? afterOrc.animals[0];
  await page.evaluate(({ x, y }) => window.__BM.spawnAt('goblin', x + 3, y), victim);
  const hurt = await waitFor(page, (v) => window.__BM.state().animals.some((x) => x.kind === v.kind && x.hp < x.maxHp) || window.__BM.state().lost > v.lost, { kind: victim.kind, lost: afterOrc.lost }, 4000);
  const hs = await state(page);
  check('any enemy that runs into livestock hurts it', hurt, JSON.stringify(hs.animals.map((x) => `${x.kind} ${Math.round(x.hp)}/${x.maxHp}`)));
  await page.screenshot({ path: `${OUT}arcade-animal-hurt.png` });
  await page.evaluate(() => window.__BM.killAll());
  await waitFor(page, () => window.__BM.state().animals.length >= 1, null, 2000);
  const target = (await state(page)).animals[0];
  await page.evaluate(({ x, y }) => window.__BM.spawnAt('witch', x + 10, y), target);
  const cursed = await waitFor(page, (n) => window.__BM.state().lost > n, (await state(page)).lost, 4000);
  check('a witch hexes livestock into an imp', cursed);
  await page.screenshot({ path: `${OUT}arcade-witch.png` });

  // ── Wave clear party ──
  for (let i = 0; i < 40 && (await state(page)).phase !== 'recovery'; i++) {
    await page.evaluate(() => window.__BM.killAll());
    await wait(400);
  }
  check('wave clear: party banner + rescue tally', await page.isVisible('#banner.party') && (await page.textContent('#banner')).includes('CLEAR'), (await page.textContent('#banner')).trim());
  await wait(250);
  await page.screenshot({ path: `${OUT}arcade-party.png` });

  // ── Smash TV gore ──
  await page.evaluate(() => window.__BM.skipTo(3));
  await page.evaluate(() => { window.__BM.tp(240, 130); window.__BM.spawn('goblin', 30); window.__BM.spawn('orc', 6); });
  await wait(400);
  await page.evaluate(() => window.__BM.killAll());
  await wait(120);
  const g1 = (await state(page)).gore;
  await wait(1200);
  const g2 = (await state(page)).gore;
  await page.screenshot({ path: `${OUT}arcade-gore.png` });
  check('kills burst into gibs and blood that land as floor stains', g1.bits > 50 && g2.splats >= 30 && g2.drops > 50, `bits ${g1.bits} · splats ${g2.splats} · drops ${g2.drops}`);
  await page.click('#hud .hud-pause');
  await page.click('#pause .px-btn:has-text("OPTIONS")');
  await page.locator('#options label:has-text("BLOOD & GORE") input').uncheck();
  const g3 = (await state(page)).gore;
  check('Options: BLOOD & GORE off scrubs the floor', g3.splats === 0 && g3.drops === 0);
  await page.locator('#options label:has-text("BLOOD & GORE") input').check();
  await page.click('#options .close');
  await page.click('#btn-resume');

  // ── Combo counter (Killer Instinct) ──
  await page.evaluate(() => window.__BM.skipTo(7));
  await page.evaluate(() => window.__BM.tp(240, 130));
  await page.evaluate(() => { window.__BM.spawn('goblin', 45); });
  await wait(300);
  await page.evaluate(() => window.__BM.killAll());
  await wait(150);
  s = await state(page);
  check('combo counter climbs and names the tier', s.streak >= 40 && (await page.isVisible('#combo')) && (await page.textContent('#combo .combo-name')).length > 0, `${s.streak} hits · ${await page.textContent('#combo .combo-name')}`);
  check('KI combo announcement pops', await page.isVisible('#combo-pop'), await page.textContent('#combo-pop'));
  await page.screenshot({ path: `${OUT}arcade-combo.png` });
  await page.evaluate(() => { window.__BM.god(false); window.__BM.hurt(3); window.__BM.god(true); });
  await wait(100);
  check('getting hit: C-C-C-COMBO BREAKER', (await page.isVisible('#combo-pop.broken')) && (await state(page)).streak === 0, await page.textContent('#combo-pop'));
  await page.screenshot({ path: `${OUT}arcade-breaker.png` });

  // ── Extra lives ──
  s = await state(page);
  await page.evaluate((n) => window.__BM.addScore(n), s.nextLifeAt - s.score + 10);
  await wait(200);
  const s2 = await state(page);
  check('score milestone awards an extra life', s2.lives === s.lives + 1, `lives ${s.lives} -> ${s2.lives}`);

  // ── Gamepad: non-standard layout, full 360 aim ──
  await page.evaluate(() => window.__BM.killAll());
  const dirs = [[0, -1, 'up'], [0, 1, 'down'], [-1, 0, 'left'], [1, 0, 'right'], [0.7, -0.7, 'up-right'], [-0.7, 0.7, 'down-left']];
  const got = [];
  let allOk = true;
  for (const [x, y, name] of dirs) {
    await page.evaluate(({ x, y }) => { window.__pad.axes[2] = x; window.__pad.axes[5] = y; }, { x, y });
    await wait(200);
    const st = await state(page);
    const ok = Math.abs(st.aimX - x / Math.hypot(x, y)) < 0.15 && Math.abs(st.aimY - y / Math.hypot(x, y)) < 0.15;
    if (!ok) allOk = false;
    got.push(`${name}:${st.aimX.toFixed(2)},${st.aimY.toFixed(2)}`);
  }
  check('controller right stick aims 360° on a non-standard pad (axes 2/5)', allOk, got.join(' '));
  await page.evaluate(() => { window.__pad.axes[2] = 0; window.__pad.axes[5] = 0; window.__pad.mapping = 'standard'; window.__pad.axes.splice(0, 6, 0, 0, 0, 0); window.__pad.buttons[12].pressed = true; window.__pad.buttons[15].pressed = true; });
  await wait(200);
  const dp = await state(page);
  check('standard pad: D-pad fires 8-way (up-right)', dp.aimX > 0.6 && dp.aimY < -0.6, `${dp.aimX.toFixed(2)},${dp.aimY.toFixed(2)}`);
  check('score readout rolls up digit by digit with a high score line', (await page.locator('#hud .score .dg').count()) >= 7 && /^HI \d{7}/.test(await page.textContent('#hud .hi-score')), await page.textContent('#hud .hi-score'));
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
} catch (e) {
  failures++;
  results.push(`FAIL  exception: ${e.stack ?? e}`);
} finally {
  server.kill();
}
console.log(results.join('\n'));
console.log(failures ? `\n${failures} FAILED` : `\nALL ${results.length} CHECKS PASSED`);
process.exit(failures ? 1 : 0);
