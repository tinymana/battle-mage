/**
 * End-to-end playtest in headless Chrome (desktop + iPhone-sized touch).
 * Builds must exist (npm run build). Starts `vite preview`, drives the real
 * game through its UI and real input events, and asserts on game state via
 * the ?debug=1 hooks. Screenshots land in tests/e2e/out/.
 *
 *   npm run build && npm run test:e2e
 *   CHROME_PATH=/path/to/chrome npm run test:e2e
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const PORT = 4179;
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
    await wait(100);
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

  // ───────────── MOBILE (iPhone 14 landscape, touch) ─────────────
  {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(GAME_URL);
    await page.waitForSelector('#btn-play', { timeout: 15000 });
    await page.screenshot({ path: `${OUT}mobile-menu.png` });
    await page.tap('#btn-play');
    await page.tap('#mode-standard');
    check('mobile: game starts', await waitFor(page, () => !!window.__BM && window.__BM.state().wave === 1));
    check('mobile: touch controls visible', await page.isVisible('#touch .tbtn.dash') && !(await page.getAttribute('#touch', 'class'))?.includes('hidden'));
    await page.evaluate(() => window.__BM.god(true));
    const before = await state(page);
    const cdp = await ctx.newCDPSession(page);
    const pts = (a) => a.map(([x, y, id]) => ({ x, y, id }));
    // Left thumb drags right+down (move), right thumb drags up-left (aim) — simultaneously.
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts([[150, 280, 1], [620, 240, 2]]) });
    for (let i = 1; i <= 25; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts([[150 + Math.min(55, i * 4), 280 + Math.min(20, i * 2), 1], [620 - Math.min(45, i * 4), 240 - Math.min(35, i * 3), 2]]) });
      await wait(40);
    }
    const mid = await state(page);
    await page.screenshot({ path: `${OUT}mobile-twinstick.png` });
    check('mobile: left stick moves the wizard', mid.x > before.x + 15, `x ${before.x.toFixed(0)} -> ${mid.x.toFixed(0)}`);
    check('mobile: right stick aims independently (up-left while moving right)', mid.aimX < -0.3 && mid.aimY < -0.2, `aim ${mid.aimX.toFixed(2)},${mid.aimY.toFixed(2)}`);
    check('mobile: right stick auto-fires', mid.projectiles > 0, `${mid.projectiles} projectiles`);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait(300);
    const released = await state(page);
    await wait(300);
    const still = await state(page);
    check('mobile: releasing the stick stops movement', Math.abs(still.x - released.x) < 3, `${released.x.toFixed(1)} -> ${still.x.toFixed(1)}`);
    // Dash button.
    const preDash = await state(page);
    await page.tap('.tbtn.dash');
    await wait(250);
    const postDash = await state(page);
    check('mobile: dash button dashes', Math.hypot(postDash.x - preDash.x, postDash.y - preDash.y) > 30, `moved ${Math.hypot(postDash.x - preDash.x, postDash.y - preDash.y).toFixed(0)}px`);
    // Level up + skill through the HUD badge.
    await page.evaluate(() => window.__BM.xp(60));
    await wait(200);
    const lv = await state(page);
    check('mobile: XP levels up and grants skill points', lv.level >= 3 && lv.points >= 2, `level ${lv.level}, points ${lv.points}`);
    await page.waitForSelector('.skill-badge:not(.hidden)');
    await page.tap('.skill-badge');
    await page.waitForSelector('#skills:not(.hidden)');
    await page.tap('#skills .sk-tab:nth-child(2)');
    await page.tap('[data-node="ice_shards"]');
    await page.screenshot({ path: `${OUT}mobile-skilltree.png` });
    await page.tap('#skills .sk-detail .px-btn.primary');
    await page.tap('#skills .close');
    const learned = await state(page);
    check('mobile: learning Ice Shards equips it as primary', learned.slots.primary === 'ice_shards', learned.slots.primary);
    check('mobile: closing the skill tree resumes play', !learned.paused);
    check('mobile: no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ───────────── DESKTOP (keyboard + mouse) ─────────────
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(GAME_URL);
    await page.waitForSelector('#btn-play');
    await page.click('#btn-play');
    await page.click('#mode-standard');
    await waitFor(page, () => !!window.__BM && window.__BM.state().wave === 1);
    await page.evaluate(() => window.__BM.god(true));
    // WASD movement.
    const a = await state(page);
    await page.keyboard.down('KeyD');
    await page.keyboard.down('KeyS');
    await wait(450);
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyS');
    const b = await state(page);
    check('desktop: WASD moves diagonally', b.x > a.x + 15 && b.y > a.y + 10, `(${a.x.toFixed(0)},${a.y.toFixed(0)}) -> (${b.x.toFixed(0)},${b.y.toFixed(0)})`);
    // Robotron arrow-key firing (8-way).
    await page.keyboard.down('ArrowUp');
    await page.keyboard.down('ArrowLeft');
    await wait(400);
    const c = await state(page);
    await page.keyboard.up('ArrowUp');
    await page.keyboard.up('ArrowLeft');
    check('desktop: arrow keys fire in 8 directions', c.projectiles > 0 && c.aimX < -0.6 && c.aimY < -0.6, `aim ${c.aimX.toFixed(2)},${c.aimY.toFixed(2)}`);
    // Mouse aim + hold to fire.
    const box = await page.locator('#game-root canvas').boundingBox();
    await page.mouse.move(box.x + box.width * 0.95, box.y + box.height * 0.5);
    await page.mouse.down();
    await wait(350);
    const d = await state(page);
    await page.mouse.up();
    check('desktop: mouse aims and LMB fires', d.aimX > 0.8 && d.projectiles > 0, `aim ${d.aimX.toFixed(2)}`);
    // Collision: enemy contact damages the player (god mode off).
    await page.evaluate(() => window.__BM.god(false));
    const hp0 = (await state(page)).hp;
    await page.evaluate(() => { const b = window.__BM; b.spawn('orc', 6); });
    const hurt = await waitFor(page, (h) => window.__BM.state().hp < h, hp0, 12000);
    check('desktop: enemies collide with and damage the wizard', hurt);
    // Wave completion → recovery → next wave.
    await page.evaluate(() => window.__BM.god(true));
    await page.evaluate(() => window.__BM.killAll());
    const toRecovery = await waitFor(page, () => { window.__BM.killAll(); return window.__BM.state().phase === 'recovery'; }, null, 30000);
    check('desktop: wave completes when required enemies are defeated', toRecovery);
    await page.screenshot({ path: `${OUT}desktop-recovery.png` });
    await page.click('#btn-ready');
    check('desktop: READY starts the next wave', await waitFor(page, () => window.__BM.state().wave === 2 && window.__BM.state().phase === 'active'));
    // Pause with Escape.
    await page.keyboard.press('Escape');
    check('desktop: ESC pauses', await waitFor(page, () => window.__BM.state().paused));
    await page.click('#btn-resume');
    check('desktop: resume works', await waitFor(page, () => !window.__BM.state().paused));
    // Boss wave.
    await page.evaluate(() => window.__BM.skipTo(5));
    check('desktop: wave 5 spawns the Goblin King', await waitFor(page, () => window.__BM.state().boss === 'goblin_king', null, 8000));
    await wait(2500);
    await page.screenshot({ path: `${OUT}desktop-boss.png` });
    // Death → game over → restart.
    const livesBefore = (await state(page)).lives;
    await page.evaluate(() => { window.__BM.god(false); window.__BM.hurt(99999); });
    await wait(300);
    const revived = await state(page);
    check('desktop: a spare life revives you (Robotron extra lives)', livesBefore === 1 && revived.alive && revived.lives === 0 && revived.hp > 0, `lives ${livesBefore} -> ${revived.lives}`);
    await page.evaluate(() => window.__BM.hurt(99999));
    await page.waitForSelector('#gameover', { timeout: 10000 });
    await page.screenshot({ path: `${OUT}desktop-gameover.png` });
    check('desktop: death shows the game over screen', await page.isVisible('#gameover'));
    await page.click('#btn-again');
    check('desktop: PLAY AGAIN restarts at wave 1 with full health', await waitFor(page, () => { const s = window.__BM.state(); return s.wave === 1 && s.alive && s.score === 0; }));
    check('desktop: no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ───────────── SAVE PERSISTENCE (real, non-debug run) ─────────────
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    await page.goto(`http://localhost:${PORT}/`);
    await page.waitForSelector('#menu.title-mode', { timeout: 15000 });
    await page.keyboard.press('Enter'); // past the start screen
    await page.waitForTimeout(500);
    await page.click('#btn-play');
    await page.click('#mode-standard');
    // A first-time player sees the intro cutscene first.
    await page.waitForSelector('#cutscene', { timeout: 5000 });
    check('story: the intro cutscene plays before the first run', true);
    await page.click('.cs-skip');
    await waitFor(page, () => !!window.__BM && window.__BM.state().wave === 1);
    // Fight for a few seconds holding fire, then die for real (no cheats used, so records save).
    await page.keyboard.down('ArrowRight');
    await wait(4000);
    await page.keyboard.up('ArrowRight');
    const score = (await state(page)).score;
    // Stand still until the horde wins (records only save for runs without debug cheats).
    await page.waitForSelector('#gameover', { timeout: 180000 });
    await page.reload();
    await page.waitForSelector('#menu.title-mode', { timeout: 15000 });
    await page.keyboard.press('Enter'); // past the start screen
    await page.waitForTimeout(500);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('battle-mage.save') ?? '{}'));
    check('save: intro marked watched', (saved.story ?? []).includes('intro'), JSON.stringify(saved.story));
    check('save: run recorded and survives reload', saved.version === 1 && saved.career.runs === 1 && saved.records.standard.bestScore >= score, `best ${saved.records?.standard?.bestScore}, runs ${saved.career?.runs}`);
    check('save: bestiary updated', (saved.bestiary?.goblin?.seen ?? 0) > 0);
    // Options persist.
    await page.click('text=OPTIONS');
    await page.locator('#options input[type=range]').first().evaluate((el) => { el.value = '0.2'; el.dispatchEvent(new Event('input')); });
    await page.reload();
    await page.waitForSelector('#btn-play');
    const music = await page.evaluate(() => JSON.parse(localStorage.getItem('battle-mage.save')).settings.music);
    check('save: options persist', Math.abs(music - 0.2) < 1e-6, String(music));
    await ctx.close();
  }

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
