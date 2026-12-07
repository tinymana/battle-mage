import type { EnemyId } from './types';

export type Behavior = 'swarm' | 'archer' | 'brute' | 'skeleton' | 'witch' | 'imp' | 'goblin_king' | 'grand_witch' | 'illusion';

export interface EnemyDef {
  id: EnemyId;
  name: string;
  behavior: Behavior;
  sprite: string;
  hp: number;
  speed: number;
  radius: number;
  /** Contact damage. */
  damage: number;
  /** Seconds between contact hits. */
  attackCooldown: number;
  xp: number;
  score: number;
  /** Push resistance: 1 = normal, higher = harder to shove. */
  mass: number;
  boss?: boolean;
  /** Excluded from the wave-completion count (summons, illusions). */
  summon?: boolean;
  /** Free-form tunables read by the behaviour. */
  params?: Record<string, number>;
  lore: string;
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  goblin: {
    id: 'goblin', name: 'Goblin', behavior: 'swarm', sprite: 'goblin',
    hp: 14, speed: 68, radius: 6, damage: 8, attackCooldown: 0.8, xp: 2, score: 10, mass: 1,
    lore: 'Fast, cowardly and numerous. Goblins swarm in packs and try to cut off your escape.',
  },
  goblin_archer: {
    id: 'goblin_archer', name: 'Goblin Archer', behavior: 'archer', sprite: 'goblin_archer',
    hp: 12, speed: 50, radius: 6, damage: 6, attackCooldown: 1, xp: 3, score: 20, mass: 1,
    params: { range: 125, drawTime: 0.7, reload: 2.0, arrowSpeed: 165, arrowDamage: 9 },
    lore: 'Keeps its distance. Watch for the red aim line — the arrow follows it.',
  },
  orc: {
    id: 'orc', name: 'Orc', behavior: 'brute', sprite: 'orc',
    hp: 80, speed: 36, radius: 10, damage: 16, attackCooldown: 1.1, xp: 9, score: 60, mass: 4,
    params: { smashRange: 36, smashRadius: 40, windup: 0.75, smashDamage: 24, cooldown: 2.6 },
    lore: 'Slow and brutal. Raises its axe before a ground smash — step out of the red circle.',
  },
  skeleton: {
    id: 'skeleton', name: 'Skeleton', behavior: 'skeleton', sprite: 'skeleton',
    hp: 24, speed: 46, radius: 7, damage: 11, attackCooldown: 0.9, xp: 4, score: 30, mass: 1.5,
    params: { reassembleTime: 3.2, reassembleHp: 0.6 },
    lore: 'Falls apart when slain... then pulls itself back together once. Smash the bone pile to stop it.',
  },
  witch: {
    id: 'witch', name: 'Witch', behavior: 'witch', sprite: 'witch',
    hp: 42, speed: 42, radius: 8, damage: 8, attackCooldown: 1, xp: 12, score: 100, mass: 1.5,
    params: { range: 140, curseCooldown: 3.1, castTime: 0.6, orbSpeed: 78, orbDamage: 12, summonCooldown: 9, summonCount: 3, blinkCooldown: 4.5 },
    lore: 'Curses you from afar (slower, more vulnerable) and summons imps. Blinks away if you get close.',
  },
  imp: {
    id: 'imp', name: 'Imp', behavior: 'imp', sprite: 'imp',
    hp: 7, speed: 84, radius: 5, damage: 5, attackCooldown: 0.7, xp: 1, score: 5, mass: 0.6, summon: true,
    lore: 'A shrieking little familiar summoned by witches. Fragile but quick.',
  },
  illusion: {
    id: 'illusion', name: 'Illusion', behavior: 'illusion', sprite: 'grand_witch',
    hp: 1, speed: 0, radius: 11, damage: 0, attackCooldown: 99, xp: 0, score: 50, mass: 99, summon: true,
    lore: 'A mirror-image of the Grand Witch. Pops with a single hit.',
  },
  goblin_king: {
    id: 'goblin_king', name: 'Goblin King', behavior: 'goblin_king', sprite: 'goblin_king',
    hp: 2800, speed: 44, radius: 15, damage: 20, attackCooldown: 1, xp: 60, score: 5000, mass: 40, boss: true,
    params: { leapWindup: 0.95, leapDamage: 30, leapRadius: 46, shockwaveBullets: 10, summonCount: 8 },
    lore: 'Self-crowned ruler of the goblin warrens. Leaps across the arena and calls his horde.',
  },
  grand_witch: {
    id: 'grand_witch', name: 'Grand Witch', behavior: 'grand_witch', sprite: 'grand_witch',
    hp: 5200, speed: 38, radius: 12, damage: 14, attackCooldown: 1, xp: 90, score: 8000, mass: 40, boss: true,
    params: { zoneDamage: 22, boltDamage: 11, boltSpeed: 105 },
    lore: 'The King\'s court sorceress. Splits into illusions, curses the ground and summons creatures.',
  },
};

/** Elite modifiers applied to regular enemies in later waves. */
export interface EliteMod {
  id: 'swift' | 'hulking' | 'splitting';
  name: string;
  hpMult: number;
  speedMult: number;
  scale: number;
  tint: number;
}

export const ELITE_MODS: EliteMod[] = [
  { id: 'swift', name: 'Swift', hpMult: 1.6, speedMult: 1.45, scale: 1.05, tint: 0x8affff },
  { id: 'hulking', name: 'Hulking', hpMult: 3, speedMult: 0.85, scale: 1.35, tint: 0xffb060 },
  { id: 'splitting', name: 'Splitting', hpMult: 1.8, speedMult: 1, scale: 1.15, tint: 0xd890ff },
];
