import type { Mods, SpellId, Stats } from './types';

export interface WizardClass {
  id: string;
  name: string;
  /** Free from the start (the Battle Mage); everyone else is unlocked. */
  available: boolean;
  startingSpell: SpellId;
  /** Added on top of PLAYER_BASE. */
  statBonus: Partial<Stats>;
  /** Permanent modifiers (stack with skill nodes and gear). */
  mods?: Mods;
  passiveName: string;
  passiveDesc: string;
  /** Hi-res atlas key. */
  sprite: string;
  /** Tint for the pixel-art fallback sprite (HD art off). */
  tint?: number;
  /** Short pitch for the hero picker. */
  blurb: string;
  /** Unlock: earn this achievement, or buy it outright with Arcane Essence. */
  unlock?: { achievement: string; essence: number; hint: string };
}

export const CLASSES: WizardClass[] = [
  {
    id: 'battle_mage',
    name: 'Battle Mage',
    available: true,
    startingSpell: 'magic_missile',
    statBonus: {},
    passiveName: 'Arcane Versatility',
    passiveDesc: '+6% spell damage for every discipline you have invested in (hybrid builds hit harder).',
    sprite: 'wizard',
    blurb: 'The last free Battle Mage. Balanced, and the best at mixing schools of magic.',
  },
  {
    id: 'wizard',
    name: 'Wizard',
    available: false,
    startingSpell: 'arcane_barrage',
    statBonus: { maxHealth: -15, maxMana: 50, manaRegen: 2.5, cooldownReduction: 0.15 },
    mods: { arcaneDamage: 0.1 },
    passiveName: 'Archmage',
    passiveDesc: '+50 mana, faster mana regen, abilities recharge 15% faster, +10% arcane damage. Less health.',
    sprite: 'hero_wizard',
    tint: 0x9fb4ff,
    blurb: 'A glass cannon who lives on spells. Fans of seeking missiles and the shortest cooldowns.',
    unlock: { achievement: 'witch_hunt', essence: 250, hint: 'Defeat the Grand Witch (wave 10)' },
  },
  {
    id: 'ranger',
    name: 'Ranger',
    available: false,
    startingSpell: 'hunter_arrow',
    statBonus: { moveSpeed: 10, critChance: 0.08, projectileSpeed: 0.15, pickupRadius: 8 },
    mods: { natureDamage: 0.1 },
    passiveName: "Hunter's Eye",
    passiveDesc: '+8% crit chance, faster feet and arrows, longer pickup reach, +10% nature damage.',
    sprite: 'hero_ranger',
    tint: 0xa8ff8a,
    blurb: 'Fastest feet, fastest arrows. Kite the horde and shoot straight through it.',
    unlock: { achievement: 'shepherd', essence: 450, hint: 'Rescue 100 animals (all runs)' },
  },
  {
    id: 'knight',
    name: 'Knight',
    available: false,
    startingSpell: 'holy_wave',
    statBonus: { maxHealth: 70, armor: 25, moveSpeed: -8, healthRegen: 0.6 },
    mods: { thorns: 2 },
    passiveName: 'Bulwark',
    passiveDesc: '+70 health, +25 armor and regeneration. Every hit you take blasts thorns back. A little slower.',
    sprite: 'hero_knight',
    tint: 0xffe08a,
    blurb: 'Built like a wall. Short-range sword waves that cut through whole crowds.',
    unlock: { achievement: 'black_knight', essence: 700, hint: 'Defeat the Black Knight (wave 20)' },
  },
  {
    id: 'necromancer',
    name: 'Necromancer',
    available: false,
    startingSpell: 'soul_skull',
    statBonus: { maxHealth: 15 },
    mods: { soulHarvest: 2, lifeSteal: 1, darkDamage: 0.1 },
    passiveName: 'Soul Harvest',
    passiveDesc: 'Kills store souls that boost your damage until you are hit. Drains life on hit, +10% dark damage. Raised dead join you on kills.',
    sprite: 'hero_necro',
    tint: 0x9aff9a,
    blurb: 'Slow hunting skulls, stolen life, and the dead rising to fight beside you.',
    unlock: { achievement: 'dragon_slayer', essence: 1100, hint: 'Defeat the Ancient Dragon (wave 40)' },
  },
];

export const VERSATILITY_BONUS = 0.06;

/** Is this hero playable in solo with this save? */
export function heroUnlocked(id: string, owned: string[]): boolean {
  const c = CLASSES.find((k) => k.id === id);
  return !!c && (c.available || owned.includes(id));
}
