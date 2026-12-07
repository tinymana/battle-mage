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
    damagePerRank: 0,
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

export function spellDamage(def: SpellDef, rank: number): number {
  return def.damage * (1 + def.damagePerRank * Math.max(0, rank - 1));
}
