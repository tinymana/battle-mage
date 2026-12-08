/** Website screenshots (manual): npm run build && node tests/perf/site_shots.mjs [only,names] */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const PORT = 4250;
const OUT = '/tmp/shots/site/';
mkdirSync(OUT, { recursive: true });
const ONLY = process.argv[2] ? new Set(process.argv[2].split(',')) : null;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(1500);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const SAVE = { version: 1, wizardName: 'MERLIN', story: ['intro', 'king', 'mothership', 'ending'], heroes: ['wizard', 'ranger', 'knight', 'necromancer'], career: { essence: 1840, kills: 52000, runs: 140, rescues: 900 }, settings: { showFps: false, graphics: 'high' }, spellbook: { fusions: ['plasma', 'steam', 'superconductor', 'hellfire', 'void_rift'], spellsLearned: ['fireball', 'ice_shards', 'lightning_bolt', 'chain_lightning', 'frost_nova', 'shadow_bolt', 'meteor_shower', 'thunderstorm'] }, achievements: ['first_blood', 'wave_5', 'goblin_king', 'witch_hunt', 'black_knight', 'centurion', 'massacre', 'combo_50', 'flawless', 'recruit', 'full_party', 'first_fusion', 'fusion_4', 'farmhand', 'shepherd', 'tower', 'unleashed', 'legendary'], perks: { vitality: 3, power: 2, insight: 2 } };

async function newPage(opts = {}, save = SAVE, rs = 4) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 720 }, ...opts });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('battle-mage.save')) localStorage.setItem('battle-mage.save', JSON.stringify(s)); }, save);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(`http://localhost:${PORT}/?debug=1&rs=${rs}`);
  await page.waitForSelector('#btn-play', { timeout: 20000 });
  await wait(1200);
  await page.evaluate(() => document.querySelectorAll('#ach-toasts').forEach((e) => e.remove()));
  return { ctx, page };
}
async function run(page, wave = 1, hero = 'battle_mage') {
  await page.evaluate((h) => { const s = JSON.parse(localStorage.getItem('battle-mage.save')); s.hero = h; localStorage.setItem('battle-mage.save', JSON.stringify(s)); }, hero);
  await page.reload();
  await page.waitForSelector('#btn-play');
  await page.click('#btn-play');
  await page.click('#mode-standard');
  await page.waitForFunction(() => window.__BM && window.__BM.state().wave >= 1 && window.__BM.state().hd.player.startsWith('hd_'), null, { timeout: 40000 });
  await page.evaluate((w) => { window.__BM.god(true); if (w > 1) window.__BM.skipTo(w); }, wave);
  await wait(800);
  await page.evaluate(() => document.querySelectorAll('#ach-toasts, .callout').forEach((e) => e.remove()));
}
const shot = (page, name) => page.screenshot({ path: `${OUT}${name}.png` });
const want = (n) => !ONLY || ONLY.has(n);

// 1. Horde in the Royal Courtyard.
if (want('horde')) {
  const { ctx, page } = await newPage();
  await run(page, 12);
  await page.evaluate(() => window.__BM.autopilot(true));
  await wait(9000);
  await shot(page, 'shot-horde');
  await ctx.close();
}
// 2. Carnage + combo.
if (want('carnage')) {
  const { ctx, page } = await newPage();
  await run(page, 14);
  await page.evaluate(() => { window.__BM.grant('chain_lightning'); window.__BM.grant('fireball'); window.__BM.autopilot(true); });
  await wait(7000);
  for (let i = 0; i < 3; i++) { await page.evaluate(() => window.__BM.killAll()); await wait(450); }
  await wait(250);
  await shot(page, 'shot-carnage');
  await ctx.close();
}
// 3. The farm: animals with health bars, a rescue.
if (want('farm')) {
  const { ctx, page } = await newPage();
  await run(page, 3);
  await page.evaluate(() => window.__BM.autopilot(true));
  await wait(6500);
  await shot(page, 'shot-combo');
  await ctx.close();
}
// 4. Archmage Unleashed.
if (want('panic')) {
  const { ctx, page } = await newPage();
  await run(page, 24);
  await page.evaluate(() => { window.__BM.grant('chain_lightning'); window.__BM.grant('frost_nova'); window.__BM.autopilot(true); });
  await wait(5000);
  await page.evaluate(() => window.__BM.panic());
  await wait(300);
  await page.keyboard.press('f');
  await wait(1400);
  await shot(page, 'shot-lightning');
  await ctx.close();
}
// 5-6. Bosses.
for (const [name, wave, ms] of [['king', 5, 15000], ['witch', 10, 17000], ['dragon', 40, 9000]]) {
  if (!want(name)) continue;
  const { ctx, page } = await newPage();
  await run(page, wave);
  await page.evaluate(() => window.__BM.autopilot(true));
  await wait(ms);
  await shot(page, `shot-${name}`);
  await ctx.close();
}
// 7. Skill tree (menu, read-only) and the Wizard Tower.
if (want('skills') || want('tower')) {
  const { ctx, page } = await newPage();
  if (want('skills')) {
    await page.locator('button:visible', { hasText: 'SKILL TREE' }).first().click();
    await wait(800);
    await shot(page, 'shot-skills');
    await page.keyboard.press('Escape');
    await page.evaluate(() => document.querySelectorAll('.modal .close, #skills .close').forEach((b) => b.click()));
    await wait(400);
  }
  if (want('tower')) {
    await page.reload();
    await page.waitForSelector('#btn-play');
    await wait(800);
    await page.click('text=WIZARD TOWER');
    await wait(600);
    await shot(page, 'shot-tower');
    await page.click('#tower [data-tab=spellbook]');
    await wait(400);
    await shot(page, 'shot-spellbook');
  }
  await ctx.close();
}
// 8. Heroes picker.
if (want('heroes')) {
  const { ctx, page } = await newPage();
  await page.click('#btn-play');
  await wait(800);
  await shot(page, 'shot-heroes');
  await ctx.close();
}
// 9. A Knight run and a Necromancer run (heroes in action).
for (const [name, hero, wave] of [['knight', 'knight', 13], ['necro', 'necromancer', 23], ['ranger', 'ranger', 7]]) {
  if (!want(name)) continue;
  const { ctx, page } = await newPage();
  await run(page, wave, hero);
  await page.evaluate(() => window.__BM.autopilot(true));
  await wait(8000);
  await shot(page, `shot-${name}`);
  await ctx.close();
}
// 10. Spell fusion.
if (want('fusion')) {
  const { ctx, page } = await newPage();
  await run(page, 1);
  await page.evaluate(() => { window.__BM.killAll(); window.__BM.grant('fireball'); window.__BM.grant('lightning_bolt'); });
  await wait(1500);
  const ids = await page.evaluate(() => { const s = window.__BM.state(); return [0, 1, 2, 3, 4, 5].map((i) => window.__BM.spawnAt(['troll', 'orc', 'goblin', 'goblin', 'orc', 'goblin'][i], s.x + 60 + (i % 3) * 16, s.y - 14 + Math.floor(i / 3) * 26)); });
  await wait(1200);
  await page.evaluate((ids) => { for (const id of ids) window.__BM.hitEl(id, 'fire', 4); }, ids);
  await page.keyboard.down('ArrowRight');
  await wait(200);
  await page.evaluate((ids) => { window.__BM.hitEl(ids[0], 'lightning', 30); }, ids);
  await wait(120);
  await shot(page, 'shot-fusion');
  await ctx.close();
}
// 11. Co-op (two tabs over ?net=local), shot from the host.
if (want('coop')) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 720 } });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('battle-mage.save')) localStorage.setItem('battle-mage.save', JSON.stringify(s)); }, SAVE);
  const A = await ctx.newPage();
  await A.goto(`http://localhost:${PORT}/?debug=1&rs=4&net=local`);
  await A.waitForSelector('#btn-coop', { timeout: 20000 });
  await wait(1000);
  await A.click('#btn-coop');
  await A.fill('#coop .name-input >> nth=0', 'MERLIN');
  await A.click('#btn-host');
  await A.waitForSelector('#coop-pin');
  const pin = (await A.textContent('#coop-pin')).trim();
  await A.evaluate(() => document.querySelectorAll('#ach-toasts').forEach((e) => e.remove()));
  await shot(A, 'shot-coop-lobby');
  const B = await ctx.newPage();
  await B.goto(`http://localhost:${PORT}/?join=${pin}&net=local&debug=1&rs=2`);
  await B.waitForSelector('#coop .pin-input', { timeout: 20000 });
  await B.fill('#coop .name-input >> nth=0', 'ROBIN');
  await B.click('.hero-card[data-hero=knight]');
  await B.click('#btn-join');
  await A.waitForFunction(() => document.querySelector('#btn-coop-start')?.textContent?.includes('2 HEROES'), null, { timeout: 15000 });
  await A.click('#btn-coop-start');
  await A.waitForFunction(() => window.__BM && window.__BM.state().wave === 1, null, { timeout: 30000 });
  await A.evaluate(() => { window.__BM.god(true); window.__BM.tp(170, 140); });
  await B.bringToFront();
  await B.keyboard.down('d');
  await B.keyboard.down('ArrowRight');
  await wait(1800);
  await B.keyboard.up('d');
  await A.bringToFront();
  await A.keyboard.down('ArrowLeft');
  await wait(2200);
  await A.evaluate(() => document.querySelectorAll('#ach-toasts').forEach((e) => e.remove()));
  await shot(A, 'shot-coop');
  await ctx.close();
}
// 12. The alien endgame.
if (want('aliens')) {
  const { ctx, page } = await newPage();
  await run(page, 300);
  await page.evaluate(() => window.__BM.autopilot(true));
  await wait(10000);
  await shot(page, 'shot-aliens');
  await ctx.close();
}
// 13. Phone (touch layout).
if (want('phone')) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript((s) => { if (!localStorage.getItem('battle-mage.save')) localStorage.setItem('battle-mage.save', JSON.stringify(s)); }, SAVE);
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/?debug=1&rs=3`);
  await page.waitForSelector('#btn-play', { timeout: 20000 });
  await wait(1000);
  await page.tap('#btn-play');
  await page.tap('#mode-standard');
  await page.waitForFunction(() => window.__BM && window.__BM.state().wave === 1, null, { timeout: 30000 });
  await page.evaluate(() => { window.__BM.god(true); window.__BM.skipTo(3); window.__BM.autopilot(true); });
  await page.touchscreen.tap(700, 250);
  await wait(6000);
  await page.screenshot({ path: `${OUT}shot-phone.png` });
  await ctx.close();
}
await browser.close();
server.kill();
console.log('done');
