export type StatKey =
  | 'maxHealth'
  | 'maxMana'
  | 'spellPower'
  | 'castSpeed'
  | 'moveSpeed'
  | 'critChance'
  | 'critDamage'
  | 'armor'
  | 'manaRegen'
  | 'healthRegen'
  | 'cooldownReduction'
  | 'projectileSpeed'
  | 'area'
  | 'luck'
  | 'xpGain'
  | 'pickupRadius';

export type Stats = Record<StatKey, number>;

export type Element = 'arcane' | 'fire' | 'frost' | 'lightning' | 'physical' | 'dark' | 'nature';

export type DisciplineId = 'fire' | 'frost' | 'lightning' | 'dark' | 'nature' | 'arcane';

export type SlotId = 'primary' | 'secondary' | 'q' | 'e' | 'ult';

export type SpellId =
  | 'magic_missile'
  | 'fireball'
  | 'flame_wall'
  | 'flamethrower'
  | 'meteor_shower'
  | 'ice_shards'
  | 'frost_nova'
  | 'blizzard'
  | 'absolute_zero'
  | 'lightning_bolt'
  | 'ball_lightning'
  | 'thunderstorm';

/** Modifier keys aggregated from skill nodes. Values add up across ranks. */
export type ModKey =
  | 'fireDamage'
  | 'frostDamage'
  | 'lightningDamage'
  | 'burn'
  | 'explode'
  | 'fireSplit'
  | 'kindling'
  | 'conflagration'
  | 'inferno'
  | 'chill'
  | 'pierce'
  | 'shatter'
  | 'iceArmor'
  | 'wintersGrasp'
  | 'chain'
  | 'staticField'
  | 'overload'
  | 'arcMastery'
  | 'stormStep';

export type Mods = Partial<Record<ModKey, number>>;

export type EnemyId =
  | 'goblin'
  | 'goblin_archer'
  | 'orc'
  | 'skeleton'
  | 'witch'
  | 'imp'
  | 'goblin_king'
  | 'grand_witch'
  | 'illusion';

export type EntryKind = 'edge' | 'gate' | 'portal' | 'burrow';
