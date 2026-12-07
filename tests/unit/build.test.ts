import { describe, expect, it } from 'vitest';
import { Build } from '../../src/game/build';
import { PLAYER_BASE, LEVEL_GROWTH, STAT_INFO } from '../../src/config/balance';
import { DISCIPLINES, SKILL_NODES, NODE_BY_ID, TIER_POINTS, MOD_TEXT } from '../../src/config/skills';
import { SPELLS } from '../../src/config/spells';
import { CAMPAIGN_WAVES, getWave, overtimeWave, requiredCount, CAMPAIGN_FINAL_WAVE } from '../../src/config/waves';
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
  it('campaign has ten waves with bosses on 5 and 10', () => {
    expect(CAMPAIGN_WAVES.length).toBe(CAMPAIGN_FINAL_WAVE);
    expect(CAMPAIGN_WAVES[4].boss).toBe('goblin_king');
    expect(CAMPAIGN_WAVES[9].boss).toBe('grand_witch');
    for (const w of CAMPAIGN_WAVES) {
      expect(requiredCount(w)).toBeGreaterThan(0);
      for (const g of w.groups) expect(ENEMIES[g.enemy]).toBeTruthy();
    }
  });
  it('overtime waves are deterministic per seed and bosses recur every fifth wave', () => {
    const a = overtimeWave(13, new Rng('seed').fork('wave-13'));
    const b = overtimeWave(13, new Rng('seed').fork('wave-13'));
    expect(a).toEqual(b);
    expect(getWave(15, new Rng(1)).boss).toBeTruthy();
    expect(getWave(20, new Rng(1)).boss).toBeTruthy();
    expect(getWave(12, new Rng(1)).boss).toBeFalsy();
    expect(getWave(30, new Rng(1)).hpScale).toBeGreaterThan(getWave(12, new Rng(1)).hpScale);
  });
  it('tier points rise', () => {
    for (let i = 1; i < TIER_POINTS.length; i++) expect(TIER_POINTS[i]).toBeGreaterThan(TIER_POINTS[i - 1]);
  });
});
