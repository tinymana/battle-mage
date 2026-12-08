/**
 * Achievements. Each pays out Arcane Essence once; four of them also unlock a hero.
 * Tests read an AchCtx: best-ever values merged with the run in progress, so old saves
 * get credit for what they already did (see ctxFromSave).
 */
import { FUSIONS } from './fusions';
import { KING_WAVE, MADNESS_START } from './waves';

export interface AchCtx {
  bestWave: number;
  bestScore: number;
  bestCombo: number;
  /** Most kills in one run. */
  runKills: number;
  careerKills: number;
  careerRescues: number;
  /** Most animals rescued in one run. */
  runRescues: number;
  /** Boss ids ever defeated. */
  bosses: ReadonlySet<string>;
  /** Highest level reached in a run (this run only for old saves). */
  level: number;
  legendaries: number;
  fusions: number;
  heroes: number;
  perkRanks: number;
  coopRuns: number;
  dailyRuns: number;
  monsterKinds: number;
  /** One-off feats (flawless, unleashed, farm_saved, deathless10, ...). */
  flags: ReadonlySet<string>;
}

export type Tier = 'bronze' | 'silver' | 'gold';

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  tier: Tier;
  essence: number;
  test: (c: AchCtx) => boolean;
  /** Hero id unlocked with it. */
  hero?: string;
}

const boss = (id: string) => (c: AchCtx) => c.bosses.has(id);

export const ACHIEVEMENTS: AchievementDef[] = [
  // ── the march ──
  { id: 'first_blood', name: 'First Blood', desc: 'Defeat your first enemy', tier: 'bronze', essence: 10, test: (c) => c.careerKills >= 1 },
  { id: 'wave_5', name: 'Warming Up', desc: 'Reach wave 5', tier: 'bronze', essence: 20, test: (c) => c.bestWave >= 5 },
  { id: 'goblin_king', name: 'Kingslayer, Junior', desc: 'Defeat the Goblin King', tier: 'bronze', essence: 30, test: boss('goblin_king') },
  { id: 'witch_hunt', name: 'Witch Hunt', desc: 'Defeat the Grand Witch (unlocks the Wizard)', tier: 'silver', essence: 60, test: boss('grand_witch'), hero: 'wizard' },
  { id: 'black_knight', name: 'None Shall Pass', desc: 'Defeat the Black Knight (unlocks the Knight)', tier: 'silver', essence: 120, test: boss('black_knight'), hero: 'knight' },
  { id: 'dragon_slayer', name: 'Dragon Slayer', desc: 'Defeat the Ancient Dragon (unlocks the Necromancer)', tier: 'gold', essence: 250, test: boss('ancient_dragon'), hero: 'necromancer' },
  { id: 'madness', name: 'Into the Madness', desc: `Reach wave ${MADNESS_START}, where THE MADNESS begins`, tier: 'silver', essence: 250, test: (c) => c.bestWave >= MADNESS_START },
  { id: 'wave_100', name: 'The Long March', desc: `Survive the Madness and reach the Mad King (wave ${KING_WAVE})`, tier: 'gold', essence: 400, test: (c) => c.bestWave >= KING_WAVE },
  { id: 'regicide', name: 'Regicide', desc: `Defeat the Mad King at wave ${KING_WAVE}`, tier: 'gold', essence: 1000, test: (c) => c.bosses.has('mad_king') },
  { id: 'into_chaos', name: 'Into the Void', desc: `Fight on into Eternal Chaos (wave ${KING_WAVE + 1})`, tier: 'gold', essence: 300, test: (c) => c.bestWave > KING_WAVE },
  { id: 'mothership', name: 'It Was Never a Star', desc: 'Bring down the Mothership', tier: 'gold', essence: 800, test: (c) => c.bosses.has('mothership') },
  // ── carnage ──
  { id: 'centurion', name: 'Centurion', desc: 'Defeat 100 enemies in one run', tier: 'bronze', essence: 30, test: (c) => c.runKills >= 100 },
  { id: 'massacre', name: 'Massacre', desc: 'Defeat 1,000 enemies in one run', tier: 'silver', essence: 200, test: (c) => c.runKills >= 1000 },
  { id: 'career_10k', name: 'Ten Thousand', desc: 'Defeat 10,000 enemies over all your runs', tier: 'gold', essence: 300, test: (c) => c.careerKills >= 10000 },
  { id: 'combo_50', name: 'Killer Combo', desc: 'Build a 50-hit combo', tier: 'bronze', essence: 40, test: (c) => c.bestCombo >= 50 },
  { id: 'combo_150', name: 'ULTRA COMBO', desc: 'Build a 150-hit combo', tier: 'gold', essence: 150, test: (c) => c.bestCombo >= 150 },
  { id: 'score_100k', name: 'High Roller', desc: 'Score 100,000 in one run', tier: 'silver', essence: 80, test: (c) => c.bestScore >= 100000 },
  { id: 'score_1m', name: 'Millionaire', desc: 'Score 1,000,000 in one run', tier: 'gold', essence: 400, test: (c) => c.bestScore >= 1000000 },
  { id: 'flawless', name: 'Untouched', desc: 'Clear a wave (wave 3 or later) without taking a hit', tier: 'bronze', essence: 25, test: (c) => c.flags.has('flawless') },
  { id: 'deathless', name: 'Iron Will', desc: 'Reach wave 15 without losing a life', tier: 'silver', essence: 80, test: (c) => c.flags.has('deathless15') },
  { id: 'unleashed', name: 'ARCHMAGE UNLEASHED', desc: 'Fill the Panic Meter and unleash it', tier: 'bronze', essence: 30, test: (c) => c.flags.has('unleashed') },
  { id: 'level_30', name: 'Grand Master', desc: 'Reach level 30 in one run', tier: 'silver', essence: 100, test: (c) => c.level >= 30 },
  // ── the farm ──
  { id: 'farmhand', name: 'Farmhand', desc: 'Rescue 10 animals in one run', tier: 'bronze', essence: 25, test: (c) => c.runRescues >= 10 },
  { id: 'farm_saved', name: 'Farm Saved', desc: 'Save a whole herd in one wave', tier: 'bronze', essence: 40, test: (c) => c.flags.has('farm_saved') },
  { id: 'shepherd', name: 'The Good Shepherd', desc: 'Rescue 100 animals over all your runs (unlocks the Ranger)', tier: 'silver', essence: 100, test: (c) => c.careerRescues >= 100, hero: 'ranger' },
  // ── magic & loot ──
  { id: 'first_fusion', name: 'Mad Science', desc: 'Set off a spell fusion', tier: 'bronze', essence: 40, test: (c) => c.fusions >= 1 },
  { id: 'fusion_4', name: 'Alchemist', desc: 'Discover 4 different spell fusions', tier: 'silver', essence: 150, test: (c) => c.fusions >= 4 },
  { id: 'fusion_all', name: 'Grand Unified Theory', desc: `Discover all ${FUSIONS.length} spell fusions`, tier: 'gold', essence: 400, test: (c) => c.fusions >= FUSIONS.length },
  { id: 'legendary', name: 'Legendary!', desc: 'Find a legendary item', tier: 'silver', essence: 60, test: (c) => c.legendaries >= 1 },
  { id: 'collector', name: 'Collector', desc: 'Collect 8 different legendaries', tier: 'gold', essence: 300, test: (c) => c.legendaries >= 8 },
  { id: 'bestiary_50', name: 'Monster Hunter', desc: 'Defeat 50 different kinds of monster', tier: 'silver', essence: 150, test: (c) => c.monsterKinds >= 50 },
  // ── heroes & friends ──
  { id: 'recruit', name: 'New Recruit', desc: 'Unlock a new hero', tier: 'bronze', essence: 50, test: (c) => c.heroes >= 1 },
  { id: 'full_party', name: 'Full Party', desc: 'Unlock all four heroes', tier: 'gold', essence: 300, test: (c) => c.heroes >= 4 },
  { id: 'tower', name: 'Investing', desc: 'Buy a Wizard Tower upgrade', tier: 'bronze', essence: 20, test: (c) => c.perkRanks >= 1 },
  { id: 'daily', name: 'Daily Grind', desc: 'Finish a daily challenge', tier: 'bronze', essence: 20, test: (c) => c.dailyRuns >= 1 },
  { id: 'together', name: 'Better Together', desc: 'Finish an online co-op run', tier: 'bronze', essence: 50, test: (c) => c.coopRuns >= 1 },
  { id: 'full_house', name: 'Full House', desc: 'Reach wave 20 with a crew of four', tier: 'gold', essence: 200, test: (c) => c.flags.has('full_house') },
];

export const ACH_BY_ID: Record<string, AchievementDef> = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

/** Achievements newly met (not yet owned). */
export function newlyEarned(c: AchCtx, owned: readonly string[]): AchievementDef[] {
  return ACHIEVEMENTS.filter((a) => !owned.includes(a.id) && a.test(c));
}
