/**
 * Meta progression: achievements, hero unlocks and Wizard Tower upgrades. Pure functions over the save
 * (the caller writes it and shows toasts), so they are unit tested.
 */
import { ACHIEVEMENTS, newlyEarned, type AchCtx, type AchievementDef } from '../config/achievements';
import { CLASSES } from '../config/classes';
import { ENEMIES } from '../config/enemies';
import { nextPerkCost, perkSpent, PERKS } from '../config/perks';
import type { SaveData } from './save';

/** What the run in progress has done so far (merged with the save's best-ever values). */
export interface RunProgress {
  wave: number;
  score: number;
  combo: number;
  kills: number;
  rescues: number;
  level: number;
  bosses: ReadonlySet<string>;
  flags: ReadonlySet<string>;
  /** Uncounted career kills (this run's kills before game over writes them). */
  pendingKills?: number;
  pendingRescues?: number;
}

const BOSS_IDS = Object.values(ENEMIES).filter((e) => e.boss).map((e) => e.id as string);

export function ctxFromSave(save: SaveData, run?: RunProgress): AchCtx {
  const rec = save.records.standard;
  const day = save.records.daily;
  const bosses = new Set<string>(run?.bosses ?? []);
  for (const id of BOSS_IDS) if ((save.bestiary[id]?.killed ?? 0) > 0) bosses.add(id);
  if (rec.fastestKing !== null || day.fastestKing !== null) bosses.add('mad_king');
  return {
    bestWave: Math.max(rec.bestWave, day.bestWave, run?.wave ?? 0),
    bestScore: Math.max(rec.bestScore, day.bestScore, run?.score ?? 0),
    bestCombo: Math.max(rec.bestStreak, day.bestStreak, run?.combo ?? 0),
    runKills: Math.max(rec.mostKills, day.mostKills, run?.kills ?? 0),
    careerKills: save.career.kills + (run?.pendingKills ?? 0),
    careerRescues: save.career.rescues + (run?.pendingRescues ?? 0),
    runRescues: run?.rescues ?? 0,
    bosses,
    level: Math.max(save.career.bestLevel, run?.level ?? 0),
    legendaries: save.collection.length,
    fusions: save.spellbook.fusions.length,
    heroes: save.heroes.filter((h) => CLASSES.some((c) => c.id === h && !c.available)).length,
    perkRanks: Object.values(save.perks).reduce((a, b) => a + b, 0),
    coopRuns: save.career.coopRuns,
    dailyRuns: save.career.dailyRuns,
    monsterKinds: Object.values(save.bestiary).filter((b) => b.killed > 0).length,
    flags: run?.flags ?? new Set(),
  };
}

export interface Award {
  achievement: AchievementDef;
  /** Hero unlocked by it, if any. */
  hero?: string;
}

/**
 * Grant every achievement the context now meets: essence, hero unlocks, then a second pass for the
 * achievements those unlocks complete (New Recruit, Full Party). Mutates the save; returns what was new.
 */
export function grantAchievements(save: SaveData, run?: RunProgress): Award[] {
  const out: Award[] = [];
  for (let pass = 0; pass < 3; pass++) {
    const earned = newlyEarned(ctxFromSave(save, run), save.achievements);
    if (!earned.length) break;
    for (const a of earned) {
      save.achievements.push(a.id);
      save.career.essence += a.essence;
      save.career.totalEssence += a.essence;
      let hero: string | undefined;
      if (a.hero && !save.heroes.includes(a.hero)) {
        save.heroes.push(a.hero);
        hero = a.hero;
      }
      out.push({ achievement: a, hero });
    }
  }
  return out;
}

export function heroOwned(save: SaveData, id: string): boolean {
  const c = CLASSES.find((k) => k.id === id);
  return !!c && (c.available || save.heroes.includes(id));
}

/** Buy a hero with essence. Returns false if unaffordable or already owned. */
export function buyHero(save: SaveData, id: string): boolean {
  const c = CLASSES.find((k) => k.id === id);
  if (!c?.unlock || heroOwned(save, id) || save.career.essence < c.unlock.essence) return false;
  save.career.essence -= c.unlock.essence;
  save.heroes.push(id);
  return true;
}

export function buyPerk(save: SaveData, id: string): boolean {
  const cost = nextPerkCost(save.perks, id);
  if (cost === null || save.career.essence < cost) return false;
  save.career.essence -= cost;
  save.perks[id] = (save.perks[id] ?? 0) + 1;
  return true;
}

/** Give back every essence spent on upgrades. */
export function refundPerks(save: SaveData): number {
  const n = perkSpent(save.perks);
  save.career.essence += n;
  save.perks = {};
  return n;
}

export const ACH_TOTAL = ACHIEVEMENTS.length;
export const PERK_TOTAL = PERKS.reduce((a, p) => a + p.costs.length, 0);
