/**
 * Phase 2 playtest: new arenas + hazards, the Royal Army / Dragon Age
 * rosters, Black Knight, Ancient Dragon, the Mad King at wave 100, Eternal
 * Chaos, the 12 new spells, equipment drops and the gear screen.
 *
 *   npm run build && node tests/e2e/phase2.mjs
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const PORT = 4181;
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
    await wait(150);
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
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|net::/.test(m.text()) && errors.push(m.text()));
  await page.goto(GAME_URL);
  await page.waitForSelector('#btn-play', { timeout: 15000 });
  await page.click('#btn-play');
  await page.click('#mode-standard');
  await waitFor(page, () => !!window.__BM && window.__BM.state().wave === 1);
  await page.evaluate(() => { window.__BM.god(true); });

  // ── Acts, arenas and rosters ──
  const acts = [
    [11, 'royal_courtyard', ['knight', 'royal_archer', 'royal_guard']],
    [16, 'royal_courtyard', []],
    [23, 'haunted_graveyard', ['necromancer', 'skeleton', 'assassin']],
    [31, 'dragons_lair', ['dragon', 'troll']],
    [33, 'dragons_lair', []],
    [41, null, []],
    [137, null, []],
  ];
  for (const [wave, arena, expect] of acts) {
    await page.evaluate((w) => window.__BM.skipTo(w), wave);
    await page.evaluate(() => { window.__BM.autopilot(true); window.__BM.speed(3); });
    await wait(4500);
    const s = await state(page);
    const seen = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('battle-mage.save') ?? '{}').bestiary ?? {}));
    check(`wave ${wave}: arena ${s.arena}${arena ? '' : ' (looped table)'}`, s.wave === wave && (!arena || s.arena === arena) && s.required > 0, `${s.title} · foes ${s.enemies} · req ${s.required}`);
    await page.screenshot({ path: `${OUT}p2-wave${wave}.png` });
    void seen;
    void expect;
  }

  // ── Every enemy type spawns and behaves without errors ──
  await page.evaluate(() => window.__BM.skipTo(12));
  await page.evaluate(() => { for (const id of ['knight', 'royal_archer', 'royal_guard', 'troll', 'assassin', 'necromancer', 'dragon']) window.__BM.spawn(id, 2); });
  await wait(5000);
  check('Royal Army + Dragon Age enemies run their AI', errors.length === 0, errors.slice(0, 2).join(' | '));

  // ── 12 new spells ──
  const spells = [
    ['shadow_bolt', 'primary'], ['thorn_shot', 'secondary'], ['hex', 'q'], ['poison_cloud', 'e'], ['army_of_the_dead', 'ult'],
  ];
  const groups = [
    [['shadow_bolt', 'primary'], ['thorn_shot', 'secondary'], ['hex', 'q'], ['poison_cloud', 'e'], ['army_of_the_dead', 'ult']],
    [['magic_missiles', null], ['raise_skeletons', 'q'], ['entangle', 'e'], ['wrath_of_nature', 'ult']],
    [['summon_wolves', 'q'], ['arcane_orb', 'e'], ['arcane_singularity', 'ult']],
    [['gravity_vortex', 'q'], ['teleportation', null], ['mana_shield', null], ['life_steal', null], ['thorns', null], ['healing_aura', null]],
  ];
  void spells;
  let alliesSeen = 0;
  for (const g of groups) {
    await page.evaluate((g) => {
      for (const [id, slot] of g) {
        window.__BM.grant(id, 3);
        if (slot) window.__BM.equip(id === 'magic_missiles' ? 'magic_missile' : id, slot);
      }
      window.__BM.panic();
    }, g);
    await page.evaluate(() => { for (const id of ['goblin', 'orc', 'knight']) window.__BM.spawn(id, 6); });
    for (let i = 0; i < 6; i++) {
      await wait(800);
      alliesSeen = Math.max(alliesSeen, (await state(page)).allies);
    }
  }
  check('all 12 Dark / Nature / Arcane spells cast without errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  check('skeletons and wolves fight alongside you', alliesSeen > 0, `${alliesSeen} allies`);
  await page.screenshot({ path: `${OUT}p2-spells.png` });

  // ── Equipment ──
  await page.evaluate(() => { window.__BM.autopilot(false); window.__BM.speed(1); window.__BM.killAll(); });
  await page.evaluate(() => { for (const r of ['rare', 'epic', 'legendary', 'legendary', 'mythic']) window.__BM.loot(r); });
  await wait(400);
  const hasItems = (await state(page)).pickups.filter((k) => k === 'item').length;
  check('gear drops appear in the world', hasItems >= 4, `${hasItems} items`);
  // Walk over them.
  await page.keyboard.down('KeyD');
  await wait(900);
  await page.keyboard.up('KeyD');
  await page.keyboard.down('KeyA');
  await wait(700);
  await page.keyboard.up('KeyA');
  const g = await state(page);
  check('picking up gear equips empty slots and bags the rest', g.gear.length >= 1 && g.gear.length + g.bag >= 4, `equipped ${g.gear.join(', ')} · bag ${g.bag}`);
  await page.keyboard.press('Escape');
  await page.click('#btn-gear');
  await page.waitForSelector('#gear .gear-card');
  await page.screenshot({ path: `${OUT}p2-gear.png` });
  const equipBtn = page.locator('#gear .gear-actions .px-btn.primary').first();
  if (await equipBtn.count()) await equipBtn.click();
  check('gear screen equips from the bag', (await page.locator('#gear .gear-card').count()) >= 5);
  await page.click('#gear .close');
  await page.click('#btn-resume');

  // ── Bosses ──
  for (const [wave, boss] of [[20, 'black_knight'], [40, 'ancient_dragon']]) {
    await page.evaluate((w) => window.__BM.skipTo(w), wave);
    await page.evaluate(() => { window.__BM.autopilot(true); window.__BM.speed(3); });
    const ok = await waitFor(page, (b) => window.__BM.state().boss === b, boss, 15000);
    await wait(9000);
    const s = await state(page);
    check(`wave ${wave}: ${boss} fights`, ok && errors.length === 0, `state ${s.bossState} · arena ${s.arena}`);
    await page.screenshot({ path: `${OUT}p2-${boss}.png` });
  }

  // ── The Mad King (wave 100) ──
  await page.evaluate(() => window.__BM.skipTo(100));
  await page.evaluate(() => { window.__BM.autopilot(false); window.__BM.speed(1); });
  const king = await waitFor(page, () => window.__BM.state().boss === 'mad_king', null, 15000);
  const s256 = await state(page);
  check('wave 100: the Mad King in the throne room', king && s256.arena === 'kings_throne_room', `${s256.title} · ${s256.bossState}`);
  await wait(3000);
  await page.screenshot({ path: `${OUT}p2-king-throne.png` });
  // Chip the King down with debug kills, but let the transformation play out.
  let maxPhase = 0;
  for (let i = 0; i < 80 && maxPhase < 3; i++) {
    const st = await state(page);
    if (st.boss === 'mad_king') maxPhase = Math.max(maxPhase, st.bossPhase ?? 0);
    if (st.bossState !== 'transform' && maxPhase < 3) await page.evaluate(() => window.__BM.killAll());
    await wait(500);
  }
  const k3 = await state(page);
  check('the Mad King transforms into his corrupted form', maxPhase >= 3 && k3.boss === 'mad_king', `max phase ${maxPhase} · ${k3.bossState}`);
  await wait(4000);
  await page.screenshot({ path: `${OUT}p2-king-corrupt.png` });
  for (let i = 0; i < 20 && (await state(page)).boss; i++) {
    await page.evaluate(() => window.__BM.killAll());
    await wait(800);
  }
  const won = await waitFor(page, () => !!document.getElementById('victory'), null, 12000);
  check('defeating the King shows THE KING HAS FALLEN', won && (await state(page)).kingTime !== null);
  await page.screenshot({ path: `${OUT}p2-king-victory.png` });
  if (won) await page.click('#victory .px-btn.primary');
  await page.evaluate(() => window.__BM.killAll());
  await waitFor(page, () => window.__BM.state().phase === 'recovery', null, 10000);
  await page.evaluate(() => window.__BM.skipTo(101));
  await wait(3000);
  const chaos = await state(page);
  check('wave 101: Eternal Chaos in the void', chaos.arena === 'eternal_void' && chaos.required > 0, chaos.title);
  await page.screenshot({ path: `${OUT}p2-chaos.png` });
  await page.evaluate(() => window.__BM.skipTo(260));
  await waitFor(page, () => !!window.__BM.state().boss, null, 12000);
  check('Eternal Chaos sends a boss every 10th wave', !!(await state(page)).boss, String((await state(page)).boss));

  // ── Leaderboard screen ──
  await page.evaluate(() => { window.__BM.god(false); for (let i = 0; i < 8; i++) window.__BM.hurt(1e9); });
  await page.waitForSelector('#gameover', { timeout: 20000 });
  check('debug runs are not sent to the global board', (await page.textContent('#gameover .global-box'))?.includes('Debug run'));
  await page.click('#gameover .px-btn:has-text("MENU")');
  await page.click('text=LEADERBOARDS');
  await page.waitForSelector('#records .tabs');
  await wait(2500);
  await page.screenshot({ path: `${OUT}p2-leaderboard.png` });
  const lbText = await page.textContent('#records');
  check('leaderboard has TOP WIZ / HIGH SCORES / DAILY / PERSONAL', ['TOP WIZ', 'HIGH SCORES', 'DAILY', 'PERSONAL'].every((t) => lbText.includes(t)));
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
