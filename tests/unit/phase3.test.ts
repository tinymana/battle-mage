import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '../../src/config/achievements';
import { CLASSES } from '../../src/config/classes';
import { fusionFor, fusionsAvailable, FUSIONS } from '../../src/config/fusions';
import { nextPerkCost, perkStats, perkSpent, PERKS } from '../../src/config/perks';
import { HERO_BOLTS, SPELLS } from '../../src/config/spells';
import { buyHero, buyPerk, ctxFromSave, grantAchievements, heroOwned, refundPerks } from '../../src/core/progress';
import { defaultSave, migrate } from '../../src/core/save';
import { Build } from '../../src/game/build';
import type { Element } from '../../src/config/types';

describe('heroes', () => {
  it('every hero has a real starting bolt, art and (except the Battle Mage) an unlock path', () => {
    expect(CLASSES.map((c) => c.id)).toEqual(['battle_mage', 'wizard', 'ranger', 'knight', 'necromancer']);
    for (const c of CLASSES) {
      expect(SPELLS[c.startingSpell].kind).toBe('bolt');
      if (!c.available) {
        expect(c.unlock).toBeTruthy();
        const a = ACHIEVEMENTS.find((x) => x.id === c.unlock!.achievement);
        expect(a?.hero).toBe(c.id);
      }
    }
  });

  it('a hero build starts with its bolt, gets its passive stats, and the bolt ranks up with level', () => {
    const b = new Build('knight');
    expect(b.slots.primary).toBe('holy_wave');
    expect(b.stats().maxHealth).toBe(170);
    expect(b.mod('thorns')).toBe(2);
    expect(b.spellRank('holy_wave')).toBe(1);
    for (let i = 0; i < 6; i++) b.addLevel();
    expect(b.spellRank('holy_wave')).toBe(3);
    expect(HERO_BOLTS).toContain('holy_wave');
  });

  it('heroes are bought with essence once, and the Battle Mage is always owned', () => {
    const s = defaultSave();
    expect(heroOwned(s, 'battle_mage')).toBe(true);
    expect(heroOwned(s, 'wizard')).toBe(false);
    expect(buyHero(s, 'wizard')).toBe(false);
    s.career.essence = 300;
    expect(buyHero(s, 'wizard')).toBe(true);
    expect(s.career.essence).toBe(50);
    expect(heroOwned(s, 'wizard')).toBe(true);
    expect(buyHero(s, 'wizard')).toBe(false);
  });
});

describe('Wizard Tower upgrades', () => {
  it('ranks cost more each time, cap out, add stats and refund in full', () => {
    const s = defaultSave();
    s.career.essence = 10000;
    for (let i = 0; i < 7; i++) buyPerk(s, 'vitality');
    expect(s.perks.vitality).toBe(5);
    expect(nextPerkCost(s.perks, 'vitality')).toBeNull();
    expect(perkStats(s.perks).maxHealth).toBe(30);
    const spent = perkSpent(s.perks);
    expect(10000 - s.career.essence).toBe(spent);
    expect(refundPerks(s)).toBe(spent);
    expect(s.career.essence).toBe(10000);
    expect(PERKS.every((p) => p.costs.every((c, i) => i === 0 || c > p.costs[i - 1]))).toBe(true);
  });

  it('perks flow into a build', () => {
    const b = new Build();
    b.perks = perkStats({ power: 2, vitality: 1 });
    expect(b.stats().spellPower).toBeCloseTo(1.06);
    expect(b.stats().maxHealth).toBe(106);
  });
});

describe('spell fusions', () => {
  const known = (...e: Element[]) => new Set<Element>(e);
  it('need a mark of one element, a hit of the other and a spell of each', () => {
    expect(fusionFor('fire', 'lightning', known('fire', 'lightning'))?.id).toBe('plasma');
    expect(fusionFor('fire', 'lightning', known('lightning'))).toBeNull();
    expect(fusionFor('frost', 'frost', known('frost'))).toBeNull();
    expect(fusionFor(null, 'fire', known('fire', 'frost'))).toBeNull();
    expect(fusionsAvailable(known('fire', 'frost', 'lightning')).map((f) => f.id).sort()).toEqual(['plasma', 'steam', 'superconductor']);
  });
  it('every pair is unique', () => {
    const keys = FUSIONS.map((f) => `${f.mark}>${f.trigger}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('achievements', () => {
  it('ids are unique and rewards positive', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(ACHIEVEMENTS.every((a) => a.essence > 0)).toBe(true);
  });

  it('an old save gets credit for past bosses: essence, the hero, then New Recruit', () => {
    const s = migrate({ version: 1, bestiary: { grand_witch: { seen: 3, killed: 1 } }, records: { standard: { bestWave: 12 } }, career: { kills: 500, essence: 0 } });
    const got = grantAchievements(s).map((g) => g.achievement.id);
    expect(got).toEqual(expect.arrayContaining(['first_blood', 'wave_5', 'witch_hunt', 'recruit']));
    expect(s.heroes).toContain('wizard');
    expect(s.career.essence).toBeGreaterThan(100);
    expect(grantAchievements(s)).toEqual([]);
  });

  it('run progress counts before the run is saved', () => {
    const s = defaultSave();
    const ctx = ctxFromSave(s, { wave: 3, score: 0, combo: 0, kills: 1, rescues: 10, level: 2, bosses: new Set(['goblin_king']), flags: new Set(['flawless']), pendingKills: 1, pendingRescues: 10 });
    expect(ctx.careerKills).toBe(1);
    const got = grantAchievements(s, { wave: 3, score: 0, combo: 0, kills: 1, rescues: 10, level: 2, bosses: new Set(['goblin_king']), flags: new Set(['flawless']), pendingKills: 1, pendingRescues: 10 }).map((g) => g.achievement.id);
    expect(got).toEqual(expect.arrayContaining(['first_blood', 'goblin_king', 'flawless', 'farmhand']));
    expect(got).not.toContain('wave_5');
  });

  it('old saves migrate with the new fields', () => {
    const s = migrate({ version: 1, career: { runs: 4 } });
    expect(s.heroes).toEqual([]);
    expect(s.perks).toEqual({});
    expect(s.achievements).toEqual([]);
    expect(s.hero).toBe('battle_mage');
    expect(s.career.rescues).toBe(0);
    expect(s.career.runs).toBe(4);
  });
});

describe('posters', () => {
  it('each poster is unlocked by a real achievement and its images exist', async () => {
    const { POSTERS, postersOwned } = await import('../../src/config/posters');
    const posterFiles = import.meta.glob('../../public/assets/posters/*.webp', { query: '?url' });
    expect(new Set(POSTERS.map((p) => p.id)).size).toBe(POSTERS.length);
    for (const p of POSTERS) {
      for (const id of Array.isArray(p.unlock) ? p.unlock : [p.unlock]) expect(ACHIEVEMENTS.some((a) => a.id === id)).toBe(true);
      for (const f of [p.img, p.thumb]) expect(Object.keys(posterFiles)).toContain(`../../public/${f}`);
    }
    expect(postersOwned(['goblin_king']).map((p) => p.id)).toEqual(['starfall']);
    // Legendary movie posters need every one of their achievements.
    expect(postersOwned(['score_1m']).some((p) => p.id === 'movie_stars_fell')).toBe(false);
    expect(postersOwned(['score_1m', 'combo_150']).some((p) => p.id === 'movie_stars_fell')).toBe(true);
    const all = ACHIEVEMENTS.map((a) => a.id);
    expect(postersOwned(all.slice(1)).some((p) => p.id === 'movie_fallen')).toBe(false);
    expect(postersOwned(all)).toHaveLength(POSTERS.length);
  });
});

describe('titles past the King', () => {
  it('start at the King, climb in order and top out as BADASS GIGA WIZ at 1000', async () => {
    const { TITLES, titleFor, titleEarnedAt } = await import('../../src/config/titles');
    expect(titleFor(100)).toBeNull();
    expect(titleFor(101)?.title).toBe('KINGSLAYER');
    expect(titleFor(999)?.title).toBe('MYTHIC WIZ');
    expect(titleFor(1000)?.title).toBe('BADASS GIGA WIZ');
    expect(titleFor(5000)?.title).toBe('BADASS GIGA WIZ');
    expect(titleEarnedAt(150)?.title).toBe('ALIEN HUNTER');
    for (let i = 1; i < TITLES.length; i++) expect(TITLES[i].wave).toBeGreaterThan(TITLES[i - 1].wave);
  });
});
