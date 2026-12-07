/**
 * Asset manifest. Every visual the game uses is listed here with its expected
 * file path, frame size, frame count and pivot. While `file` is unset the game
 * paints a procedural pixel-art placeholder of the same size.
 *
 * To swap in final art:
 *   1. Export a horizontal PNG strip (frames left→right, same size each) to the
 *      `expected` path under public/.
 *   2. Set `file: true` on the entry below.
 *   Frame size may differ from the placeholder; pivots keep feet on the ground.
 */
import { SPRITE_SPECS } from './sprites';

export type AssetCategory = 'wizards' | 'enemies' | 'bosses' | 'spells' | 'ui' | 'icons' | 'arenas' | 'backgrounds' | 'branding';

export interface ManifestEntry {
  key: string;
  category: AssetCategory;
  expected: string;
  frameWidth: number;
  frameHeight: number;
  frames: number;
  /** Normalised pivot (0-1). Characters pivot at their feet. */
  pivot: [number, number];
  /** Frame names in order. */
  frameNames: string[];
  file?: boolean;
  status: 'placeholder' | 'final';
}

const META: Record<string, { category: AssetCategory; frameNames: string[]; pivot?: [number, number] }> = {
  wizard: { category: 'wizards', frameNames: ['idle', 'walk', 'cast'] },
  goblin: { category: 'enemies', frameNames: ['idle', 'walk'] },
  goblin_archer: { category: 'enemies', frameNames: ['idle', 'walk', 'draw'] },
  orc: { category: 'enemies', frameNames: ['idle', 'walk', 'raise'] },
  skeleton: { category: 'enemies', frameNames: ['idle', 'walk'] },
  bone_pile: { category: 'enemies', frameNames: ['pile'] },
  witch: { category: 'enemies', frameNames: ['idle', 'walk', 'cast'] },
  imp: { category: 'enemies', frameNames: ['flap1', 'flap2'] },
  goblin_king: { category: 'bosses', frameNames: ['idle', 'walk'] },
  grand_witch: { category: 'bosses', frameNames: ['idle', 'sway', 'cast'] },
  knight: { category: 'enemies', frameNames: ['idle', 'walk', 'charge'] },
  royal_archer: { category: 'enemies', frameNames: ['idle', 'walk', 'draw'] },
  royal_guard: { category: 'enemies', frameNames: ['idle', 'walk', 'thrust'] },
  troll: { category: 'enemies', frameNames: ['idle', 'walk', 'raise'] },
  assassin: { category: 'enemies', frameNames: ['idle', 'walk'] },
  necromancer: { category: 'enemies', frameNames: ['idle', 'idle2', 'cast'] },
  dragon: { category: 'enemies', frameNames: ['wings_up', 'wings_down'] },
  wolf: { category: 'wizards', frameNames: ['stand', 'run'] },
  cow: { category: 'wizards', frameNames: ['stand', 'walk'] },
  chicken: { category: 'wizards', frameNames: ['stand', 'walk'] },
  black_knight: { category: 'bosses', frameNames: ['idle', 'walk', 'sweep'] },
  ancient_dragon: { category: 'bosses', frameNames: ['wings_up', 'wings_down'] },
  mad_king: { category: 'bosses', frameNames: ['idle', 'walk'] },
  mad_king_corrupt: { category: 'bosses', frameNames: ['idle', 'idle2'] },
  barrel: { category: 'arenas', frameNames: ['default'] },
  rock: { category: 'arenas', frameNames: ['default'], pivot: [0.5, 0.5] },
  crystal_blue: { category: 'ui', frameNames: ['default'], pivot: [0.5, 0.5] },
  crystal_purple: { category: 'ui', frameNames: ['default'], pivot: [0.5, 0.5] },
  crystal_gold: { category: 'ui', frameNames: ['default'], pivot: [0.5, 0.5] },
  coin: { category: 'ui', frameNames: ['default'], pivot: [0.5, 0.5] },
  heart: { category: 'ui', frameNames: ['default'], pivot: [0.5, 0.5] },
};

/** Keys whose final PNG exists in public/ (flip to true as art lands). */
export const FINAL_ART: Record<string, boolean> = {};

export const ASSET_MANIFEST: ManifestEntry[] = SPRITE_SPECS.map((s) => {
  const meta = META[s.key] ?? { category: 'spells' as AssetCategory, frameNames: ['default'], pivot: [0.5, 0.5] as [number, number] };
  const fw = Math.max(...s.frames.map((f) => f.w));
  const fh = Math.max(...s.frames.map((f) => f.h));
  return {
    key: s.key,
    category: meta.category,
    expected: `assets/${meta.category}/${s.key}.png`,
    frameWidth: fw,
    frameHeight: fh,
    frames: s.frames.length,
    pivot: meta.pivot ?? (meta.category === 'spells' ? [0.5, 0.5] : [0.5, 0.92]),
    frameNames: meta.frameNames.length === s.frames.length ? meta.frameNames : s.frames.map((_, i) => `f${i}`),
    file: FINAL_ART[s.key] ?? false,
    status: FINAL_ART[s.key] ? 'final' : 'placeholder',
  };
});

export const BACKGROUNDS = {
  title: 'assets/backgrounds/title_scene.jpg',
  logo: 'assets/branding/logo.png',
  throne: 'assets/backgrounds/throne_room_small.jpg',
  dragonfire: 'assets/backgrounds/dragonfire_small.jpg',
  lightning: 'assets/backgrounds/lightning_stand_small.jpg',
  sunset: 'assets/backgrounds/sunset_valley_small.jpg',
};

export const ARENAS = [
  { key: 'goblin_forest', name: 'Goblin Forest', expected: 'assets/arenas/goblin_forest.png', size: [640, 320], file: false, available: true },
  { key: 'haunted_graveyard', name: 'Haunted Graveyard', expected: 'assets/arenas/haunted_graveyard.png', size: [640, 320], file: false, available: false },
  { key: 'orc_stronghold', name: 'Orc Stronghold', expected: 'assets/arenas/orc_stronghold.png', size: [640, 320], file: false, available: false },
  { key: 'witchs_swamp', name: "Witch's Swamp", expected: 'assets/arenas/witchs_swamp.png', size: [640, 320], file: false, available: false },
  { key: 'royal_courtyard', name: 'Royal Courtyard', expected: 'assets/arenas/royal_courtyard.png', size: [640, 320], file: false, available: false },
  { key: 'dragons_lair', name: "Dragon's Lair", expected: 'assets/arenas/dragons_lair.png', size: [640, 320], file: false, available: false },
  { key: 'kings_throne_room', name: "King's Throne Room", expected: 'assets/arenas/kings_throne_room.png', size: [640, 320], file: false, available: false },
  { key: 'eternal_void', name: 'Eternal Void', expected: 'assets/arenas/eternal_void.png', size: [640, 320], file: false, available: false },
];
