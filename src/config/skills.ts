/**
 * Magic skill tree data. Every discipline has 12 nodes laid out on a 3x4 grid
 * (col 0-2, row 0-3). Rows are tiers gated by points spent in that discipline.
 * All six disciplines are available (Dark Arts, Nature and Arcane added in Phase 2).
 */
import type { DisciplineId, Mods, SpellId, Stats } from './types';

export type NodeKind = 'active' | 'passive' | 'modifier' | 'ultimate';

export interface SkillNode {
  id: string;
  discipline: DisciplineId;
  name: string;
  kind: NodeKind;
  maxRank: number;
  col: 0 | 1 | 2;
  row: 0 | 1 | 2 | 3;
  /** Every listed node needs at least one rank first. */
  requires: string[];
  spell?: SpellId;
  /** Added per rank. */
  stats?: Partial<Stats>;
  /** Added per rank. */
  mods?: Mods;
  desc: string;
}

export interface Discipline {
  id: DisciplineId;
  name: string;
  color: string;
  available: boolean;
  blurb: string;
}

export const DISCIPLINES: Discipline[] = [
  { id: 'fire', name: 'Fire', color: '#ff8a1c', available: true, blurb: 'Raw destruction. Burns, explosions and walls of flame.' },
  { id: 'frost', name: 'Frost', color: '#7fe6ff', available: true, blurb: 'Control the battlefield. Slow, freeze and shatter.' },
  { id: 'lightning', name: 'Lightning', color: '#ffe66a', available: true, blurb: 'Speed and chains. Arcs leap between enemies.' },
  { id: 'dark', name: 'Dark Arts', color: '#b05aff', available: true, blurb: 'Life steal, curses, plague and the risen dead.' },
  { id: 'nature', name: 'Nature', color: '#6cd040', available: true, blurb: 'Roots, thorns, healing and the wolves of the wild.' },
  { id: 'arcane', name: 'Arcane', color: '#ff7ad8', available: true, blurb: 'Missiles, teleports, mana shields and gravity itself.' },
];

/** Points that must be spent in a discipline before a row unlocks. */
export const TIER_POINTS = [0, 2, 5, 8];

export const SKILL_NODES: SkillNode[] = [
  // ───────────── FIRE ─────────────
  { id: 'ember_mastery', discipline: 'fire', name: 'Ember Mastery', kind: 'passive', maxRank: 3, col: 0, row: 0, requires: [], mods: { fireDamage: 0.08 }, desc: 'Fire spells deal more damage.' },
  { id: 'fireball', discipline: 'fire', name: 'Fireball', kind: 'active', maxRank: 5, col: 1, row: 0, requires: [], spell: 'fireball', desc: 'Learn Fireball. Extra ranks add damage.' },
  { id: 'pyre_heart', discipline: 'fire', name: 'Pyre Heart', kind: 'passive', maxRank: 3, col: 2, row: 0, requires: [], stats: { spellPower: 0.05, maxHealth: 8 }, desc: 'Your inner fire strengthens every spell.' },
  { id: 'burning_projectiles', discipline: 'fire', name: 'Burning Projectiles', kind: 'modifier', maxRank: 3, col: 0, row: 1, requires: ['fireball'], mods: { burn: 1 }, desc: 'Fire hits ignite enemies, dealing a share of the hit again over 3 seconds.' },
  { id: 'explosive_impact', discipline: 'fire', name: 'Explosive Impact', kind: 'modifier', maxRank: 3, col: 1, row: 1, requires: ['fireball'], mods: { explode: 1 }, desc: 'Fireballs explode on impact, splashing nearby enemies.' },
  { id: 'flame_wall', discipline: 'fire', name: 'Flame Wall', kind: 'active', maxRank: 5, col: 2, row: 1, requires: ['pyre_heart'], spell: 'flame_wall', desc: 'Learn Flame Wall. Extra ranks add damage.' },
  { id: 'kindling', discipline: 'fire', name: 'Kindling', kind: 'passive', maxRank: 2, col: 0, row: 2, requires: ['burning_projectiles'], mods: { kindling: 1 }, desc: 'Extra critical chance against burning enemies.' },
  { id: 'split_fire', discipline: 'fire', name: 'Split Fire', kind: 'modifier', maxRank: 2, col: 1, row: 2, requires: ['explosive_impact'], mods: { fireSplit: 1 }, desc: 'Fireball launches additional projectiles in a fan.' },
  { id: 'flamethrower', discipline: 'fire', name: 'Flamethrower', kind: 'active', maxRank: 5, col: 2, row: 2, requires: ['flame_wall'], spell: 'flamethrower', desc: 'Learn Flamethrower. Extra ranks add damage.' },
  { id: 'conflagration', discipline: 'fire', name: 'Conflagration', kind: 'modifier', maxRank: 1, col: 0, row: 3, requires: ['kindling'], mods: { conflagration: 1 }, desc: 'Burning enemies spread their flames to neighbours when they die.' },
  { id: 'meteor_shower', discipline: 'fire', name: 'Meteor Shower', kind: 'ultimate', maxRank: 3, col: 1, row: 3, requires: ['split_fire'], spell: 'meteor_shower', desc: 'ULTIMATE. Rain meteors on the battlefield.' },
  { id: 'inferno', discipline: 'fire', name: 'Inferno', kind: 'modifier', maxRank: 2, col: 2, row: 3, requires: ['flamethrower'], mods: { inferno: 1 }, desc: 'Flame Wall and Flamethrower grow larger and last longer.' },

  // ───────────── FROST ─────────────
  { id: 'cold_focus', discipline: 'frost', name: 'Cold Focus', kind: 'passive', maxRank: 3, col: 0, row: 0, requires: [], stats: { critChance: 0.03 }, desc: 'A clear, cold mind finds weak points.' },
  { id: 'ice_shards', discipline: 'frost', name: 'Ice Shards', kind: 'active', maxRank: 5, col: 1, row: 0, requires: [], spell: 'ice_shards', desc: 'Learn Ice Shards. Extra ranks add damage.' },
  { id: 'glacial_blood', discipline: 'frost', name: 'Glacial Blood', kind: 'passive', maxRank: 3, col: 2, row: 0, requires: [], stats: { maxMana: 12, manaRegen: 0.8 }, desc: 'A deeper, steadier well of mana.' },
  { id: 'freezing_projectiles', discipline: 'frost', name: 'Freezing Projectiles', kind: 'modifier', maxRank: 3, col: 0, row: 1, requires: ['ice_shards'], mods: { chill: 1 }, desc: 'Frost hits stack Chill. At 5 stacks the enemy freezes solid.' },
  { id: 'glacial_spikes', discipline: 'frost', name: 'Glacial Spikes', kind: 'modifier', maxRank: 2, col: 1, row: 1, requires: ['ice_shards'], mods: { pierce: 1 }, desc: 'Projectiles pierce additional enemies.' },
  { id: 'frost_nova', discipline: 'frost', name: 'Frost Nova', kind: 'active', maxRank: 5, col: 2, row: 1, requires: ['glacial_blood'], spell: 'frost_nova', desc: 'Learn Frost Nova. Extra ranks add damage.' },
  { id: 'shatter', discipline: 'frost', name: 'Shatter', kind: 'modifier', maxRank: 2, col: 0, row: 2, requires: ['freezing_projectiles'], mods: { shatter: 1 }, desc: 'Frozen enemies take extra damage and burst into ice shards on death.' },
  { id: 'ice_armor', discipline: 'frost', name: 'Ice Armor', kind: 'passive', maxRank: 3, col: 1, row: 2, requires: ['glacial_spikes'], stats: { armor: 8, healthRegen: 0.3 }, mods: { iceArmor: 1 }, desc: 'A shell of ice. Enemies that strike you are chilled.' },
  { id: 'blizzard', discipline: 'frost', name: 'Blizzard', kind: 'active', maxRank: 5, col: 2, row: 2, requires: ['frost_nova'], spell: 'blizzard', desc: 'Learn Blizzard. Extra ranks add damage.' },
  { id: 'winters_grasp', discipline: 'frost', name: "Winter's Grasp", kind: 'passive', maxRank: 2, col: 0, row: 3, requires: ['shatter'], mods: { wintersGrasp: 1, frostDamage: 0.1 }, desc: 'Freezes last longer and frost spells hit harder.' },
  { id: 'absolute_zero', discipline: 'frost', name: 'Absolute Zero', kind: 'ultimate', maxRank: 3, col: 1, row: 3, requires: ['ice_armor'], spell: 'absolute_zero', desc: 'ULTIMATE. Freeze the entire battlefield.' },
  { id: 'cold_snap', discipline: 'frost', name: 'Cold Snap', kind: 'passive', maxRank: 3, col: 2, row: 3, requires: ['blizzard'], stats: { cooldownReduction: 0.05 }, desc: 'Abilities recover faster.' },

  // ───────────── LIGHTNING ─────────────
  { id: 'conductivity', discipline: 'lightning', name: 'Conductivity', kind: 'passive', maxRank: 3, col: 0, row: 0, requires: [], stats: { castSpeed: 0.06 }, desc: 'Spells crackle out faster.' },
  { id: 'lightning_bolt', discipline: 'lightning', name: 'Lightning Bolt', kind: 'active', maxRank: 5, col: 1, row: 0, requires: [], spell: 'lightning_bolt', desc: 'Learn Lightning Bolt. Extra ranks add damage.' },
  { id: 'swiftness', discipline: 'lightning', name: 'Swiftness', kind: 'passive', maxRank: 3, col: 2, row: 0, requires: [], stats: { moveSpeed: 6, pickupRadius: 6 }, desc: 'Move faster and pull crystals from further away.' },
  { id: 'chain_lightning', discipline: 'lightning', name: 'Chain Lightning', kind: 'modifier', maxRank: 3, col: 0, row: 1, requires: ['lightning_bolt'], mods: { chain: 1 }, desc: 'Lightning hits arc to additional nearby enemies.' },
  { id: 'capacitor', discipline: 'lightning', name: 'Capacitor', kind: 'passive', maxRank: 3, col: 1, row: 1, requires: ['lightning_bolt'], stats: { manaRegen: 1, maxMana: 10 }, desc: 'Store and recover more mana.' },
  { id: 'static_field', discipline: 'lightning', name: 'Static Field', kind: 'passive', maxRank: 3, col: 2, row: 1, requires: ['swiftness'], mods: { staticField: 1 }, desc: 'An aura that periodically zaps nearby enemies.' },
  { id: 'electrical_overload', discipline: 'lightning', name: 'Electrical Overload', kind: 'modifier', maxRank: 2, col: 0, row: 2, requires: ['chain_lightning'], mods: { overload: 1 }, desc: 'Lightning critical hits discharge a shock nova.' },
  { id: 'arc_mastery', discipline: 'lightning', name: 'Arc Mastery', kind: 'passive', maxRank: 3, col: 1, row: 2, requires: ['capacitor'], stats: { critDamage: 0.1 }, mods: { lightningDamage: 0.08 }, desc: 'Lightning hits harder and criticals cut deeper.' },
  { id: 'ball_lightning', discipline: 'lightning', name: 'Ball Lightning', kind: 'active', maxRank: 5, col: 2, row: 2, requires: ['static_field'], spell: 'ball_lightning', desc: 'Learn Ball Lightning. Extra ranks add damage.' },
  { id: 'storm_step', discipline: 'lightning', name: 'Storm Step', kind: 'modifier', maxRank: 2, col: 0, row: 3, requires: ['electrical_overload'], mods: { stormStep: 1 }, desc: 'Your dash erupts in lightning where you leave and where you land.' },
  { id: 'thunderstorm', discipline: 'lightning', name: 'Thunderstorm', kind: 'ultimate', maxRank: 3, col: 1, row: 3, requires: ['arc_mastery'], spell: 'thunderstorm', desc: 'ULTIMATE. Call down a raging thunderstorm.' },
  { id: 'overcharge', discipline: 'lightning', name: 'Overcharge', kind: 'passive', maxRank: 2, col: 2, row: 3, requires: ['ball_lightning'], stats: { projectileSpeed: 0.15, spellPower: 0.05 }, desc: 'Faster projectiles, stronger spells.' },
  // ───────────── DARK ARTS ─────────────
  { id: 'life_steal', discipline: 'dark', name: 'Life Steal', kind: 'modifier', maxRank: 3, col: 0, row: 0, requires: [], mods: { lifeSteal: 1 }, desc: 'Every hit heals you for a share of the damage dealt.' },
  { id: 'shadow_bolt', discipline: 'dark', name: 'Shadow Bolt', kind: 'active', maxRank: 5, col: 1, row: 0, requires: [], spell: 'shadow_bolt', desc: 'Learn Shadow Bolt. Extra ranks add damage.' },
  { id: 'soul_harvest', discipline: 'dark', name: 'Soul Harvest', kind: 'passive', maxRank: 3, col: 2, row: 0, requires: [], mods: { soulHarvest: 1 }, desc: 'Each kill reaps a soul. Souls power up your spells until you are hit.' },
  { id: 'hex', discipline: 'dark', name: 'Curses', kind: 'active', maxRank: 5, col: 0, row: 1, requires: ['shadow_bolt'], spell: 'hex', desc: 'Learn Hex. Extra ranks add damage.' },
  { id: 'poison_cloud', discipline: 'dark', name: 'Poison Cloud', kind: 'active', maxRank: 5, col: 1, row: 1, requires: ['shadow_bolt'], spell: 'poison_cloud', desc: 'Learn Poison Cloud. Extra ranks add damage.' },
  { id: 'withering', discipline: 'dark', name: 'Withering', kind: 'modifier', maxRank: 2, col: 2, row: 1, requires: ['soul_harvest'], mods: { withering: 1, darkDamage: 0.08 }, desc: 'Dark hits briefly hex their target and hit harder.' },
  { id: 'plague', discipline: 'dark', name: 'Black Plague', kind: 'modifier', maxRank: 2, col: 0, row: 2, requires: ['poison_cloud'], mods: { plague: 1 }, desc: 'Poisoned enemies spread their sickness to neighbours when they die.' },
  { id: 'raise_skeletons', discipline: 'dark', name: 'Raise Skeletons', kind: 'active', maxRank: 5, col: 1, row: 2, requires: ['poison_cloud'], spell: 'raise_skeletons', desc: 'Learn Raise Skeletons. Extra ranks raise more and hit harder.' },
  { id: 'bone_armor', discipline: 'dark', name: 'Bone Armor', kind: 'passive', maxRank: 3, col: 2, row: 2, requires: ['withering'], stats: { armor: 6, healthRegen: 0.4 }, desc: 'Plates of bone harden around you.' },
  { id: 'deathmark', discipline: 'dark', name: 'Deathmark', kind: 'modifier', maxRank: 2, col: 0, row: 3, requires: ['hex'], mods: { deathmark: 1 }, desc: 'Hexed enemies burst in dark fire when they die.' },
  { id: 'army_of_the_dead', discipline: 'dark', name: 'Army of the Dead', kind: 'ultimate', maxRank: 3, col: 1, row: 3, requires: ['raise_skeletons'], spell: 'army_of_the_dead', desc: 'ULTIMATE. Call a legion of the dead.' },
  { id: 'lich_form', discipline: 'dark', name: 'Lich Form', kind: 'passive', maxRank: 2, col: 2, row: 3, requires: ['bone_armor'], stats: { spellPower: 0.06, maxMana: 12 }, desc: 'Death becomes you.' },

  // ───────────── NATURE ─────────────
  { id: 'verdant', discipline: 'nature', name: 'Verdant Heart', kind: 'passive', maxRank: 3, col: 0, row: 0, requires: [], stats: { maxHealth: 12, healthRegen: 0.4 }, desc: 'The forest keeps you standing.' },
  { id: 'thorn_shot', discipline: 'nature', name: 'Thorn Shot', kind: 'active', maxRank: 5, col: 1, row: 0, requires: [], spell: 'thorn_shot', desc: 'Learn Thorn Shot. Extra ranks add damage.' },
  { id: 'wild_growth', discipline: 'nature', name: 'Wild Growth', kind: 'passive', maxRank: 3, col: 2, row: 0, requires: [], stats: { area: 0.08, luck: 4 }, desc: 'Bigger spells and nature\'s bounty: better drops.' },
  { id: 'poison_projectiles', discipline: 'nature', name: 'Poison Projectiles', kind: 'modifier', maxRank: 3, col: 0, row: 1, requires: ['thorn_shot'], mods: { poisonHits: 1 }, desc: 'All your projectiles poison what they hit.' },
  { id: 'entangle', discipline: 'nature', name: 'Entangling Roots', kind: 'active', maxRank: 5, col: 1, row: 1, requires: ['thorn_shot'], spell: 'entangle', desc: 'Learn Entangling Roots. Extra ranks add damage.' },
  { id: 'healing_aura', discipline: 'nature', name: 'Healing Aura', kind: 'passive', maxRank: 3, col: 2, row: 1, requires: ['wild_growth'], mods: { healingAura: 1 }, desc: 'A soft green glow mends your wounds.' },
  { id: 'thorns', discipline: 'nature', name: 'Thorns', kind: 'modifier', maxRank: 3, col: 0, row: 2, requires: ['poison_projectiles'], mods: { thorns: 1 }, desc: 'When struck, you burst with thorns that shred nearby enemies.' },
  { id: 'summon_wolves', discipline: 'nature', name: 'Forest Creatures', kind: 'active', maxRank: 5, col: 1, row: 2, requires: ['entangle'], spell: 'summon_wolves', desc: 'Learn Summon Wolves. Extra ranks make the pack stronger.' },
  { id: 'barkskin', discipline: 'nature', name: 'Barkskin', kind: 'passive', maxRank: 3, col: 2, row: 2, requires: ['healing_aura'], stats: { armor: 5, moveSpeed: 3 }, desc: 'Skin like old oak.' },
  { id: 'overgrowth', discipline: 'nature', name: 'Overgrowth', kind: 'modifier', maxRank: 2, col: 0, row: 3, requires: ['thorns'], mods: { overgrowth: 1, natureDamage: 0.1 }, desc: 'Roots hold longer and rooted enemies take more damage.' },
  { id: 'wrath_of_nature', discipline: 'nature', name: 'Wrath of Nature', kind: 'ultimate', maxRank: 3, col: 1, row: 3, requires: ['summon_wolves'], spell: 'wrath_of_nature', desc: 'ULTIMATE. The forest rises against the King.' },
  { id: 'alpha_pack', discipline: 'nature', name: 'Alpha Pack', kind: 'modifier', maxRank: 2, col: 2, row: 3, requires: ['summon_wolves'], mods: { packSize: 1 }, desc: 'More wolves answer the call.' },

  // ───────────── ARCANE ─────────────
  { id: 'arcane_intellect', discipline: 'arcane', name: 'Arcane Intellect', kind: 'passive', maxRank: 3, col: 0, row: 0, requires: [], stats: { maxMana: 15, castSpeed: 0.05 }, desc: 'A sharper, deeper mind.' },
  { id: 'magic_missiles', discipline: 'arcane', name: 'Magic Missiles', kind: 'active', maxRank: 5, col: 1, row: 0, requires: [], spell: 'magic_missile', desc: 'Empower your Magic Missile: more damage, and an extra missile at ranks 2 and 4.' },
  { id: 'focus', discipline: 'arcane', name: 'Focus', kind: 'passive', maxRank: 3, col: 2, row: 0, requires: [], stats: { critChance: 0.04 }, mods: { arcaneDamage: 0.06 }, desc: 'Precision in every spell.' },
  { id: 'arcane_orb', discipline: 'arcane', name: 'Arcane Orb', kind: 'active', maxRank: 5, col: 0, row: 1, requires: ['magic_missiles'], spell: 'arcane_orb', desc: 'Learn Arcane Orb. Extra ranks add damage.' },
  { id: 'teleportation', discipline: 'arcane', name: 'Teleportation', kind: 'modifier', maxRank: 2, col: 1, row: 1, requires: ['magic_missiles'], mods: { teleport: 1 }, desc: 'Your dash becomes a blink that goes further and erupts in arcane force.' },
  { id: 'mana_shield', discipline: 'arcane', name: 'Mana Shield', kind: 'modifier', maxRank: 3, col: 2, row: 1, requires: ['focus'], mods: { manaShield: 1 }, desc: 'Part of the damage you take is paid with mana instead of health.' },
  { id: 'arcane_echo', discipline: 'arcane', name: 'Arcane Echo', kind: 'modifier', maxRank: 3, col: 0, row: 2, requires: ['arcane_orb'], mods: { echo: 1 }, desc: 'Arcane hits sometimes fire a free Magic Missile.' },
  { id: 'gravity_vortex', discipline: 'arcane', name: 'Gravity Vortex', kind: 'active', maxRank: 5, col: 1, row: 2, requires: ['teleportation'], spell: 'gravity_vortex', desc: 'Learn Gravity Vortex. Extra ranks add damage.' },
  { id: 'clarity', discipline: 'arcane', name: 'Clarity', kind: 'passive', maxRank: 3, col: 2, row: 2, requires: ['mana_shield'], stats: { manaRegen: 1.5 }, desc: 'Mana flows back faster.' },
  { id: 'unstable_magic', discipline: 'arcane', name: 'Unstable Magic', kind: 'modifier', maxRank: 2, col: 0, row: 3, requires: ['arcane_echo'], mods: { unstable: 1 }, desc: 'Arcane Orb and Gravity Vortex detonate when they end.' },
  { id: 'arcane_singularity', discipline: 'arcane', name: 'Arcane Singularity', kind: 'ultimate', maxRank: 3, col: 1, row: 3, requires: ['gravity_vortex'], spell: 'arcane_singularity', desc: 'ULTIMATE. Collapse the battlefield into a single point.' },
  { id: 'archmage_mind', discipline: 'arcane', name: 'Archmage Mind', kind: 'passive', maxRank: 2, col: 2, row: 3, requires: ['clarity'], stats: { spellPower: 0.06, xpGain: 0.08 }, desc: 'Learn faster, hit harder.' },
];

export const NODE_BY_ID: Record<string, SkillNode> = Object.fromEntries(SKILL_NODES.map((n) => [n.id, n]));

/** Human-readable effect for a given rank (used by the skill tree UI). */
export const MOD_TEXT: Record<string, (rank: number) => string> = {
  fireDamage: (r) => `+${Math.round(r * 8)}% fire damage`,
  frostDamage: (r) => `+${Math.round(r * 10)}% frost damage`,
  lightningDamage: (r) => `+${Math.round(r * 8)}% lightning damage`,
  burn: (r) => `Burn for ${r * 25}% of the hit over 3s`,
  explode: (r) => `Explosion ${16 + r * 6}px radius, ${25 + r * 15}% damage`,
  fireSplit: (r) => `+${r} Fireball projectile${r > 1 ? 's' : ''}`,
  kindling: (r) => `+${r * 12}% crit chance vs burning`,
  conflagration: () => 'Burning deaths ignite enemies within 42px',
  inferno: (r) => `+${r * 30}% wall/flamethrower size & duration`,
  chill: (r) => `Chill slows ${15 + r * 7}% per stack (max 5); 5 stacks freeze`,
  pierce: (r) => `+${r} pierce`,
  shatter: (r) => `Frozen enemies take +${r * 25}% damage; burst into ${2 + r * 2} shards`,
  iceArmor: () => 'Attackers are chilled',
  wintersGrasp: (r) => `+${r * 30}% freeze duration`,
  chain: (r) => `Lightning arcs to ${r} extra enem${r > 1 ? 'ies' : 'y'} (65% damage)`,
  staticField: (r) => `Zap ${1 + r} enemies within 72px every 1.1s`,
  overload: (r) => `Crits discharge a ${26 + r * 6}px nova for ${40 * r}% damage`,
  stormStep: (r) => `Dash shocks enemies for ${18 * r} damage`,
  darkDamage: (r) => `+${Math.round(r * 8)}% dark damage`,
  natureDamage: (r) => `+${Math.round(r * 10)}% nature damage`,
  arcaneDamage: (r) => `+${Math.round(r * 6)}% arcane damage`,
  lifeSteal: (r) => `Heal ${r * 2}% of damage dealt`,
  soulHarvest: (r) => `Up to ${20 + r * 10} souls, +0.5% damage each (lost when hit)`,
  withering: (r) => `Dark hits hex for ${(0.8 * r).toFixed(1)}s`,
  plague: (r) => `Poison spreads within ${30 + r * 12}px on death`,
  deathmark: (r) => `Hexed deaths explode for ${30 * r} damage`,
  poisonHits: (r) => `Projectiles poison for ${4 * r} damage per second`,
  thorns: (r) => `Thorn burst for ${20 * r} damage when hit`,
  healingAura: (r) => `+${(1.2 * r).toFixed(1)} health per second`,
  overgrowth: (r) => `Roots last ${r * 30}% longer; rooted take +${r * 15}% damage`,
  packSize: (r) => `+${r} wolf`,
  manaShield: (r) => `${15 + r * 10}% of damage taken from mana`,
  teleport: (r) => `Blink ${110 + r * 20}px; arcane burst for ${20 * r} damage`,
  echo: (r) => `${8 * r}% chance on arcane hit to fire a free missile`,
  unstable: (r) => `Detonation for ${40 * r} damage`,
};
