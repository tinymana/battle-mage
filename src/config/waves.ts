/**
 * Wave progression. Waves 1-10 are hand-authored (Phase 1 campaign).
 * The Mad King waits at wave 256 (KING_WAVE). Until later phases author the
 * eras in between, waves 11+ are generated "Overtime" remixes from the same roster with
 * elite modifiers and recurring bosses, until later phases add the
 * Royal Army, Dragon Age and the King.
 */
import type { EnemyId, EntryKind } from './types';
import { Rng } from '../core/rng';

export interface SpawnGroup {
  enemy: EnemyId;
  count: number;
  /** Enemies released per spawn burst. */
  burst: number;
  /** Seconds between bursts. */
  interval: number;
  /** Seconds after wave start before the first burst. */
  delay: number;
  entry: EntryKind;
  /** Chance per enemy to roll an elite modifier. */
  eliteChance?: number;
}

export interface WaveDef {
  wave: number;
  title: string;
  arena: string;
  boss?: EnemyId;
  groups: SpawnGroup[];
  /** Multiplier on enemy HP for this wave. */
  hpScale: number;
}

const g = (enemy: EnemyId, count: number, burst: number, interval: number, delay: number, entry: EntryKind, eliteChance = 0): SpawnGroup => ({
  enemy, count, burst, interval, delay, entry, eliteChance,
});

export const CAMPAIGN_WAVES: WaveDef[] = [
  { wave: 1, title: 'Goblin Uprising', arena: 'goblin_forest', hpScale: 1, groups: [
    g('goblin', 22, 4, 1.8, 0, 'edge'),
  ] },
  { wave: 2, title: 'Goblin Uprising', arena: 'goblin_forest', hpScale: 1, groups: [
    g('goblin', 40, 5, 1.6, 0, 'edge'),
    g('goblin_archer', 8, 2, 4, 4, 'gate'),
  ] },
  { wave: 3, title: 'Goblin Uprising', arena: 'goblin_forest', hpScale: 1.05, groups: [
    g('goblin', 50, 6, 1.6, 0, 'edge'),
    g('goblin', 20, 4, 3, 6, 'burrow'),
    g('goblin_archer', 10, 2, 3.5, 3, 'gate'),
    g('skeleton', 12, 2, 3, 8, 'burrow'),
  ] },
  { wave: 4, title: 'Goblin Uprising', arena: 'goblin_forest', hpScale: 1.1, groups: [
    g('goblin', 80, 8, 1.5, 0, 'edge'),
    g('goblin_archer', 15, 3, 3, 2, 'gate'),
    g('skeleton', 20, 4, 3, 5, 'burrow'),
  ] },
  { wave: 5, title: 'The Goblin King', arena: 'goblin_forest', hpScale: 1, boss: 'goblin_king', groups: [
    g('goblin', 15, 6, 6, 3, 'edge'),
  ] },
  { wave: 6, title: 'Orc Invasion', arena: 'goblin_forest', hpScale: 1.1, groups: [
    g('orc', 10, 2, 4, 0, 'gate'),
    g('goblin', 55, 6, 1.8, 2, 'edge'),
    g('skeleton', 15, 3, 3.5, 6, 'burrow'),
  ] },
  { wave: 7, title: 'Orc Invasion', arena: 'goblin_forest', hpScale: 1.15, groups: [
    g('orc', 15, 3, 4, 0, 'gate'),
    g('goblin', 68, 9, 1.8, 1, 'edge'),
    g('goblin_archer', 15, 3, 3.5, 4, 'edge'),
    g('witch', 2, 1, 8, 6, 'portal'),
  ] },
  { wave: 8, title: 'Orc Invasion', arena: 'goblin_forest', hpScale: 1.2, groups: [
    g('orc', 20, 4, 4, 0, 'gate'),
    g('skeleton', 38, 6, 2.5, 2, 'burrow'),
    g('goblin', 60, 8, 1.6, 3, 'edge'),
    g('witch', 4, 1, 7, 5, 'portal'),
  ] },
  { wave: 9, title: 'Orc Invasion', arena: 'goblin_forest', hpScale: 1.25, groups: [
    g('orc', 28, 4, 3.5, 0, 'gate'),
    g('goblin', 100, 10, 1.4, 0, 'edge'),
    g('goblin_archer', 20, 4, 3, 3, 'edge'),
    g('skeleton', 25, 5, 3, 4, 'burrow'),
    g('witch', 5, 1, 6, 6, 'portal'),
  ] },
  { wave: 10, title: 'The Grand Witch', arena: 'goblin_forest', hpScale: 1, boss: 'grand_witch', groups: [] },
];

export const CAMPAIGN_FINAL_WAVE = CAMPAIGN_WAVES.length;

/** The Mad King waits at wave 256 — the arcade kill-screen number. Eternal Chaos follows. */
export const KING_WAVE = 256;

const OVERTIME_POOL: { enemy: EnemyId; cost: number; entry: EntryKind; burst: number }[] = [
  { enemy: 'goblin', cost: 1, entry: 'edge', burst: 10 },
  { enemy: 'goblin_archer', cost: 2, entry: 'gate', burst: 4 },
  { enemy: 'skeleton', cost: 2.5, entry: 'burrow', burst: 6 },
  { enemy: 'orc', cost: 6, entry: 'gate', burst: 4 },
  { enemy: 'witch', cost: 10, entry: 'portal', burst: 1 },
];

/** Generate a wave beyond the authored campaign. Deterministic for a given rng. */
export function overtimeWave(wave: number, rng: Rng): WaveDef {
  const over = wave - CAMPAIGN_FINAL_WAVE;
  const hpScale = 1.25 + over * 0.12;
  if (wave % 5 === 0) {
    const boss: EnemyId = (wave / 5) % 2 === 1 ? 'goblin_king' : 'grand_witch';
    return {
      wave, title: boss === 'goblin_king' ? 'The Goblin King Returns' : 'The Grand Witch Returns', arena: 'goblin_forest', boss, hpScale,
      groups: [g('orc', 4 + over, 2, 8, 6, 'gate', 0.3), g('goblin', 20 + over * 2, 8, 5, 2, 'edge', 0.2)],
    };
  }
  let budget = 150 + over * 28;
  const counts = new Map<EnemyId, number>();
  const weights = OVERTIME_POOL.map((p) => (p.enemy === 'goblin' ? 4 : p.enemy === 'witch' ? 0.6 + over * 0.05 : 1.5));
  while (budget > 0) {
    const p = rng.weighted(OVERTIME_POOL, weights);
    counts.set(p.enemy, (counts.get(p.enemy) ?? 0) + 1);
    budget -= p.cost;
  }
  const eliteChance = Math.min(0.35, 0.05 + over * 0.025);
  const groups: SpawnGroup[] = [];
  let delay = 0;
  for (const p of OVERTIME_POOL) {
    const n = counts.get(p.enemy);
    if (!n) continue;
    const titleEntry: EntryKind = rng.chance(0.3) ? rng.pick(['edge', 'gate', 'portal', 'burrow'] as EntryKind[]) : p.entry;
    groups.push(g(p.enemy, n, p.burst, Math.max(0.9, 2.2 - over * 0.05), delay, titleEntry, eliteChance));
    delay += rng.range(1, 3);
  }
  return { wave, title: 'Overtime', arena: 'goblin_forest', hpScale, groups };
}

export function getWave(wave: number, rng: Rng): WaveDef {
  return wave <= CAMPAIGN_FINAL_WAVE ? CAMPAIGN_WAVES[wave - 1] : overtimeWave(wave, rng);
}

/** Number of non-summon enemies a wave requires the player to defeat (excluding boss-summoned adds). */
export function requiredCount(def: WaveDef): number {
  return def.groups.reduce((n, grp) => n + grp.count, 0) + (def.boss ? 1 : 0);
}
