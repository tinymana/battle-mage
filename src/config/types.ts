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
  | 'thunderstorm'
  | 'shadow_bolt'
  | 'hex'
  | 'poison_cloud'
  | 'raise_skeletons'
  | 'army_of_the_dead'
  | 'thorn_shot'
  | 'entangle'
  | 'summon_wolves'
  | 'wrath_of_nature'
  | 'arcane_orb'
  | 'gravity_vortex'
  | 'arcane_singularity'
  // Hero signature bolts (Phase 3)
  | 'arcane_barrage'
  | 'holy_wave'
  | 'hunter_arrow'
  | 'soul_skull';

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
  | 'stormStep'
  | 'darkDamage'
  | 'natureDamage'
  | 'arcaneDamage'
  | 'lifeSteal'
  | 'soulHarvest'
  | 'withering'
  | 'plague'
  | 'deathmark'
  | 'poisonHits'
  | 'thorns'
  | 'healingAura'
  | 'overgrowth'
  | 'packSize'
  | 'manaShield'
  | 'teleport'
  | 'echo'
  | 'unstable'
  | 'versatility'
  | 'panicGain'
  | 'allDamage';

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
  | 'illusion'
  | 'knight'
  | 'royal_archer'
  | 'royal_guard'
  | 'troll'
  | 'assassin'
  | 'necromancer'
  | 'dragon'
  | 'king_captain'
  | 'black_knight'
  | 'ancient_dragon'
  | 'mad_king';

export type EntryKind = 'edge' | 'gate' | 'portal' | 'burrow' | 'warp';
