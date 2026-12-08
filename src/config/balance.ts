/**
 * Central balancing values. Tune the game here — no gameplay logic should
 * hard-code numbers that a designer might want to change.
 */
import type { Stats, StatKey } from './types';

/** Logical arena resolution (pixels). The canvas is scaled to fit the device. */
export const ARENA = {
  width: 480,
  height: 240,
  /** Wall thickness of the procedural pixel arenas. */
  wall: 14,
  /** Walkable insets, matched to the painted arenas' wall bases (3/4 view: the top wall is tallest). */
  wallX: 28,
  wallTop: 28,
  wallBottom: 28,
};

export const PLAYER_BASE: Stats = {
  maxHealth: 100,
  maxMana: 100,
  spellPower: 1,
  castSpeed: 1,
  moveSpeed: 96,
  critChance: 0.05,
  critDamage: 1.6,
  armor: 0,
  manaRegen: 5,
  healthRegen: 0.4,
  cooldownReduction: 0,
  projectileSpeed: 1,
  area: 1,
  luck: 0,
  xpGain: 1,
  pickupRadius: 34,
};

/** Added to base stats on every level gained. */
export const LEVEL_GROWTH: Partial<Stats> = {
  maxHealth: 6,
  maxMana: 4,
  spellPower: 0.02,
  healthRegen: 0.04,
  manaRegen: 0.15,
};

export function xpToNext(level: number): number {
  return Math.round(8 + level * 7 + Math.pow(level, 1.75) * 1.6);
}

/** Hard caps keep stacked bonuses sane. */
export const STAT_CAPS: Partial<Stats> = {
  critChance: 0.75,
  cooldownReduction: 0.6,
  moveSpeed: 190,
};

export interface StatInfo {
  label: string;
  short: string;
  fmt: 'flat' | 'pct' | 'mult' | 'rate';
  help: string;
}

export const STAT_INFO: Record<StatKey, StatInfo> = {
  maxHealth: { label: 'Health', short: 'HP', fmt: 'flat', help: 'Maximum health.' },
  maxMana: { label: 'Mana', short: 'MP', fmt: 'flat', help: 'Maximum mana for spells.' },
  spellPower: { label: 'Spell Power', short: 'POW', fmt: 'mult', help: 'Multiplies all spell damage.' },
  castSpeed: { label: 'Casting Speed', short: 'CAST', fmt: 'mult', help: 'Multiplies how fast spells fire.' },
  moveSpeed: { label: 'Movement Speed', short: 'SPD', fmt: 'flat', help: 'Pixels per second.' },
  critChance: { label: 'Critical Chance', short: 'CRIT', fmt: 'pct', help: 'Chance for a hit to critically strike.' },
  critDamage: { label: 'Critical Damage', short: 'CDMG', fmt: 'mult', help: 'Damage multiplier on critical hits.' },
  armor: { label: 'Armor', short: 'ARM', fmt: 'flat', help: 'Damage taken x 100/(100+armor).' },
  manaRegen: { label: 'Mana Regen', short: 'MP/s', fmt: 'rate', help: 'Mana restored per second.' },
  healthRegen: { label: 'Health Regen', short: 'HP/s', fmt: 'rate', help: 'Health restored per second.' },
  cooldownReduction: { label: 'Cooldown Reduction', short: 'CDR', fmt: 'pct', help: 'Shortens ability cooldowns (max 60%).' },
  projectileSpeed: { label: 'Projectile Speed', short: 'PSPD', fmt: 'mult', help: 'Multiplies projectile velocity.' },
  area: { label: 'Area of Effect', short: 'AREA', fmt: 'mult', help: 'Multiplies the radius of area spells.' },
  luck: { label: 'Luck', short: 'LUCK', fmt: 'flat', help: 'Improves gold and crystal drops.' },
  xpGain: { label: 'Experience Gain', short: 'XP', fmt: 'mult', help: 'Multiplies experience collected.' },
  pickupRadius: { label: 'Pickup Radius', short: 'PICK', fmt: 'flat', help: 'Distance at which crystals fly to you.' },
};

export const PLAYER = {
  radius: 6,
  /** Higher = snappier. Velocity approaches target at this rate (1/s). */
  acceleration: 26,
  hurtInvulnerability: 0.55,
  dash: { distance: 74, duration: 0.15, cooldown: 1.0, invulnerability: 0.24 },
  /** Out-of-mana fallback casts this spell from the primary slot. */
  fallbackSpell: 'magic_missile' as const,
};

/** Panic Meter — the signature mechanic. All values tunable. */
export const PANIC = {
  max: 100,
  duration: 8,
  damageMult: 2,
  cooldownRecoveryMult: 3,
  removeManaCosts: true,
  moveSpeedMult: 1.35,
  fill: {
    surroundRadius: 58,
    surroundMinEnemies: 4,
    /** Per second, per enemy beyond the minimum, while surrounded. */
    surroundPerEnemyPerSec: 1.1,
    surroundMaxPerSec: 14,
    closeKillRadius: 46,
    closeKill: 2.2,
    nearMissRadius: 15,
    nearMiss: 7,
    /** Melee telegraphs (orc smashes, boss leaps) dodged by a small margin. */
    meleeNearMiss: 9,
    lowHealthThreshold: 0.25,
    lowHealthPerSec: 7,
  },
  /** Slow drain when not in danger, so the meter rewards sustained risk. */
  idleDecayPerSec: 1.2,
  idleDecayDelay: 4,
};

export const SCORING = {
  /** Seconds between kills before the streak resets. */
  streakWindow: 2.2,
  /** Every N streak kills adds `multiplierStep` to the multiplier. */
  killsPerStep: 12,
  multiplierStep: 0.5,
  maxMultiplier: 8,
  /** Kills inside this window count as a multi-kill (DOUBLE, TRIPLE...). */
  multiKillWindow: 0.3,
  massacreKills: 12,
  waveClearBonusPerWave: 400,
  bossBonus: 5000,
  noDamageWaveBonus: 1500,
  goldScore: 25,
  /** Robotron extra lives: spare lives at the start, a new one every N points, max in stock. */
  startLives: 1,
  extraLifeEvery: 50000,
  maxLives: 5,
  /** Seconds of invulnerability after using a life. */
  reviveInvuln: 3,
};

export const WAVES = {
  /** Seconds of recovery between waves (timer pauses while the skill tree is open). */
  recoverySeconds: 14,
  bossRecoverySeconds: 18,
  /** Spawns are deferred while this many enemies are alive (scaled to the floor in game/waves.ts). */
  maxAlive: 280,
  telegraphTime: 0.85,
  firstWaveDelay: 1.5,
};

export const ENTRANCES = {
  /** Gate positions as fractions of the arena (x, y). */
  gates: [
    [0.5, 0],
    [0.5, 1],
    [0, 0.5],
    [1, 0.5],
  ] as [number, number][],
  minPortalDistanceFromPlayer: 96,
};

export const DROPS = {
  goldChance: 0.09,
  goldPerLuck: 0.004,
  healthOrbChance: 0.012,
  bigCrystalLuckBonus: 0.01,
  crystalLifetime: 40,
  magnetSpeed: 320,
};

export const ESSENCE = {
  perScore: 1 / 1500,
  perWave: 2,
  perBoss: 12,
};

export const CURSE = {
  duration: 4,
  moveSpeedMult: 0.75,
  damageTakenMult: 1.25,
};

/**
 * Render scale: the world stays 480x240 but is drawn at RENDER_SCALE x detail so
 * hi-res art shows every pixel. ?rs=1..4 overrides (tests use lower scales).
 */
function forcedScale(): number {
  try {
    const q = Number(new URLSearchParams(location.search).get('rs'));
    if (q >= 1 && q <= 4) return Math.round(q);
  } catch {
    /* no location in tests */
  }
  return 0;
}
/** Set when ?rs= pins the scale (no automatic downgrade). */
export const RENDER_SCALE_FORCED = forcedScale() > 0;
export const RENDER_SCALE = forcedScale() || 4;
