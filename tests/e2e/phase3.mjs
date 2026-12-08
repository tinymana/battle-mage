/**
 * Phase 3 playtest: hero picker + buying a hero, Wizard Tower upgrades, a hero run (signature bolt, passive stats),
 * a natural achievement (First Blood) with its toast, a spell fusion, and old saves getting credit on load.
 *
 *   npm run build && node tests/e2e/phase3.mjs
 */
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const PORT = 4189;
const GAME = `http://localhost:${PORT}/?debug=1&rs=2`;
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
const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('battle-mage.save') || '{}'));
const seed = (page, data) => page.evaluate((d) => localStorage.setItem('battle-mage.save', JSON.stringify({ version: 1, ...d })), data);

try {
  await wait(1500);
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 640 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(GAME);
  await page.waitForSelector('#btn-play', { timeout: 15000 });
  await seed(page, { career: { essence: 2000 }, wizardName: 'TESTER' });
  await page.reload();
  await page.waitForSelector('#btn-play', { timeout: 15000 });

  // ── Wizard Tower ──
  await page.click('text=WIZARD TOWER');
  await page.waitForSelector('#tower .tabs');
  check('the Tower opens on the heroes tab with all five heroes', (await page.locator('#tower .hero-tile').count()) === 5);
  await page.click('#tower [data-tab=upgrades]');
  await page.click('#tower [data-perk=vitality] button');
  let sv = await save(page);
  check('buying Vitality spends 40 essence and records the rank', sv.perks?.vitality === 1 && sv.career.essence === 1960 + (sv.achievements.includes('tower') ? 20 : 0), JSON.stringify({ perks: sv.perks, ess: sv.career.essence }));
  check('the first upgrade earns the "Investing" achievement', sv.achievements?.includes('tower'));
  await page.click('#tower [data-tab=achievements]');
  check('the achievements tab lists every achievement', (await page.locator('#tower .ach-row').count()) >= 30);
  await page.click('#tower [data-tab=spellbook]');
  check('the spellbook shows 8 undiscovered fusions', (await page.locator('#tower .fusion').count()) === 8 && (await page.locator('#tower .fusion.found').count()) === 0);
  await page.click('#tower [data-tab=posters]');
  check('the posters tab shows all 35 posters, the early ones locked', (await page.locator('#tower .poster-card').count()) === 35 && (await page.locator('#tower [data-poster=starfall].locked').count()) === 1);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('battle-mage.save')); s.achievements.push('goblin_king'); localStorage.setItem('battle-mage.save', JSON.stringify(s)); });
  await page.reload();
  await page.waitForSelector('#btn-play', { timeout: 15000 });
  await page.click('text=WIZARD TOWER');
  await page.click('#tower [data-tab=posters]');
  await page.click('#tower [data-poster=starfall]');
  await page.waitForSelector('.poster-view img', { state: 'visible', timeout: 8000 }).catch(() => {});
  const viewOpen = await page.locator('.poster-view').isVisible();
  await page.click('.poster-view');
  check('beating the Goblin King unlocks the Starfall poster, which opens full size and closes on tap', viewOpen && (await page.locator('.poster-view').count()) === 0 && (await page.locator('#tower [data-poster=starfall].got').count()) === 1);
  await page.click('#tower .close');

  // ── hero picker ──
  await page.click('#btn-play');
  await page.waitForSelector('#modes .hero-tile');
  check('the hero picker shows 4 locked heroes', (await page.locator('#modes .hero-tile.locked').count()) === 4);
  await page.click('#modes [data-buy=wizard]');
  await page.waitForSelector('#modes .hero-tile.sel[data-hero=wizard]', { timeout: 3000 });
  sv = await save(page);
  check('buying the Wizard unlocks and selects them', sv.heroes?.includes('wizard') && sv.hero === 'wizard');
  const toast = await page.waitForSelector('#ach-toasts .ach-toast', { timeout: 3000 }).then(() => true, () => false);
  check('unlocking a hero pops the "New Recruit" toast', toast && (await page.textContent('#ach-toasts')).includes('NEW RECRUIT'));
  await page.click('#mode-standard');
  await waitFor(page, () => !!window.__BM && window.__BM.state().wave === 1);
  const st = await page.evaluate(() => window.__BM.state());
  check('the run starts as the Wizard with Arcane Barrage', st.cls === 'wizard' && st.slots.primary === 'arcane_barrage', `${st.cls} ${st.slots.primary}`);
  check('hero passive + Vitality apply: 100 - 15 + 6 = 91 max health', st.maxHp === 91, String(st.maxHp));
  const hdHero = await waitFor(page, () => window.__BM.state().hd.player === 'hd_hero_wizard', null, 15000);
  check('the Wizard is drawn with the hero art', hdHero, (await page.evaluate(() => window.__BM.state().hd.player)));

  // ── dodge + hit poses (columns 2 and 3 of the hero atlas) ──
  const col = () => page.evaluate(() => window.__BM.state().hd.playerFrame % 4);
  await page.keyboard.down('d');
  await page.keyboard.press('Space');
  let dodgeSeen = false;
  for (let i = 0; i < 12 && !dodgeSeen; i++) { dodgeSeen = (await col()) === 2; await wait(25); }
  await page.keyboard.up('d');
  check('dashing shows the hero dodge frame', dodgeSeen);
  await wait(900);
  await page.evaluate(() => window.__BM.hurt(1));
  let hitSeen = false;
  for (let i = 0; i < 12 && !hitSeen; i++) { hitSeen = (await col()) === 3; await wait(25); }
  check('taking a hit shows the hero hit frame', hitSeen);
  await page.reload();
  await page.waitForSelector('#btn-play', { timeout: 15000 });
  await page.click('#btn-play');
  await page.click('#mode-standard');
  await waitFor(page, () => !!window.__BM && window.__BM.state().wave === 1 && window.__BM.state().hd.player === 'hd_hero_wizard', null, 15000);

  // ── a real achievement, no cheats ──
  await page.keyboard.down('ArrowRight');
  const fan = await waitFor(page, () => window.__BM.state().projectiles >= 3, null, 3000);
  check('Arcane Barrage fires a fan of missiles', fan);
  const rows = await page.evaluate(() => window.__BM.state().boltRows);
  check('...drawn with the new painted crystal bolts (row 8)', rows.includes(8), JSON.stringify(rows));
  const killed = await waitFor(page, () => window.__BM.state().kills >= 1, null, 30000);
  await page.keyboard.up('ArrowRight');
  const earned = await waitFor(page, () => window.__BM.state().awards.includes('first_blood'), null, 4000);
  check('the first kill earns First Blood in the run', killed && earned, JSON.stringify(await page.evaluate(() => ({ k: window.__BM.state().kills, a: window.__BM.state().awards, c: window.__BM.state().cheated }))));
  check('...with a toast', (await page.textContent('#ach-toasts')).includes('FIRST BLOOD'));
  sv = await save(page);
  check('...saved, with its essence', sv.achievements.includes('first_blood'));

  // ── spell fusion ──
  await page.evaluate(() => { window.__BM.grant('fireball'); window.__BM.grant('lightning_bolt'); });
  const id = await page.evaluate(() => { const s = window.__BM.state(); return window.__BM.spawnAt('troll', s.x + 70, s.y); });
  await page.waitForTimeout(400);
  await page.evaluate((i) => window.__BM.hitEl(i, 'fire'), id);
  const before = (await page.evaluate(() => window.__BM.state())).fusionsFired;
  await page.evaluate((i) => window.__BM.hitEl(i, 'lightning'), id);
  const after = (await page.evaluate(() => window.__BM.state())).fusionsFired;
  check('fire then lightning on the same enemy sets off Plasma Storm', before === 0 && after === 1, `${before} -> ${after}`);
  await page.evaluate((i) => window.__BM.hitEl(i, 'lightning'), id);
  check('the mark is used up (no second fusion from the same mark)', (await page.evaluate(() => window.__BM.state())).fusionsFired === 1);
  await page.screenshot({ path: new URL('./out/phase3-run.png', import.meta.url).pathname });

  // ── old saves get credit ──
  const p2 = await ctx.newPage();
  p2.on('pageerror', (e) => errors.push(e.message));
  await p2.goto(GAME);
  await p2.waitForSelector('#btn-play', { timeout: 15000 });
  await seed(p2, { bestiary: { black_knight: { seen: 2, killed: 1 }, grand_witch: { seen: 2, killed: 1 } }, records: { standard: { bestWave: 24 } }, career: { kills: 2400, essence: 0 } });
  await p2.reload();
  const welcome = await p2.waitForSelector('#ach-toasts .ach-toast', { timeout: 6000 }).then(() => true, () => false);
  const s2 = await save(p2);
  check('an old save is credited on load: heroes + essence + a welcome toast', welcome && s2.heroes.includes('knight') && s2.heroes.includes('wizard') && s2.career.essence >= 250, JSON.stringify({ heroes: s2.heroes, ess: s2.career?.essence }));
  await p2.screenshot({ path: new URL('./out/phase3-welcome.png', import.meta.url).pathname });
  await p2.click('#btn-play');
  await p2.waitForSelector('#modes .hero-tile');
  await p2.screenshot({ path: new URL('./out/phase3-picker.png', import.meta.url).pathname });
  await p2.click('#mode-standard');
  await waitFor(p2, () => !!window.__BM && window.__BM.state().wave === 1 && window.__BM.state().hd.player === 'hd_wizard', null, 15000);
  await p2.keyboard.down('d');
  await p2.keyboard.press('Space');
  let mageDodge = false;
  for (let i = 0; i < 12 && !mageDodge; i++) { mageDodge = await p2.evaluate(() => window.__BM.state().hd.player === 'hd_mage_action' && window.__BM.state().hd.playerFrame % 2 === 1); await wait(25); }
  await p2.keyboard.up('d');
  check('the Battle Mage dashes with his new dodge art', mageDodge);
  await wait(500);
  check('...and goes back to his normal sprite after', (await p2.evaluate(() => window.__BM.state().hd.player)) === 'hd_wizard');
  // ── Graphics quality (no ?rs= pin): PERFORMANCE draws at 2x and new runs keep the camera matched ──
  const p3 = await ctx.newPage();
  p3.on('pageerror', (e) => errors.push(e.message));
  await p3.goto(`http://localhost:${PORT}/?debug=1`);
  await p3.waitForSelector('#btn-play', { timeout: 15000 });
  await p3.click('text=OPTIONS');
  await p3.selectOption('#opt-graphics', 'performance');
  const cw = await p3.evaluate(() => document.querySelector('canvas').width);
  check('Options > GRAPHICS: PERFORMANCE drops the canvas to 2x (960 px)', cw === 960, String(cw));
  await p3.evaluate(() => document.querySelectorAll('.modal .close').forEach((b) => b.click()));
  await p3.click('#btn-play');
  await p3.click('#mode-standard');
  await waitFor(p3, () => !!window.__BM && window.__BM.state().wave === 1, null, 15000);
  const zoom = await p3.evaluate(() => window.__BM.scene.cameras.main.zoom);
  check('...and a new run uses the matching 2x camera (whole arena visible)', zoom === 2, String(zoom));
  const saved = await p3.evaluate(() => JSON.parse(localStorage.getItem('battle-mage.save')).settings.graphics);
  check('...saved as the graphics setting', saved === 'performance', saved);
  await p3.close();

  // ── start screen ──
  const p4 = await ctx.newPage();
  p4.on('pageerror', (e) => errors.push(e.message));
  await p4.goto(`${GAME}&title=1`);
  await p4.waitForSelector('#menu .press-start', { timeout: 15000 });
  const t0 = await p4.evaluate(() => ({ title: document.querySelector('#menu').classList.contains('title-mode'), press: getComputedStyle(document.querySelector('#menu .press-start')).display !== 'none', colHidden: getComputedStyle(document.querySelector('#menu .menu-col')).pointerEvents === 'none' }));
  check('the game opens on a start screen (PRESS START, menu hidden)', t0.title && t0.press && t0.colHidden, JSON.stringify(t0));
  // Tap where PLAY will appear: it should open the menu, not start a run.
  const pb = await p4.locator('#btn-play').boundingBox();
  await p4.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await p4.waitForTimeout(600);
  const t1 = await p4.evaluate(() => ({ title: document.querySelector('#menu').classList.contains('title-mode'), modes: !!document.querySelector('#mode-standard'), bgPos: document.querySelector('#menu .bg').style.backgroundPosition }));
  check('a tap opens the menu without pressing the button under it', !t1.title && !t1.modes, JSON.stringify(t1));
  check('...and the key art shifts so the logo clears the menu', /px/.test(t1.bgPos), t1.bgPos);
  await p4.close();

  // ── short landscape phone (iPhone in Safari): the co-op panel scrolls to JOIN with a finger ──
  const mctx = await browser.newContext({ viewport: { width: 750, height: 340 }, hasTouch: true, isMobile: true });
  const p5 = await mctx.newPage();
  p5.on('pageerror', (e) => errors.push(e.message));
  await p5.goto(GAME);
  await p5.waitForSelector('#btn-coop', { timeout: 15000 });
  await p5.evaluate(() => document.querySelector('#btn-coop').click());
  await p5.waitForSelector('#btn-join');
  const cdp = await mctx.newCDPSession(p5);
  const at = await p5.evaluate(() => { const r = document.querySelector('#btn-join').closest('.modal').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height * 0.6) }; });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...at, id: 1 }] });
  for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x, y: at.y - i * 18, id: 1 }] }); await p5.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p5.waitForTimeout(600);
  const jb = await p5.evaluate(() => { const r = document.querySelector('#btn-join').getBoundingClientRect(); return { bottom: r.bottom, vh: innerHeight, top: document.querySelector('#btn-join').closest('.modal').scrollTop }; });
  check('on a short phone screen, swiping the co-op panel brings JOIN GAME into view', jb.top > 0 && jb.bottom <= jb.vh, JSON.stringify(jb));
  await mctx.close();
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
