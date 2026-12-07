import type { SpellId, Stats } from './types';

export interface WizardClass {
  id: string;
  name: string;
  available: boolean;
  startingSpell: SpellId;
  /** Multiplicative/additive tweaks on top of PLAYER_BASE. */
  statBonus: Partial<Stats>;
  passiveName: string;
  passiveDesc: string;
  /** Sprite palette key — reserved for class skins. */
  sprite: string;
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
  },
  { id: 'pyromancer', name: 'Pyromancer', available: false, startingSpell: 'fireball', statBonus: {}, passiveName: 'Kindled Soul', passiveDesc: 'Unlock in Phase 3.', sprite: 'wizard' },
  { id: 'cryomancer', name: 'Cryomancer', available: false, startingSpell: 'ice_shards', statBonus: {}, passiveName: 'Permafrost', passiveDesc: 'Unlock in Phase 3.', sprite: 'wizard' },
  { id: 'stormcaller', name: 'Stormcaller', available: false, startingSpell: 'lightning_bolt', statBonus: {}, passiveName: 'Static Soul', passiveDesc: 'Unlock in Phase 3.', sprite: 'wizard' },
];

export const VERSATILITY_BONUS = 0.06;
