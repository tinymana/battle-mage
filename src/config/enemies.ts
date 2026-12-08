import type { EnemyId } from './types';

export type Behavior =
  | 'swarm' | 'archer' | 'brute' | 'skeleton' | 'witch' | 'imp' | 'goblin_king' | 'grand_witch' | 'illusion'
  | 'knight' | 'royal_archer' | 'royal_guard' | 'troll' | 'assassin' | 'necromancer' | 'dragon'
  | 'black_knight' | 'ancient_dragon' | 'mad_king';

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
  /** Flies: ignores walls, ground hazards and separation. */
  flying?: boolean;
  /** Blocks frontal projectiles (fraction of damage blocked within the shield arc). */
  shield?: number;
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
  knight: {
    id: 'knight', name: 'Knight', behavior: 'knight', sprite: 'knight',
    hp: 80, speed: 40, radius: 8, damage: 14, attackCooldown: 1, xp: 10, score: 80, mass: 3, shield: 0.85,
    params: { chargeRange: 120, windup: 0.7, chargeSpeed: 215, chargeTime: 0.6, cooldown: 4.2, chargeDamage: 20 },
    lore: 'Holds a shield toward you that turns most spells aside. Hit him from the side, or dodge the charge and strike his back.',
  },
  royal_archer: {
    id: 'royal_archer', name: 'Royal Archer', behavior: 'royal_archer', sprite: 'royal_archer',
    hp: 24, speed: 52, radius: 6, damage: 6, attackCooldown: 1, xp: 5, score: 40, mass: 1,
    params: { range: 150, drawTime: 0.55, reload: 2.6, volley: 3, arrowSpeed: 215, arrowDamage: 10 },
    lore: 'Trained marksmen. They aim where you are going and loose three arrows at a time.',
  },
  royal_guard: {
    id: 'royal_guard', name: 'Royal Guard', behavior: 'royal_guard', sprite: 'royal_guard',
    hp: 64, speed: 44, radius: 8, damage: 12, attackCooldown: 1, xp: 8, score: 70, mass: 3, shield: 0.7,
    params: { thrustRange: 34, windup: 0.45, thrustDamage: 16, cooldown: 2.2 },
    lore: 'The King\'s elite march in shielded formation and thrust their spears in unison. Break the line.',
  },
  troll: {
    id: 'troll', name: 'Troll', behavior: 'troll', sprite: 'troll',
    hp: 280, speed: 30, radius: 13, damage: 24, attackCooldown: 1.2, xp: 22, score: 150, mass: 8,
    params: { regen: 0.05, regenDelay: 2, smashRange: 42, smashRadius: 50, windup: 0.95, smashDamage: 30, cooldown: 3 },
    lore: 'A regenerating tank. Keep the pressure on, or burn it: fire stops the healing.',
  },
  assassin: {
    id: 'assassin', name: 'Assassin', behavior: 'assassin', sprite: 'assassin',
    hp: 32, speed: 72, radius: 6, damage: 16, attackCooldown: 0.8, xp: 9, score: 90, mass: 1,
    params: { cloak: 2.4, windup: 0.45, dashSpeed: 270, dashTime: 0.26, dashDamage: 22 },
    lore: 'Fades from sight and reappears to strike. Watch for the shimmer and the red line.',
  },
  necromancer: {
    id: 'necromancer', name: 'Necromancer', behavior: 'necromancer', sprite: 'necromancer',
    hp: 54, speed: 38, radius: 8, damage: 8, attackCooldown: 1, xp: 14, score: 120, mass: 1.5,
    params: { range: 150, raiseCooldown: 7, raiseCount: 3, boltCooldown: 2.8, boltSpeed: 90, boltDamage: 11 },
    lore: 'Raises the fallen as skeletons. Green circles mark the graves about to open. Kill him first.',
  },
  dragon: {
    id: 'dragon', name: 'Dragon', behavior: 'dragon', sprite: 'dragon',
    hp: 150, speed: 58, radius: 12, damage: 16, attackCooldown: 1, xp: 26, score: 220, mass: 6, flying: true,
    params: { orbit: 115, windup: 0.8, breath: 1, range: 95, cooldown: 4, breathDps: 26 },
    lore: 'Flies over walls and lava alike. When its jaws glow, get out of the cone.',
  },
  king_captain: {
    id: 'king_captain', name: 'Royal Captain', behavior: 'royal_guard', sprite: 'royal_guard',
    hp: 520, speed: 46, radius: 9, damage: 16, attackCooldown: 1, xp: 30, score: 800, mass: 6, shield: 0.6,
    params: { thrustRange: 36, windup: 0.4, thrustDamage: 20, cooldown: 1.8 },
    lore: 'The four captains who hold the Mad King\'s barrier. Fell them all to reach the throne.',
  },
  black_knight: {
    id: 'black_knight', name: 'Black Knight', behavior: 'black_knight', sprite: 'black_knight',
    hp: 7000, speed: 50, radius: 13, damage: 22, attackCooldown: 1, xp: 120, score: 12000, mass: 40, boss: true, shield: 0.85,
    params: { chargeSpeed: 260, sweepDamage: 32, chargeDamage: 30 },
    lore: 'The King\'s champion. An iron wall of a shield, devastating charges and a sword that sweeps the field.',
  },
  ancient_dragon: {
    id: 'ancient_dragon', name: 'Ancient Dragon', behavior: 'ancient_dragon', sprite: 'ancient_dragon',
    hp: 10000, speed: 46, radius: 20, damage: 24, attackCooldown: 1, xp: 180, score: 20000, mass: 60, boss: true, flying: true,
    params: { breathDps: 34, diveDamage: 40 },
    lore: 'Woken from a thousand-year sleep. Rivers of fire, burning ground and death from the sky.',
  },
  mad_king: {
    id: 'mad_king', name: 'The Mad King', behavior: 'mad_king', sprite: 'mad_king',
    hp: 14000, speed: 54, radius: 14, damage: 26, attackCooldown: 1, xp: 600, score: 100000, mass: 80, boss: true,
    params: { corruptHp: 20000 },
    lore: 'Went mad the night the star fell, and outlawed magic by morning. Something is whispering to him.',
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
