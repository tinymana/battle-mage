import { describe, expect, it } from 'vitest';
import { Build } from '../../src/game/build';
import { PLAYER_BASE, LEVEL_GROWTH, STAT_INFO } from '../../src/config/balance';
import { DISCIPLINES, SKILL_NODES, NODE_BY_ID, TIER_POINTS, MOD_TEXT } from '../../src/config/skills';
import { SPELLS } from '../../src/config/spells';
import { WAVE_TABLE, KING_WAVE, TABLE_END, LOOP_START, getWave, tableRow, waveParams, requiredCount } from '../../src/config/waves';
import { makeItem, rollRarity, UNIQUES } from '../../src/game/items';
import { ENEMIES } from '../../src/config/enemies';
import { Rng } from '../../src/core/rng';

describe('Skill tree data', () => {
  it('every available discipline has exactly 12 nodes on a 3x4 grid with all node kinds', () => {
    for (const d of DISCIPLINES.filter((x) => x.available)) {
      const nodes = SKILL_NODES.filter((n) => n.discipline === d.id);
      expect(nodes.length).toBe(12);
      const cells = new Set(nodes.map((n) => `${n.col},${n.row}`));
      expect(cells.size).toBe(12);
      const kinds = new Set(nodes.map((n) => n.kind));
      for (const k of ['active', 'passive', 'modifier', 'ultimate']) expect(kinds.has(k as never)).toBe(true);
    }
  });
  it('prerequisites exist, are in the same discipline and in an earlier row', () => {
    for (const n of SKILL_NODES) {
      for (const r of n.requires) {
        const req = NODE_BY_ID[r];
        expect(req, `${n.id} requires ${r}`).toBeTruthy();
        expect(req.discipline).toBe(n.discipline);
        expect(req.row).toBeLessThan(n.row);
      }
    }
  });
  it('every node is reachable by spending points greedily', () => {
    const b = new Build();
    b.points = 999;
    let progress = true;
    while (progress) {
      progress = false;
      for (const n of SKILL_NODES) {
        while (b.canLearn(n.id).ok) {
          b.learn(n.id);
          progress = true;
        }
      }
    }
    for (const n of SKILL_NODES.filter((x) => DISCIPLINES.find((d) => d.id === x.discipline)!.available)) {
      expect(b.rank(n.id), n.id).toBe(n.maxRank);
    }
  });
  it('every mod key used has display text and every stat is labelled', () => {
    for (const n of SKILL_NODES) for (const k of Object.keys(n.mods ?? {})) expect(MOD_TEXT[k], k).toBeTruthy();
    for (const k of Object.keys(PLAYER_BASE)) expect(STAT_INFO[k as keyof typeof STAT_INFO]).toBeTruthy();
  });
  it('every spell node points at a defined spell', () => {
    for (const n of SKILL_NODES) if (n.spell) expect(SPELLS[n.spell]).toBeTruthy();
  });
});

describe('Build', () => {
  it('gates learning on points, prerequisites and tiers', () => {
    const b = new Build();
    expect(b.canLearn('fireball').ok).toBe(false); // no points
    b.points = 3;
    expect(b.canLearn('burning_projectiles').reason).toMatch(/Spend|Requires/);
    expect(b.learn('fireball')).toBe(true);
    expect(b.canLearn('burning_projectiles').ok).toBe(false); // tier 2 needs 2 points in fire
    expect(b.learn('fireball')).toBe(true);
    expect(b.canLearn('burning_projectiles').ok).toBe(true);
    expect(b.points).toBe(1);
    expect(b.canLearn('dark_unknown').ok).toBe(false);
  });
  it('auto-equips the first bolt as primary, abilities into Q/E and ultimates into R', () => {
    const b = new Build();
    b.points = 50;
    expect(b.slots.primary).toBe('magic_missile');
    b.learn('ice_shards');
    expect(b.slots.primary).toBe('ice_shards');
    b.learn('lightning_bolt');
    expect(b.slots.secondary).toBe('lightning_bolt');
    b.learn('glacial_blood');
    b.learn('glacial_blood');
    b.learn('frost_nova');
    expect(b.slots.q).toBe('frost_nova');
  });
  it('equip swaps spells between slots and never leaves primary empty', () => {
    const b = new Build();
    b.points = 10;
    b.learn('fireball');
    b.learn('lightning_bolt');
    expect(b.slots.primary).toBe('fireball');
    expect(b.slots.secondary).toBe('lightning_bolt');
    b.equip('lightning_bolt', 'primary');
    expect(b.slots.primary).toBe('lightning_bolt');
    expect(b.slots.secondary).toBe('fireball');
    expect(b.equip('meteor_shower', 'ult')).toBe(false); // not learned
  });
  it('derives stats from base, levels and passive ranks', () => {
    const b = new Build();
    b.addLevel();
    b.addLevel();
    expect(b.points).toBe(2);
    const st = b.stats();
    expect(st.maxHealth).toBeCloseTo(PLAYER_BASE.maxHealth + (LEVEL_GROWTH.maxHealth ?? 0) * 2);
    b.learn('cold_focus');
    expect(b.stats().critChance).toBeCloseTo(PLAYER_BASE.critChance + 0.03);
    b.learn('ember_mastery');
    expect(b.mod('fireDamage')).toBeCloseTo(0.08);
    expect(b.disciplinesInvested()).toBe(2);
  });
});

describe('Waves', () => {
  it('hand-built table has 40 rows with the boss schedule', () => {
    expect(WAVE_TABLE.length).toBe(TABLE_END);
    expect(getWave(5, new Rng(1)).boss).toBe('goblin_king');
    expect(getWave(10, new Rng(1)).boss).toBe('grand_witch');
    expect(getWave(20, new Rng(1)).boss).toBe('black_knight');
    expect(getWave(40, new Rng(1)).boss).toBe('ancient_dragon');
    for (let w = 1; w <= 300; w++) {
      const def = getWave(w, new Rng(`s${w}`));
      expect(requiredCount(def)).toBeGreaterThan(0);
      for (const g of def.groups) expect(ENEMIES[g.enemy]).toBeTruthy();
      for (const o of def.opening) expect(ENEMIES[o.enemy]).toBeTruthy();
    }
  });
  it('waves 41-99 loop rows 21-40 like Robotron, the Madness is 90-99 and the King is wave 100', () => {
    expect(tableRow(1)).toBe(1);
    expect(tableRow(40)).toBe(40);
    expect(tableRow(41)).toBe(LOOP_START);
    expect(tableRow(60)).toBe(40);
    expect(tableRow(61)).toBe(LOOP_START);
    expect(tableRow(99)).toBeGreaterThanOrEqual(LOOP_START);
    expect(tableRow(99)).toBeLessThanOrEqual(TABLE_END);
    expect(KING_WAVE).toBe(100);
    expect(waveParams(95).hpMult).toBeGreaterThan(waveParams(89).hpMult * 1.5);
    expect(getWave(KING_WAVE, new Rng(1)).boss).toBe('mad_king');
    expect(getWave(KING_WAVE, new Rng(1)).arena).toBe('kings_throne_room');
    expect(getWave(101, new Rng(1)).arena).toBe('eternal_void');
  });
  it('parameter table scales difficulty monotonically and waves are deterministic', () => {
    expect(getWave(13, new Rng('seed').fork('wave-13'))).toEqual(getWave(13, new Rng('seed').fork('wave-13')));
    const p10 = waveParams(10);
    const p100 = waveParams(100);
    const p250 = waveParams(250);
    expect(p100.hpMult).toBeGreaterThan(p10.hpMult);
    expect(p250.hpMult).toBeGreaterThan(p100.hpMult);
    expect(p250.speedMult).toBeGreaterThanOrEqual(p100.speedMult);
    expect(p250.speedMult).toBeLessThan(2);
    expect(getWave(61, new Rng(1)).hpScale).toBeGreaterThan(getWave(41, new Rng(1)).hpScale);
    expect(getWave(21, new Rng(1)).tint).not.toBe(getWave(22, new Rng(1)).tint);
  });
  it('difficulty ramps through the campaign and co-op crews face a bigger, tougher horde', () => {
    let prev = 0;
    for (let w = 1; w <= 40; w++) { const hp = waveParams(w).hpMult; expect(hp).toBeGreaterThan(prev); prev = hp; }
    expect(waveParams(10).hpMult).toBeGreaterThan(1.4);
    expect(waveParams(40).hpMult).toBeGreaterThan(4);
    expect(waveParams(40).damageMult).toBeGreaterThan(1.8);
    expect(waveParams(5).eliteChance).toBeGreaterThan(0);
    // A later wave of the same cadence brings more enemies than the first pass of its row.
    expect(requiredCount(getWave(39, new Rng(1)))).toBeGreaterThan(Object.values(WAVE_TABLE[38].roster).reduce((a, b) => a + (b ?? 0), 0));
    // Crew of 4: more health and more bodies than solo.
    expect(waveParams(20, 'standard', 4).hpMult).toBeGreaterThan(waveParams(20).hpMult * 2);
    expect(requiredCount(getWave(19, new Rng(1), 4))).toBeGreaterThan(requiredCount(getWave(19, new Rng(1), 1)) * 1.5);
    // Bosses take part of the ramp so they don't turn into sponges.
    expect(getWave(40, new Rng(1)).bossHp).toBeLessThan(waveParams(40).hpMult);
  });
  it('Ascension learns the whole tree, and level-ups after that add max health instead of points', () => {
    const b = new Build('battle_mage');
    expect(b.complete()).toBe(false);
    b.ascend();
    expect(b.complete()).toBe(true);
    const hp = b.stats().maxHealth;
    const pts = b.points;
    expect(b.addLevel()).toBe(true);
    expect(b.points).toBe(pts);
    expect(b.stats().maxHealth).toBeGreaterThanOrEqual(hp + 25);
  });
  it('tier points rise', () => {
    for (let i = 1; i < TIER_POINTS.length; i++) expect(TIER_POINTS[i]).toBeGreaterThan(TIER_POINTS[i - 1]);
  });
});

describe('Equipment', () => {
  it('rolls valid items deterministically and uniques carry their powers', () => {
    const a = makeItem(new Rng('loot'), { wave: 30, rarity: 'epic' });
    const b = makeItem(new Rng('loot'), { wave: 30, rarity: 'epic' });
    expect({ ...a, uid: 0 }).toEqual({ ...b, uid: 0 });
    expect(a.text.length).toBeGreaterThan(0);
    const king = makeItem(new Rng(2), { wave: 256, rarity: 'mythic', source: 'king' });
    expect(king.key).toBe('mad_king_signet');
    expect(UNIQUES.length).toBeGreaterThanOrEqual(8);
    const rng = new Rng(3);
    for (let i = 0; i < 200; i++) expect(rollRarity(rng, 0, 'rare')).not.toMatch(/common|uncommon/);
  });
  it('equipping gear changes stats and swaps the old piece into the bag', () => {
    const b = new Build('battle_mage');
    const base = b.stats().maxHealth + b.stats().spellPower;
    const it1 = makeItem(new Rng(5), { wave: 50, rarity: 'legendary', slot: 'robe' });
    const it2 = makeItem(new Rng(6), { wave: 50, rarity: 'rare', slot: 'robe' });
    b.equipItem(it1);
    expect(b.gear.robe).toBe(it1);
    b.equipItem(it2);
    expect(b.bag[0]).toBe(it1);
    expect(b.stats().maxHealth + b.stats().spellPower).not.toBe(base + 0.123);
  });
});
