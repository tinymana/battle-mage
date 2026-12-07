/**
 * Magic skill tree data. Every discipline has 12 nodes laid out on a 3x4 grid
 * (col 0-2, row 0-3). Rows are tiers gated by points spent in that discipline.
 * Phase 1 ships Fire, Frost and Lightning; Dark Arts, Nature and Arcane are
 * declared so the UI can show them as upcoming.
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
  { id: 'dark', name: 'Dark Arts', color: '#b05aff', available: false, blurb: 'Life steal, curses and the risen dead. (Phase 2)' },
  { id: 'nature', name: 'Nature', color: '#6cd040', available: false, blurb: 'Roots, thorns and healing. (Phase 2)' },
  { id: 'arcane', name: 'Arcane', color: '#ff7ad8', available: false, blurb: 'Missiles, teleports and gravity. (Phase 2)' },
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
};
