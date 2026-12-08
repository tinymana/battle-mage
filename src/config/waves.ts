/**
 * Wave progression, built the way Robotron: 2084 does it:
 *
 *  1. A hardcoded ROSTER TABLE for waves 1–40: exact enemy counts per wave,
 *     on a repeating 5-wave cadence (x1/x3 standard, x2/x7 heavy, x4/x9 swarm,
 *     x6/x8 ranged & casters, x5 champion, x0 boss).
 *  2. A PARAMETER TABLE applied on top: enemies get tougher, faster, hit harder,
 *     attack more often and arrive quicker as the wave count rises.
 *  3. After wave 40 the table LOOPS rows 21–40 (as Robotron loops 21–40), with
 *     invading factions and the parameters climbing on every loop.
 *  4. Waves 90–99 are THE MADNESS: a brutal last stretch where every parameter
 *     spikes. Wave 100 is the Mad King. Waves 101+ are ETERNAL CHAOS: endless
 *     procedural remixes for the leaderboards.
 *  5. Placement is procedural: part of each roster materialises at random spots
 *     outside a safe zone round the player; the rest pours in from the entrances.
 */
import type { EnemyId, EntryKind } from './types';
import { Rng } from '../core/rng';

export type Cadence = 'standard' | 'heavy' | 'swarm' | 'ranged' | 'champion' | 'boss' | 'king' | 'chaos';
export type ArenaKey = 'goblin_forest' | 'royal_courtyard' | 'haunted_graveyard' | 'dragons_lair' | 'kings_throne_room' | 'eternal_void';

export const KING_WAVE = 100;
/** First wave of THE MADNESS (the last ten waves before the King). */
export const MADNESS_START = 90;
/** Last wave of the hand-built table; rows LOOP_START..TABLE_END repeat after it. */
export const TABLE_END = 40;
export const LOOP_START = 21;
/** Kept for the Phase 1 "campaign cleared" moment after the Grand Witch. */
export const CAMPAIGN_FINAL_WAVE = 10;

type Roster = Partial<Record<EnemyId, number>>;

export interface WaveRow {
  row: number;
  title: string;
  arena: ArenaKey;
  cadence: Cadence;
  roster: Roster;
  boss?: EnemyId;
  /** HP multiplier for the boss on this row (champion appearances are lighter). */
  bossHp?: number;
  /** Enemy types in this roster that arrive as elite champions (guaranteed loot). */
  champions?: EnemyId[];
}

const R = (row: number, title: string, arena: ArenaKey, cadence: Cadence, roster: Roster, extra: Partial<WaveRow> = {}): WaveRow => ({ row, title, arena, cadence, roster, ...extra });
const F: ArenaKey = 'goblin_forest';
const C: ArenaKey = 'royal_courtyard';
const G: ArenaKey = 'haunted_graveyard';
const D: ArenaKey = 'dragons_lair';

/** The roster table: rows 1–40. Counts are exact, like Robotron's ROM table. */
export const WAVE_TABLE: WaveRow[] = [
  // ── ACT I · Goblin Forest ──
  R(1, 'Goblin Uprising', F, 'standard', { goblin: 22 }),
  R(2, 'Goblin Uprising', F, 'heavy', { goblin: 40, goblin_archer: 8 }),
  R(3, 'Goblin Uprising', F, 'standard', { goblin: 70, goblin_archer: 10, skeleton: 13 }),
  R(4, 'Goblin Uprising', F, 'swarm', { goblin: 80, goblin_archer: 15, skeleton: 20 }),
  R(5, 'The Goblin King', F, 'boss', { goblin: 12 }, { boss: 'goblin_king' }),
  R(6, 'Orc Invasion', F, 'ranged', { orc: 10, goblin: 55, skeleton: 15 }),
  R(7, 'Orc Invasion', F, 'heavy', { orc: 15, goblin: 68, goblin_archer: 15, witch: 3 }),
  R(8, 'Orc Invasion', F, 'ranged', { orc: 20, skeleton: 38, goblin: 60, witch: 4 }),
  R(9, 'Orc Invasion', F, 'swarm', { orc: 28, goblin: 100, goblin_archer: 20, skeleton: 25, witch: 5 }),
  R(10, 'The Grand Witch', F, 'boss', {}, { boss: 'grand_witch' }),
  // ── ACT II · Royal Courtyard ──
  R(11, 'The Royal Army', C, 'standard', { knight: 8, royal_archer: 10, goblin: 40 }),
  R(12, 'The Royal Army', C, 'heavy', { knight: 14, troll: 2, royal_guard: 8, goblin: 30 }),
  R(13, 'The Royal Army', C, 'standard', { royal_guard: 12, royal_archer: 14, knight: 6, orc: 8 }),
  R(14, 'The Royal Army', C, 'swarm', { goblin: 90, imp: 20, royal_archer: 8, knight: 6 }),
  R(15, 'Troll Champions', C, 'champion', { troll: 3, royal_guard: 12, knight: 8 }, { champions: ['troll'] }),
  R(16, 'The Royal Army', C, 'ranged', { royal_archer: 24, witch: 4, royal_guard: 8, knight: 6 }),
  R(17, 'The Royal Army', C, 'heavy', { troll: 4, knight: 16, royal_guard: 12 }),
  R(18, 'The Royal Army', C, 'ranged', { royal_archer: 26, necromancer: 2, skeleton: 20, royal_guard: 8 }),
  R(19, 'The Royal Army', C, 'swarm', { goblin: 110, knight: 12, royal_archer: 16, royal_guard: 12 }),
  R(20, 'The Black Knight', C, 'boss', { knight: 6 }, { boss: 'black_knight' }),
  // ── ACT III · Haunted Graveyard ──
  R(21, 'The Restless Dead', G, 'standard', { skeleton: 40, necromancer: 2, assassin: 4, goblin: 30 }),
  R(22, 'The Restless Dead', G, 'heavy', { troll: 4, skeleton: 30, knight: 10, orc: 10 }),
  R(23, 'The Restless Dead', G, 'standard', { assassin: 8, skeleton: 40, witch: 4, necromancer: 2 }),
  R(24, 'The Restless Dead', G, 'swarm', { skeleton: 90, imp: 30, necromancer: 3 }),
  R(25, 'The Black Knight Rides', G, 'champion', { skeleton: 30, knight: 6 }, { boss: 'black_knight', bossHp: 0.6, champions: ['knight'] }),
  R(26, 'The Restless Dead', G, 'ranged', { necromancer: 5, royal_archer: 20, witch: 5, skeleton: 30 }),
  R(27, 'The Restless Dead', G, 'heavy', { troll: 6, orc: 20, knight: 12, assassin: 6 }),
  R(28, 'The Restless Dead', G, 'ranged', { witch: 8, necromancer: 4, royal_archer: 20, imp: 20 }),
  R(29, 'The Restless Dead', G, 'swarm', { skeleton: 120, goblin: 60, assassin: 10, necromancer: 4 }),
  R(30, 'The Grand Witch Returns', G, 'boss', { necromancer: 3 }, { boss: 'grand_witch' }),
  // ── ACT IV · Dragon's Lair ──
  R(31, 'Dragon Age', D, 'standard', { dragon: 2, orc: 20, goblin: 50, royal_archer: 10 }),
  R(32, 'Dragon Age', D, 'heavy', { dragon: 3, troll: 5, knight: 12 }),
  R(33, 'Dragon Age', D, 'standard', { dragon: 3, assassin: 10, royal_guard: 12, skeleton: 30 }),
  R(34, 'Dragon Age', D, 'swarm', { goblin: 120, imp: 40, dragon: 3 }),
  R(35, 'The Goblin King Returns', D, 'champion', { dragon: 2, goblin: 40 }, { boss: 'goblin_king', bossHp: 0.8, champions: ['dragon'] }),
  R(36, 'Dragon Age', D, 'ranged', { dragon: 4, royal_archer: 24, necromancer: 4, witch: 4 }),
  R(37, 'Dragon Age', D, 'heavy', { dragon: 4, troll: 6, royal_guard: 16, knight: 12 }),
  R(38, 'Dragon Age', D, 'ranged', { dragon: 5, witch: 6, royal_archer: 24, assassin: 8 }),
  R(39, 'Dragon Age', D, 'swarm', { dragon: 5, goblin: 120, skeleton: 60, knight: 12 }),
  R(40, 'The Ancient Dragon', D, 'boss', { dragon: 2 }, { boss: 'ancient_dragon' }),
];

export const KING_ROW: WaveRow = R(KING_WAVE, 'The Mad King', 'kings_throne_room', 'king', { royal_guard: 12 }, { boss: 'mad_king', bossHp: 0.7 });

/** Which table row a wave uses. 1–40 direct; 41–99 loop rows 21–40; 100 King; 101+ chaos (null). */
export function tableRow(wave: number): number | null {
  if (wave <= TABLE_END) return wave;
  if (wave < KING_WAVE) return LOOP_START + ((wave - LOOP_START) % (TABLE_END - LOOP_START + 1));
  return null;
}

/** How many times the player has gone round the 21–40 loop (0 before wave 41). */
export function loopIndex(wave: number): number {
  return wave <= TABLE_END ? 0 : Math.floor((Math.min(wave, KING_WAVE) - LOOP_START) / (TABLE_END - LOOP_START + 1));
}

/** Per-wave behaviour parameters (Robotron's second table). */
export interface WaveParams {
  hpMult: number;
  speedMult: number;
  damageMult: number;
  /** Enemy attack cooldowns are divided by this. */
  attackRate: number;
  /** Spawn burst intervals are multiplied by this. */
  intervalMult: number;
  countMult: number;
  eliteChance: number;
  /** Share of the roster that materialises at random spots when the wave begins. */
  opening: number;
}

const OPENING: Record<Cadence, number> = { standard: 0.4, heavy: 0.3, swarm: 0.5, ranged: 0.35, champion: 0.25, boss: 0.15, king: 0, chaos: 0.45 };

/**
 * The difficulty curve (v1.0 retune: players out-scaled the old one, which only reached 1.5x enemy
 * health by wave 40). Health rises on a gentle quadratic through the hand-built table (about 1.5x at
 * wave 10, 2.3x at 20, 4.3x at 40) and keeps multiplying on each loop and into Eternal Chaos. Damage,
 * speed, attack rate, spawn pace, head count and elite odds all climb from the start.
 * Co-op crews (2-4 heroes) face tougher, bigger hordes: see CREW.
 */
export const CREW = { hpPerHero: 0.5, countPerHero: 0.3 };

/** THE MADNESS (waves 90-99): on top of the normal curve, and rising through all ten waves. */
export const MADNESS = { hpStart: 1.6, hpPerWave: 0.12, damage: 1.35, speed: 0.12, attackRate: 1.25, interval: 0.8, count: 1.3, elite: 0.6 };

/** 0 outside the Madness, 1..10 through waves 90..99. */
export function madnessLevel(wave: number): number {
  return wave >= MADNESS_START && wave < KING_WAVE ? wave - MADNESS_START + 1 : 0;
}

export function waveParams(wave: number, cadence: Cadence = 'standard', crew = 1): WaveParams {
  const w = Math.max(1, wave);
  const L = loopIndex(w);
  const chaos = Math.max(0, w - KING_WAVE);
  const t = Math.min(w, TABLE_END) - 1;
  const extra = Math.max(0, Math.min(4, crew) - 1);
  const m = madnessLevel(w);
  const M = MADNESS;
  return {
    hpMult: (1 + 0.05 * t + 0.0009 * t * t) * (1 + 0.3 * L) * (1 + 0.06 * chaos) * (1 + CREW.hpPerHero * extra) * (m ? M.hpStart + M.hpPerWave * (m - 1) : 1),
    speedMult: Math.min(1.6, 1 + 0.006 * (w - 1)) + (m ? M.speed : 0),
    damageMult: Math.min(4, 1 + 0.022 * (w - 1)) * (m ? M.damage : 1),
    attackRate: Math.min(2, 1 + 0.008 * (w - 1)) * (m ? M.attackRate : 1),
    intervalMult: Math.max(0.4, 1 - 0.006 * (w - 1)) * (m ? M.interval : 1),
    countMult: (1 + Math.min(0.4, 0.01 * (w - 1)) + Math.min(0.6, 0.03 * L) + Math.min(1, 0.02 * chaos)) * (1 + CREW.countPerHero * extra) * (m ? M.count : 1),
    eliteChance: m ? M.elite : w <= 4 ? 0 : Math.min(0.45, 0.03 + 0.005 * (w - 5)),
    opening: w === 1 ? 0.3 : OPENING[cadence],
  };
}

/** Robotron rotated its border colour every wave; we do too. */
const BORDER_COLORS = [0x9b5cff, 0xffc83d, 0x6ad8ff, 0xff8a1c, 0x6cd040, 0xff5ad8, 0xff4a5a, 0xe8fbff];
/**
 * Livestock to rescue each wave (Robotron's family table, but cows and chickens).
 * Swarm waves bring the most, boss waves a few; each pass of the loop adds more.
 */
export const LIVESTOCK = {
  base: { standard: 5, heavy: 5, swarm: 7, ranged: 5, champion: 6, boss: 3, king: 8, chaos: 6 } as Record<Cadence, number>,
  perLoop: 1,
  max: 10,
  /** Robotron's escalating rescue bonus: 1000, 2000 ... capped, reset each wave. */
  bonusStep: 1000,
  bonusMax: 5000,
  farmSavedBonus: 5000,
};

export function livestockFor(wave: number, cadence: Cadence): { cows: number; chickens: number } {
  if (wave === KING_WAVE) return { cows: 3, chickens: 5 };
  let n = wave === 1 ? 3 : wave === 2 ? 4 : LIVESTOCK.base[cadence];
  if (wave > TABLE_END) n += Math.min(3, Math.floor((wave - TABLE_END - 1) / (TABLE_END - LOOP_START + 1)) + 1) * LIVESTOCK.perLoop;
  n = Math.min(LIVESTOCK.max, n);
  const cows = Math.max(1, Math.round(n * 0.4));
  return { cows, chickens: n - cows };
}

export function waveTint(wave: number): number {
  return BORDER_COLORS[(wave - 1) % BORDER_COLORS.length];
}

export interface SpawnGroup {
  enemy: EnemyId;
  count: number;
  burst: number;
  interval: number;
  delay: number;
  entry: EntryKind;
  eliteChance?: number;
}

export interface WaveDef {
  wave: number;
  row: number | null;
  title: string;
  arena: ArenaKey;
  cadence: Cadence;
  boss?: EnemyId;
  bossHp: number;
  champions: EnemyId[];
  /** Enemies that materialise at random places when the wave begins. */
  opening: { enemy: EnemyId; count: number }[];
  /** The rest, streamed in from the entrances. */
  groups: SpawnGroup[];
  params: WaveParams;
  /** Legacy alias for params.hpMult. */
  hpScale: number;
  tint: number;
}

/** Where each enemy type prefers to come from, and how many per burst. */
const ENTRY: Partial<Record<EnemyId, { entry: EntryKind; burst: number; interval: number }>> = {
  goblin: { entry: 'edge', burst: 8, interval: 1.6 },
  goblin_archer: { entry: 'gate', burst: 3, interval: 3.2 },
  skeleton: { entry: 'burrow', burst: 5, interval: 2.6 },
  orc: { entry: 'gate', burst: 3, interval: 3.8 },
  witch: { entry: 'portal', burst: 1, interval: 6.5 },
  imp: { entry: 'portal', burst: 6, interval: 2.4 },
  knight: { entry: 'gate', burst: 3, interval: 3.6 },
  royal_archer: { entry: 'edge', burst: 4, interval: 3.2 },
  royal_guard: { entry: 'gate', burst: 4, interval: 5 },
  troll: { entry: 'gate', burst: 1, interval: 7 },
  assassin: { entry: 'warp', burst: 2, interval: 4.5 },
  necromancer: { entry: 'portal', burst: 1, interval: 7 },
  dragon: { entry: 'edge', burst: 1, interval: 6.5 },
};

/** Never materialised inside the arena at wave start (they make an entrance). */
const NO_OPENING = new Set<EnemyId>(['dragon', 'troll', 'royal_guard', 'king_captain', 'necromancer', 'witch']);

function buildWave(wave: number, row: WaveRow, rng: Rng, arena: ArenaKey = row.arena, crew = 1): WaveDef {
  const params = waveParams(wave, row.cadence, crew);
  const opening: WaveDef['opening'] = [];
  const groups: SpawnGroup[] = [];
  let delay = 0;
  for (const [id, base] of Object.entries(row.roster) as [EnemyId, number][]) {
    const count = Math.max(1, Math.round(base * params.countMult));
    const e = ENTRY[id] ?? { entry: 'edge' as EntryKind, burst: 4, interval: 3 };
    const open = NO_OPENING.has(id) ? 0 : Math.floor(count * params.opening);
    if (open > 0) opening.push({ enemy: id, count: open });
    const rest = count - open;
    if (rest > 0) {
      groups.push({ enemy: id, count: rest, burst: e.burst, interval: e.interval * params.intervalMult, delay, entry: e.entry, eliteChance: params.eliteChance });
      delay += rng.range(0.8, 2.4);
    }
  }
  return {
    wave, row: row.row <= TABLE_END ? row.row : null, title: row.title, arena, cadence: row.cadence, boss: row.boss,
    // Bosses take three quarters of the health ramp, so late bosses stay a fight, not a sponge.
    bossHp: (row.bossHp ?? 1) * (1 + (params.hpMult - 1) * 0.75),
    champions: row.champions ?? [], opening, groups, params, hpScale: params.hpMult, tint: waveTint(wave),
  };
}

const CHAOS_BOSSES: EnemyId[] = ['black_knight', 'ancient_dragon', 'grand_witch', 'goblin_king'];

/** Eternal Chaos: two random rows smashed together, bosses every 10th wave. */
function chaosWave(wave: number, rng: Rng, crew = 1): WaveDef {
  const a = WAVE_TABLE[rng.int(10, TABLE_END - 1)];
  const b = WAVE_TABLE[rng.int(10, TABLE_END - 1)];
  const roster: Roster = {};
  for (const r of [a.roster, b.roster]) for (const [k, v] of Object.entries(r) as [EnemyId, number][]) roster[k] = Math.round(((roster[k] ?? 0) + v) * 0.75);
  const boss = wave % 10 === 0 ? rng.pick(CHAOS_BOSSES) : undefined;
  const row = R(wave, boss ? 'Eternal Chaos · Boss' : 'Eternal Chaos', 'eternal_void', boss ? 'boss' : 'chaos', roster, { boss, champions: wave % 5 === 0 && !boss ? [rng.pick(Object.keys(roster) as EnemyId[])] : [] });
  return buildWave(wave, row, rng, 'eternal_void', crew);
}

/** `crew` = heroes in the arena (co-op); 1 for solo. */
export function getWave(wave: number, rng: Rng, crew = 1): WaveDef {
  if (wave === KING_WAVE) return buildWave(wave, KING_ROW, rng, KING_ROW.arena, crew);
  if (wave > KING_WAVE) return chaosWave(wave, rng, crew);
  const row = WAVE_TABLE[tableRow(wave)! - 1];
  return buildWave(wave, row, rng, row.arena, crew);
}

/** Required (non-summon) enemies in a wave, boss included. */
export function requiredCount(def: WaveDef): number {
  return def.opening.reduce((n, o) => n + o.count, 0) + def.groups.reduce((n, g) => n + g.count, 0) + (def.boss ? 1 : 0);
}
