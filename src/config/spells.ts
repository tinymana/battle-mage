import type { DisciplineId, Element, SpellId } from './types';

export type SpellKind = 'bolt' | 'ability' | 'ultimate';

export interface SpellDef {
  id: SpellId;
  name: string;
  element: Element;
  kind: SpellKind;
  discipline: DisciplineId | null;
  /** Bolts: casts per second at castSpeed 1. Abilities/ultimates: cooldown seconds. */
  rate?: number;
  cooldown?: number;
  manaCost: number;
  damage: number;
  /** Extra damage per rank above 1, as a fraction of base damage. */
  damagePerRank: number;
  speed?: number;
  radius?: number;
  count?: number;
  spreadDeg?: number;
  pierce?: number;
  duration?: number;
  /** Projectile lifetime in seconds. */
  life?: number;
  color: number;
  desc: string;
}

export const SPELLS: Record<SpellId, SpellDef> = {
  magic_missile: {
    id: 'magic_missile',
    name: 'Magic Missile',
    element: 'arcane',
    kind: 'bolt',
    discipline: null,
    rate: 4.2,
    manaCost: 0,
    damage: 9,
    damagePerRank: 0.2,
    speed: 270,
    radius: 3,
    life: 1.4,
    color: 0xc98bff,
    desc: 'A free, rapid arcane dart that gently seeks its target. Always available when mana runs dry.',
  },
  fireball: {
    id: 'fireball',
    name: 'Fireball',
    element: 'fire',
    kind: 'bolt',
    discipline: 'fire',
    rate: 2.6,
    manaCost: 2.5,
    damage: 19,
    damagePerRank: 0.22,
    speed: 215,
    radius: 5,
    life: 1.6,
    color: 0xff8a1c,
    desc: 'Hurls a heavy ball of flame.',
  },
  flame_wall: {
    id: 'flame_wall',
    name: 'Flame Wall',
    element: 'fire',
    kind: 'ability',
    discipline: 'fire',
    cooldown: 7,
    manaCost: 22,
    damage: 22,
    damagePerRank: 0.25,
    radius: 9,
    count: 9,
    duration: 4,
    color: 0xff6a1c,
    desc: 'Raises a wall of fire across your aim that burns anything crossing it (damage per second).',
  },
  flamethrower: {
    id: 'flamethrower',
    name: 'Flamethrower',
    element: 'fire',
    kind: 'ability',
    discipline: 'fire',
    cooldown: 8,
    manaCost: 26,
    damage: 48,
    damagePerRank: 0.25,
    radius: 78,
    spreadDeg: 38,
    duration: 1.6,
    color: 0xffb020,
    desc: 'Unleashes a roaring cone of flame that follows your aim (damage per second).',
  },
  meteor_shower: {
    id: 'meteor_shower',
    name: 'Meteor Shower',
    element: 'fire',
    kind: 'ultimate',
    discipline: 'fire',
    cooldown: 45,
    manaCost: 50,
    damage: 70,
    damagePerRank: 0.35,
    radius: 30,
    count: 16,
    duration: 3,
    color: 0xff5a10,
    desc: 'Calls down a storm of telegraphed meteors on the horde.',
  },
  ice_shards: {
    id: 'ice_shards',
    name: 'Ice Shards',
    element: 'frost',
    kind: 'bolt',
    discipline: 'frost',
    rate: 2.3,
    manaCost: 2.5,
    damage: 8,
    damagePerRank: 0.22,
    speed: 290,
    radius: 3,
    count: 3,
    spreadDeg: 16,
    pierce: 1,
    life: 1.1,
    color: 0x7fe6ff,
    desc: 'Fires a fan of piercing ice shards.',
  },
  frost_nova: {
    id: 'frost_nova',
    name: 'Frost Nova',
    element: 'frost',
    kind: 'ability',
    discipline: 'frost',
    cooldown: 6.5,
    manaCost: 20,
    damage: 20,
    damagePerRank: 0.25,
    radius: 72,
    duration: 1.5,
    color: 0xaaf0ff,
    desc: 'Blasts frost outward from you, damaging and freezing nearby enemies.',
  },
  blizzard: {
    id: 'blizzard',
    name: 'Blizzard',
    element: 'frost',
    kind: 'ability',
    discipline: 'frost',
    cooldown: 10,
    manaCost: 30,
    damage: 26,
    damagePerRank: 0.25,
    radius: 60,
    duration: 5,
    color: 0xd8f6ff,
    desc: 'Summons a freezing storm where you aim, chilling and shredding enemies inside (damage per second).',
  },
  absolute_zero: {
    id: 'absolute_zero',
    name: 'Absolute Zero',
    element: 'frost',
    kind: 'ultimate',
    discipline: 'frost',
    cooldown: 45,
    manaCost: 50,
    damage: 45,
    damagePerRank: 0.35,
    duration: 3.2,
    color: 0xe8fbff,
    desc: 'Freezes every enemy on the battlefield solid. Frozen enemies take bonus damage.',
  },
  lightning_bolt: {
    id: 'lightning_bolt',
    name: 'Lightning Bolt',
    element: 'lightning',
    kind: 'bolt',
    discipline: 'lightning',
    rate: 3.4,
    manaCost: 2,
    damage: 12,
    damagePerRank: 0.22,
    speed: 520,
    radius: 3,
    life: 0.75,
    color: 0x6ad8ff,
    desc: 'A blindingly fast bolt of lightning.',
  },
  ball_lightning: {
    id: 'ball_lightning',
    name: 'Ball Lightning',
    element: 'lightning',
    kind: 'ability',
    discipline: 'lightning',
    cooldown: 7,
    manaCost: 24,
    damage: 11,
    damagePerRank: 0.25,
    speed: 62,
    radius: 64,
    count: 2,
    duration: 4.5,
    color: 0x9fe8ff,
    desc: 'Releases a slow orb that zaps nearby enemies several times per second.',
  },
  thunderstorm: {
    id: 'thunderstorm',
    name: 'Thunderstorm',
    element: 'lightning',
    kind: 'ultimate',
    discipline: 'lightning',
    cooldown: 45,
    manaCost: 50,
    damage: 38,
    damagePerRank: 0.35,
    duration: 6,
    color: 0xfffa9a,
    desc: 'The sky splits open: lightning strikes enemies across the arena.',
  },
  shadow_bolt: {
    id: 'shadow_bolt', name: 'Shadow Bolt', element: 'dark', kind: 'bolt', discipline: 'dark',
    rate: 3, manaCost: 2, damage: 13, damagePerRank: 0.22, speed: 240, radius: 4, life: 1.3, color: 0xb05aff,
    desc: 'A seeking bolt of shadow. Feeds Life Steal and Soul Harvest.',
  },
  hex: {
    id: 'hex', name: 'Hex', element: 'dark', kind: 'ability', discipline: 'dark',
    cooldown: 7, manaCost: 18, damage: 12, damagePerRank: 0.25, radius: 54, duration: 5, color: 0x9a4aff,
    desc: 'Curses everything in an area where you aim: hexed enemies are slowed and take 25% more damage.',
  },
  poison_cloud: {
    id: 'poison_cloud', name: 'Poison Cloud', element: 'dark', kind: 'ability', discipline: 'dark',
    cooldown: 8, manaCost: 22, damage: 18, damagePerRank: 0.25, radius: 46, duration: 6, color: 0x7ad040,
    desc: 'A choking cloud where you aim that poisons everything inside (damage per second).',
  },
  raise_skeletons: {
    id: 'raise_skeletons', name: 'Raise Skeletons', element: 'dark', kind: 'ability', discipline: 'dark',
    cooldown: 12, manaCost: 30, damage: 9, damagePerRank: 0.2, count: 3, duration: 14, color: 0xc8f0d0,
    desc: 'Raises skeleton warriors that fight for you. Extra ranks raise more and hit harder.',
  },
  army_of_the_dead: {
    id: 'army_of_the_dead', name: 'Army of the Dead', element: 'dark', kind: 'ultimate', discipline: 'dark',
    cooldown: 50, manaCost: 50, damage: 16, damagePerRank: 0.3, count: 12, duration: 12, color: 0xb05aff,
    desc: 'The dead answer your call: a legion of skeletons floods the arena.',
  },
  thorn_shot: {
    id: 'thorn_shot', name: 'Thorn Shot', element: 'nature', kind: 'bolt', discipline: 'nature',
    rate: 2.8, manaCost: 2, damage: 11, damagePerRank: 0.22, speed: 260, radius: 3, pierce: 1, life: 1.1, color: 0x8ae050,
    desc: 'Fires a piercing thorn. Pairs with Poison Projectiles.',
  },
  entangle: {
    id: 'entangle', name: 'Entangling Roots', element: 'nature', kind: 'ability', discipline: 'nature',
    cooldown: 7, manaCost: 20, damage: 14, damagePerRank: 0.25, radius: 52, duration: 2.2, color: 0x6cd040,
    desc: 'Roots burst from the ground where you aim, holding enemies in place.',
  },
  summon_wolves: {
    id: 'summon_wolves', name: 'Summon Wolves', element: 'nature', kind: 'ability', discipline: 'nature',
    cooldown: 14, manaCost: 28, damage: 12, damagePerRank: 0.22, count: 2, duration: 16, color: 0xc8a070,
    desc: 'Calls forest wolves to hunt at your side.',
  },
  wrath_of_nature: {
    id: 'wrath_of_nature', name: 'Wrath of Nature', element: 'nature', kind: 'ultimate', discipline: 'nature',
    cooldown: 50, manaCost: 50, damage: 60, damagePerRank: 0.35, duration: 3, color: 0x6cd040,
    desc: 'The forest rises: vines erupt beneath every enemy, crushing and rooting them.',
  },
  arcane_orb: {
    id: 'arcane_orb', name: 'Arcane Orb', element: 'arcane', kind: 'ability', discipline: 'arcane',
    cooldown: 6, manaCost: 20, damage: 26, damagePerRank: 0.25, speed: 110, radius: 18, duration: 2.4, color: 0xff7ad8,
    desc: 'A slow orb of raw magic that shreds everything it passes through.',
  },
  gravity_vortex: {
    id: 'gravity_vortex', name: 'Gravity Vortex', element: 'arcane', kind: 'ability', discipline: 'arcane',
    cooldown: 10, manaCost: 28, damage: 20, damagePerRank: 0.25, radius: 70, duration: 3, color: 0xd890ff,
    desc: 'Opens a vortex where you aim that drags enemies into a crushing knot.',
  },
  arcane_singularity: {
    id: 'arcane_singularity', name: 'Arcane Singularity', element: 'arcane', kind: 'ultimate', discipline: 'arcane',
    cooldown: 50, manaCost: 50, damage: 55, damagePerRank: 0.35, radius: 120, duration: 5, color: 0xff7ad8,
    desc: 'Tears a hole in reality. Everything is pulled in, torn apart, then blasted outward.',
  },
  // ───────── hero signature bolts (free, rank up with your level) ─────────
  arcane_barrage: {
    id: 'arcane_barrage', name: 'Arcane Barrage', element: 'arcane', kind: 'bolt', discipline: null,
    rate: 2.4, manaCost: 0, damage: 7, damagePerRank: 0.15, speed: 230, radius: 3, life: 1.3, count: 3, spreadDeg: 34, color: 0xb98bff,
    desc: 'A fan of seeking arcane missiles. Adds a missile every few levels.',
  },
  holy_wave: {
    id: 'holy_wave', name: 'Holy Wave', element: 'physical', kind: 'bolt', discipline: null,
    rate: 2.5, manaCost: 0, damage: 21, damagePerRank: 0.18, speed: 175, radius: 8, life: 0.36, pierce: 5, color: 0xffe6a0,
    desc: 'A short arc of holy light off the blade that cuts through everything in front of you.',
  },
  hunter_arrow: {
    id: 'hunter_arrow', name: 'Hunter\'s Arrow', element: 'nature', kind: 'bolt', discipline: null,
    rate: 5.4, manaCost: 0, damage: 8.5, damagePerRank: 0.16, speed: 340, radius: 2.5, life: 0.95, pierce: 1, color: 0x8aff5a,
    desc: 'Fast, long-range shots that go straight through the first enemy.',
  },
  soul_skull: {
    id: 'soul_skull', name: 'Soul Skull', element: 'dark', kind: 'bolt', discipline: null,
    rate: 2.3, manaCost: 0, damage: 17, damagePerRank: 0.2, speed: 140, radius: 4, life: 1.8, color: 0x8aff9a,
    desc: 'Slow screaming skulls that hunt down their prey and hit like a hammer.',
  },
};

export const ELEMENT_COLORS: Record<Element, number> = {
  arcane: 0xc98bff,
  fire: 0xff8a1c,
  frost: 0x7fe6ff,
  lightning: 0x6ad8ff,
  physical: 0xe0e0e0,
  dark: 0x9a4aff,
  nature: 0x6cd040,
};

/** The four hero signature bolts (no skill node; they rank up with the hero's level). */
export const HERO_BOLTS: SpellId[] = ['arcane_barrage', 'holy_wave', 'hunter_arrow', 'soul_skull'];

export function spellDamage(def: SpellDef, rank: number): number {
  return def.damage * (1 + def.damagePerRank * Math.max(0, rank - 1));
}
