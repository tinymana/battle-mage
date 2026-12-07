/**
 * Equipment & loot. Five slots, six rarities, rolled affixes that change stats
 * and spell behaviour, plus named legendaries and mythics with unique powers.
 * Run equipment is lost on death; every item discovered is recorded in the
 * collection (save.collection).
 */
import type { ModKey, Mods, StatKey, Stats } from '../config/types';
import type { Rng } from '../core/rng';

export type GearSlot = 'staff' | 'hat' | 'robe' | 'ring' | 'amulet';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

export const GEAR_SLOTS: GearSlot[] = ['staff', 'hat', 'robe', 'ring', 'amulet'];
export const SLOT_NAME: Record<GearSlot, string> = { staff: 'Staff', hat: 'Wizard Hat', robe: 'Robe', ring: 'Ring', amulet: 'Amulet' };

export const RARITY: Record<Rarity, { name: string; color: string; tint: number; affixes: number; power: number; weight: number }> = {
  common: { name: 'Common', color: '#d8d0e8', tint: 0xd8d0e8, affixes: 1, power: 1, weight: 55 },
  uncommon: { name: 'Uncommon', color: '#7aff6a', tint: 0x7aff6a, affixes: 2, power: 1.15, weight: 26 },
  rare: { name: 'Rare', color: '#6ad8ff', tint: 0x6ad8ff, affixes: 3, power: 1.35, weight: 12 },
  epic: { name: 'Epic', color: '#d890ff', tint: 0xd890ff, affixes: 4, power: 1.6, weight: 5 },
  legendary: { name: 'Legendary', color: '#ffc83d', tint: 0xffc83d, affixes: 2, power: 1.9, weight: 2 },
  mythic: { name: 'Mythic', color: '#ff5a5a', tint: 0xff5a5a, affixes: 3, power: 2.3, weight: 0 },
};
export const RARITY_ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];

export interface Item {
  uid: number;
  slot: GearSlot;
  rarity: Rarity;
  name: string;
  /** Unique id for legendaries/mythics (collection key), else the base name. */
  key: string;
  stats: Partial<Stats>;
  mods: Mods;
  flags: string[];
  text: string[];
}

interface Affix {
  key: StatKey | ModKey;
  kind: 'stat' | 'mod';
  min: number;
  max: number;
  label: (v: number) => string;
  word: string;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const AFFIXES: Affix[] = [
  { key: 'spellPower', kind: 'stat', min: 0.03, max: 0.07, label: (v) => `+${pct(v)} Spell Power`, word: 'Potent' },
  { key: 'castSpeed', kind: 'stat', min: 0.03, max: 0.07, label: (v) => `+${pct(v)} Casting Speed`, word: 'Swift' },
  { key: 'critChance', kind: 'stat', min: 0.02, max: 0.045, label: (v) => `+${pct(v)} Critical Chance`, word: 'Keen' },
  { key: 'critDamage', kind: 'stat', min: 0.08, max: 0.18, label: (v) => `+${pct(v)} Critical Damage`, word: 'Brutal' },
  { key: 'maxHealth', kind: 'stat', min: 8, max: 18, label: (v) => `+${Math.round(v)} Health`, word: 'Stalwart' },
  { key: 'maxMana', kind: 'stat', min: 8, max: 18, label: (v) => `+${Math.round(v)} Mana`, word: 'Deep' },
  { key: 'manaRegen', kind: 'stat', min: 0.5, max: 1.2, label: (v) => `+${v.toFixed(1)} Mana/s`, word: 'Flowing' },
  { key: 'healthRegen', kind: 'stat', min: 0.2, max: 0.6, label: (v) => `+${v.toFixed(1)} Health/s`, word: 'Mending' },
  { key: 'armor', kind: 'stat', min: 3, max: 8, label: (v) => `+${Math.round(v)} Armor`, word: 'Warded' },
  { key: 'moveSpeed', kind: 'stat', min: 3, max: 7, label: (v) => `+${Math.round(v)} Movement Speed`, word: 'Fleet' },
  { key: 'cooldownReduction', kind: 'stat', min: 0.02, max: 0.045, label: (v) => `+${pct(v)} Cooldown Reduction`, word: 'Timeless' },
  { key: 'projectileSpeed', kind: 'stat', min: 0.05, max: 0.12, label: (v) => `+${pct(v)} Projectile Speed`, word: 'Hurtling' },
  { key: 'area', kind: 'stat', min: 0.04, max: 0.09, label: (v) => `+${pct(v)} Area of Effect`, word: 'Vast' },
  { key: 'luck', kind: 'stat', min: 3, max: 7, label: (v) => `+${Math.round(v)} Luck`, word: 'Lucky' },
  { key: 'xpGain', kind: 'stat', min: 0.04, max: 0.09, label: (v) => `+${pct(v)} Experience`, word: 'Wise' },
  { key: 'pickupRadius', kind: 'stat', min: 5, max: 11, label: (v) => `+${Math.round(v)} Pickup Radius`, word: 'Magnetic' },
  { key: 'fireDamage', kind: 'mod', min: 0.05, max: 0.12, label: (v) => `+${pct(v)} Fire Damage`, word: 'Blazing' },
  { key: 'frostDamage', kind: 'mod', min: 0.05, max: 0.12, label: (v) => `+${pct(v)} Frost Damage`, word: 'Frozen' },
  { key: 'lightningDamage', kind: 'mod', min: 0.05, max: 0.12, label: (v) => `+${pct(v)} Lightning Damage`, word: 'Crackling' },
  { key: 'darkDamage', kind: 'mod', min: 0.05, max: 0.12, label: (v) => `+${pct(v)} Dark Damage`, word: 'Cursed' },
  { key: 'natureDamage', kind: 'mod', min: 0.05, max: 0.12, label: (v) => `+${pct(v)} Nature Damage`, word: 'Verdant' },
  { key: 'arcaneDamage', kind: 'mod', min: 0.05, max: 0.12, label: (v) => `+${pct(v)} Arcane Damage`, word: 'Arcane' },
];

/** Each slot's signature affix (always rolled first). */
const IMPLICIT: Record<GearSlot, StatKey> = { staff: 'spellPower', hat: 'critChance', robe: 'maxHealth', ring: 'critDamage', amulet: 'cooldownReduction' };

const BASES: Record<GearSlot, string[]> = {
  staff: ['Ash Staff', 'Oak Staff', 'Runed Staff', 'Battle Staff', 'Archon Staff'],
  hat: ['Pointed Hat', 'Felt Hat', 'Star Hat', 'Sage Hat', 'Archmage Hat'],
  robe: ['Wool Robe', 'Silk Robe', 'Runed Robe', 'Battle Robe', 'Archon Robe'],
  ring: ['Copper Ring', 'Silver Ring', 'Gold Ring', 'Runed Ring', 'Archon Ring'],
  amulet: ['Bone Charm', 'Silver Amulet', 'Moon Amulet', 'Runed Amulet', 'Archon Amulet'],
};

interface Unique {
  key: string;
  slot: GearSlot;
  rarity: Rarity;
  name: string;
  stats?: Partial<Stats>;
  mods?: Mods;
  flags?: string[];
  text: string[];
  /** Only drops from this source. */
  source?: 'king' | 'chaos';
}

export const UNIQUES: Unique[] = [
  { key: 'thousand_suns', slot: 'staff', rarity: 'legendary', name: 'Staff of a Thousand Suns', mods: { fireSplit: 2, fireDamage: 0.25 }, text: ['Fireballs split into 2 extra projectiles', '+25% Fire Damage'] },
  { key: 'infinite_lightning', slot: 'ring', rarity: 'legendary', name: 'Ring of Infinite Lightning', mods: { chain: 2, lightningDamage: 0.2 }, text: ['Chain lightning jumps 2 more times', '+20% Lightning Damage'] },
  { key: 'eternal_frost', slot: 'robe', rarity: 'legendary', name: 'Robe of Eternal Frost', stats: { armor: 10 }, mods: { frostDamage: 0.15 }, flags: ['frostPulse'], text: ['Every 6s, freezes nearby enemies', '+10 Armor, +15% Frost Damage'] },
  { key: 'dragon_heart', slot: 'amulet', rarity: 'legendary', name: 'Heart of the Dragon', stats: { maxHealth: 25 }, flags: ['dragonBreath'], text: ['Grants dragon breath: a cone of fire every 4s where you aim', '+25 Health'] },
  { key: 'forbidden_crown', slot: 'hat', rarity: 'legendary', name: 'Crown of the Forbidden Mage', mods: { versatility: 0.08 }, text: ['Hybrid magic: +8% damage per discipline invested'] },
  { key: 'grave_shroud', slot: 'robe', rarity: 'legendary', name: 'Shroud of the Grave', mods: { packSize: 2, darkDamage: 0.15 }, text: ['Summons +2 extra allies', '+15% Dark Damage'] },
  { key: 'mad_king_signet', slot: 'ring', rarity: 'mythic', name: "The Mad King's Signet", mods: { allDamage: 0.25, panicGain: 0.5 }, text: ['+25% damage with every spell', 'Panic Meter fills 50% faster'], source: 'king' },
  { key: 'eye_of_the_void', slot: 'amulet', rarity: 'mythic', name: 'Eye of the Void', mods: { arcaneDamage: 0.3 }, flags: ['voidEye'], text: ['Kills have a 5% chance to open a tiny singularity', '+30% Arcane Damage'], source: 'chaos' },
];

let uidCounter = 1;

function rollAffix(a: Affix, rng: Rng, power: number, level: number, out: Item) {
  const raw = a.min + (a.max - a.min) * rng.next();
  const v = raw * power * level;
  if (a.kind === 'stat') out.stats[a.key as StatKey] = (out.stats[a.key as StatKey] ?? 0) + v;
  else out.mods[a.key as ModKey] = (out.mods[a.key as ModKey] ?? 0) + v;
  out.text.push(a.label(v));
}

/** Roll a rarity. `bonus` shifts weight toward rarer results (luck, bosses). */
export function rollRarity(rng: Rng, bonus = 0, min: Rarity = 'common'): Rarity {
  const minIdx = RARITY_ORDER.indexOf(min);
  const pool = RARITY_ORDER.slice(minIdx, 5);
  const weights = pool.map((r, i) => RARITY[r].weight * (1 + bonus * i * 0.6));
  return rng.weighted(pool, weights);
}

export function makeItem(rng: Rng, opts: { wave: number; rarity: Rarity; slot?: GearSlot; source?: 'king' | 'chaos' }): Item {
  const level = 1 + Math.min(1.5, opts.wave * 0.012);
  if (opts.rarity === 'legendary' || opts.rarity === 'mythic') {
    const pool = UNIQUES.filter((u) => u.rarity === opts.rarity && (!u.source || u.source === opts.source) && (!opts.slot || u.slot === opts.slot));
    const u = pool.length ? rng.pick(pool) : null;
    if (u) {
      const item: Item = { uid: uidCounter++, slot: u.slot, rarity: u.rarity, name: u.name, key: u.key, stats: { ...(u.stats ?? {}) }, mods: { ...(u.mods ?? {}) }, flags: [...(u.flags ?? [])], text: [...u.text] };
      const extra = AFFIXES.filter((a) => a.kind === 'stat');
      for (let i = 0; i < RARITY[u.rarity].affixes; i++) rollAffix(rng.pick(extra), rng, RARITY[u.rarity].power, level, item);
      return item;
    }
    opts = { ...opts, rarity: 'epic' };
  }
  const slot = opts.slot ?? rng.pick(GEAR_SLOTS);
  const r = RARITY[opts.rarity];
  const tier = Math.min(4, Math.floor(RARITY_ORDER.indexOf(opts.rarity) * 0.7 + opts.wave / 40));
  const base = BASES[slot][tier];
  const item: Item = { uid: uidCounter++, slot, rarity: opts.rarity, name: base, key: base, stats: {}, mods: {}, flags: [], text: [] };
  const implicit = AFFIXES.find((a) => a.key === IMPLICIT[slot])!;
  rollAffix(implicit, rng, r.power, level, item);
  const others = AFFIXES.filter((a) => a !== implicit);
  let firstWord = '';
  for (let i = 1; i < r.affixes; i++) {
    const a = others.splice(Math.floor(rng.next() * others.length), 1)[0];
    if (!firstWord) firstWord = a.word;
    rollAffix(a, rng, r.power, level, item);
  }
  if (firstWord) item.name = `${firstWord} ${base}`;
  return item;
}

/** A rough single-number score used for "is this better?" hints. */
export function itemScore(it: Item | null): number {
  if (!it) return 0;
  return RARITY_ORDER.indexOf(it.rarity) * 10 + it.text.length * 3 + (it.flags.length ? 15 : 0);
}
