/**
 * Spell fusions: elemental reactions. Every spell hit leaves a short element mark on the enemy; hitting a marked
 * enemy with a second element sets off a fusion, as long as you know a spell of each element this run.
 */
import type { Element } from './types';

export type FusionId = 'plasma' | 'superconductor' | 'steam' | 'time_freeze' | 'hellfire' | 'blight' | 'wildfire' | 'void_rift';

export interface FusionDef {
  id: FusionId;
  name: string;
  /** The element already on the enemy. */
  mark: Element;
  /** The element that sets it off. */
  trigger: Element;
  color: number;
  desc: string;
}

export const FUSIONS: FusionDef[] = [
  { id: 'plasma', name: 'Plasma Storm', mark: 'fire', trigger: 'lightning', color: 0xff7ae0, desc: 'Lightning on a burning foe: a plasma blast that sets everything nearby alight.' },
  { id: 'superconductor', name: 'Superconductor', mark: 'frost', trigger: 'lightning', color: 0x9ff4ff, desc: 'Lightning on a frozen foe: double damage, arcing through every chilled enemy close by.' },
  { id: 'steam', name: 'Steam Burst', mark: 'frost', trigger: 'fire', color: 0xe8f4ff, desc: 'Fire on a frozen foe: a scalding cloud of steam that slows and burns the crowd.' },
  { id: 'time_freeze', name: 'Time Freeze', mark: 'frost', trigger: 'arcane', color: 0x8ab8ff, desc: 'Arcane on a frozen foe: time stops for every enemy around it.' },
  { id: 'hellfire', name: 'Hellfire', mark: 'dark', trigger: 'fire', color: 0xb04aff, desc: 'Fire on a cursed foe: black flames that burn three times as hot and lick at everything beside it.' },
  { id: 'blight', name: 'Blight', mark: 'nature', trigger: 'dark', color: 0x9adf3a, desc: 'Darkness on a poisoned foe: the plague jumps to every enemy nearby.' },
  { id: 'wildfire', name: 'Wildfire', mark: 'nature', trigger: 'fire', color: 0xffb030, desc: 'Fire on an overgrown foe: the roots go up like kindling in a ring of flame.' },
  { id: 'void_rift', name: 'Void Rift', mark: 'dark', trigger: 'arcane', color: 0xd890ff, desc: 'Arcane on a cursed foe: a small rift that drags the horde in and crushes it.' },
];

/** Elements that leave a mark. */
export const MARK_ELEMENTS: Element[] = ['fire', 'frost', 'dark', 'nature'];
export const MARK_TIME = 2.5;
/** Seconds before the same enemy can react again. */
export const FUSION_ENEMY_CD = 0.7;

export function fusionFor(mark: Element | null, trigger: Element, known: ReadonlySet<Element>): FusionDef | null {
  if (!mark || mark === trigger) return null;
  const f = FUSIONS.find((x) => x.mark === mark && x.trigger === trigger);
  return f && known.has(f.mark) && known.has(f.trigger) ? f : null;
}

/** Fusions that a set of known elements makes available. */
export function fusionsAvailable(known: ReadonlySet<Element>): FusionDef[] {
  return FUSIONS.filter((f) => known.has(f.mark) && known.has(f.trigger));
}

export const ELEMENT_NAMES: Record<Element, string> = {
  arcane: 'Arcane', fire: 'Fire', frost: 'Frost', lightning: 'Lightning', physical: 'Physical', dark: 'Dark', nature: 'Nature',
};
