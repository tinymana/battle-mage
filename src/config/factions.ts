import type { EnemyId } from './types';
import { KING_WAVE, MADNESS_START } from './waves';

/**
 * The long march (waves 41–255): every 20 waves a new faction invades. Its monsters replace the regulars role for
 * role, keeping that role's stats and AI (a pistol pirate fights like an archer, a war boar charges like a knight),
 * so balance stays put while each lap looks new. Skins are hi-res atlas keys from scripts/import_art.py (factions).
 */
export interface Faction {
  id: string;
  name: string;
  /** Skin per role; a list mixes several looks in one horde. */
  skins: Partial<Record<EnemyId, string | string[]>>;
  /** Boss art, rotated across this faction's boss waves. */
  bosses: string[];
}

const BOSS_IDS: EnemyId[] = ['goblin_king', 'grand_witch', 'illusion', 'black_knight', 'ancient_dragon'];

export const FACTIONS: Faction[] = [
  {
    id: 'beasts', name: 'THE PLAGUE BEASTS',
    skins: { goblin: 'zombie_wolf', imp: 'plague_rat', orc: 'plague_bear', troll: 'plague_bear', knight: 'zombie_elk', royal_guard: 'zombie_elk', king_captain: 'zombie_elk', skeleton: 'plague_zombie', dragon: 'chimera' },
    bosses: ['chimera', 'plague_bear'],
  },
  {
    id: 'village', name: 'THE POSSESSED VILLAGE',
    skins: { goblin: 'farmer', skeleton: 'cleaver_wife', orc: 'woodsman', troll: 'blacksmith', knight: 'blacksmith', royal_guard: 'woodsman', witch: 'cultist', necromancer: 'cultist', imp: 'bat', assassin: 'shadow' },
    bosses: ['butcher', 'minotaur'],
  },
  {
    id: 'desert', name: 'THE DESERT RAIDERS',
    skins: { goblin: 'bandit', goblin_archer: 'bandit_archer', royal_archer: 'bandit_archer', assassin: 'spear_thrower', orc: 'bandit_captain', knight: 'bandit_captain', royal_guard: 'bandit_captain', king_captain: 'bandit_captain', skeleton: 'mummy', necromancer: 'pharaoh', witch: 'pharaoh', imp: 'bat', dragon: 'red_demon' },
    bosses: ['pharaoh', 'chimera'],
  },
  {
    id: 'pirates', name: 'THE PIRATE ARMADA',
    skins: { goblin: 'pirate', goblin_archer: 'pistoleer', royal_archer: 'pistoleer', orc: 'blunderbuss', troll: 'blunderbuss', knight: 'skeleton_captain', royal_guard: 'skeleton_captain', king_captain: 'skeleton_captain', dragon: 'sea_serpent', imp: 'bat' },
    bosses: ['kraken', 'sea_serpent'],
  },
  {
    id: 'swamp', name: 'THE DROWNED SWAMP',
    skins: { goblin: 'crocodile', skeleton: 'slime', orc: 'bog_treant', troll: 'bog_treant', witch: 'swamp_witch', necromancer: 'swamp_witch', imp: 'bat', dragon: 'sea_serpent' },
    bosses: ['swamp_hydra', 'hydra'],
  },
  {
    id: 'boars', name: 'THE BOARMEN HORDE',
    skins: { goblin: 'pig_butcher', knight: 'war_boar', royal_guard: 'war_boar', king_captain: 'war_boar', orc: 'boar_brute', troll: 'boar_brute', witch: 'boar_shaman', necromancer: 'boar_shaman' },
    bosses: ['minotaur', 'boar_brute'],
  },
  {
    id: 'elves', name: 'THE DARK ELVES',
    skins: { goblin: 'blade_dancer', assassin: 'blade_dancer', goblin_archer: 'elf_crossbow', royal_archer: 'elf_crossbow', witch: 'elf_sorceress', necromancer: 'elf_sorceress', knight: 'elf_knight', royal_guard: 'elf_knight', king_captain: 'elf_knight', imp: 'spider' },
    bosses: ['demon_lord', 'elf_knight'],
  },
  {
    id: 'crypt', name: 'THE RESTLESS CRYPT',
    skins: { goblin: 'slime', imp: 'bat', skeleton: 'mummy', assassin: 'shadow', necromancer: 'lich', witch: 'lich', orc: 'plague_zombie', troll: 'butcher', knight: 'death_knight', royal_guard: 'death_knight' },
    bosses: ['bone_dragon', 'lich'],
  },
  {
    id: 'cult', name: 'THE CULT OF FIRE',
    skins: { witch: 'cultist', necromancer: 'cultist', goblin: 'hellhound', skeleton: 'plague_zombie', knight: 'frost_knight', royal_guard: 'frost_knight', king_captain: 'frost_knight', imp: 'gargoyle', dragon: 'red_demon', orc: 'minotaur' },
    bosses: ['balrog', 'red_demon'],
  },
  {
    id: 'wild', name: 'THE DEEP WOOD',
    skins: { goblin: 'spider', orc: 'minotaur', troll: 'treant', imp: 'gargoyle', knight: 'minotaur', witch: 'lich', dragon: 'red_demon', skeleton: 'plague_zombie' },
    bosses: ['beholder', 'treant'],
  },
  {
    id: 'titans', name: 'THE TITANS AWAKEN',
    skins: { goblin: 'hellhound', orc: 'minotaur', troll: 'rune_golem', knight: 'death_knight', royal_guard: 'death_knight', imp: 'gargoyle', dragon: 'bone_dragon', witch: 'lich', necromancer: 'lich', skeleton: 'mummy' },
    bosses: ['rune_golem', 'beholder', 'balrog', 'bone_dragon', 'death_knight', 'hydra', 'demon_lord', 'chimera', 'kraken', 'xeno_queen'],
  },
];

/** Eternal Chaos (101+): the thing that drove the King mad crawls out of him, and its brood follows. */
export const FLAYERS: Faction = {
  id: 'flayers', name: 'THE MIND FLAYERS EMERGE',
  skins: {
    goblin: ['xeno', 'brainling', 'larva'], imp: ['void_fly', 'ufo', 'drone'], skeleton: ['fk2_sword', 'fk2_mace'],
    orc: 'crab_brute', troll: ['fk_greatsword', 'fk2_greatsword'], knight: ['fk_sword', 'fk2_sword'], royal_guard: ['fk_mace', 'fk2_mace'],
    king_captain: ['fk_halberd', 'fk2_halberd'], goblin_archer: ['fl_hunter', 'grey_gunner'], royal_archer: ['fl_crossbow', 'fl_ranger', 'fl_archer_elite'],
    witch: ['fl_acolyte', 'fl_pyromancer'], necromancer: ['fl_lich', 'fl_elder'], assassin: 'void_scorpion', dragon: ['brain', 'orb_drone'],
  },
  bosses: ['flayer_king', 'xeno_queen', 'elder_brain', 'brain_spider'],
};

export const FACTION_START = 41;
/** Waves 41-89: seven invading factions, seven waves each. */
export const FACTION_LAP = 7;
/** THE MADNESS (90-99) is the Titans' stretch. */
const MADNESS_FACTION = 'titans';

/** The faction invading on this wave, if any (none in the hand-built acts or the King's fight and beyond). */
export function factionFor(wave: number): Faction | null {
  if (wave > KING_WAVE) return FLAYERS;
  if (wave < FACTION_START || wave === KING_WAVE) return null;
  if (wave >= MADNESS_START) return FACTIONS.find((f) => f.id === MADNESS_FACTION) ?? FACTIONS[FACTIONS.length - 1];
  return FACTIONS[Math.min(FACTIONS.length - 1, Math.floor((wave - FACTION_START) / FACTION_LAP))];
}

/** The Mothership (the "star" that fell) first comes down ten waves into Eternal Chaos, then every 50th wave. */
export function isMothershipWave(wave: number): boolean {
  return wave === KING_WAVE + 10 || (wave > KING_WAVE + 10 && wave % 50 === 0);
}

/** Hi-res skin for an enemy on this wave, or undefined to keep its own art. */
export function skinFor(wave: number, id: EnemyId): string | undefined {
  const f = factionFor(wave);
  if (!f) return undefined;
  if (BOSS_IDS.includes(id) && isMothershipWave(wave)) return 'mothership';
  if (BOSS_IDS.includes(id)) return f.bosses[Math.floor(wave / 5) % f.bosses.length];
  const s = f.skins[id];
  // Cosmetic only, so a plain random pick keeps seeded runs (daily challenge) identical.
  return Array.isArray(s) ? s[Math.floor(Math.random() * s.length)] : s;
}

/** Display names for skins (boss bar, defeat callouts, bestiary). */
export const SKIN_NAMES: Record<string, string> = {
  gargoyle: 'Gargoyle', slime: 'Bone Slime', bat: 'Vampire Bat', mummy: 'Mummy', shadow: 'Shadow Stalker',
  cultist: 'Cultist', hellhound: 'Hellhound', plague_zombie: 'Plague Zombie', frost_knight: 'Frost Knight',
  treant: 'Treant', red_demon: 'Red Demon', sea_serpent: 'Sea Serpent', pharaoh: 'The Pharaoh',
  minotaur: 'Minotaur', lich: 'The Lich', spider: 'Giant Spider', butcher: 'The Butcher',
  death_knight: 'Death Knight', chimera: 'The Chimera', demon_lord: 'Demon Lord', hydra: 'The Hydra',
  balrog: 'The Balrog', bone_dragon: 'Bone Dragon', rune_golem: 'Rune Golem', beholder: 'The Beholder',
  bandit: 'Desert Bandit', bandit_archer: 'Bandit Archer', spear_thrower: 'Spear Thrower', bandit_captain: 'Bandit Captain',
  zombie_wolf: 'Zombie Wolf', plague_bear: 'Plague Bear', plague_rat: 'Plague Rat', zombie_elk: 'Zombie Elk',
  farmer: 'Possessed Farmer', blacksmith: 'Possessed Blacksmith', cleaver_wife: 'Possessed Cook', woodsman: 'Possessed Woodsman',
  pirate: 'Pirate', pistoleer: 'Pistoleer', blunderbuss: 'Blunderbuss Brute', skeleton_captain: 'Skeleton Captain',
  blade_dancer: 'Blade Dancer', elf_crossbow: 'Dark Elf Crossbow', elf_sorceress: 'Dark Elf Sorceress', elf_knight: 'Dark Elf Knight',
  pig_butcher: 'Boarman Butcher', war_boar: 'War Boar', boar_brute: 'Boarman Brute', boar_shaman: 'Boarman Shaman',
  bog_treant: 'Bog Treant', crocodile: 'Swamp Crocodile', swamp_hydra: 'Swamp Hydra', swamp_witch: 'Swamp Witch',
  kraken: 'The Kraken King',
  flayer_king: 'The Mind Flayed King', xeno_queen: 'The Xeno Queen', elder_brain: 'The Elder Brain', brain_spider: 'The Brain Spider', mothership: 'THE MOTHERSHIP', fk_sword: 'Flayed Knight', fk_mace: 'Flayed Guardian', fk_halberd: 'Flayed Halberdier', fk_greatsword: 'Flayed Champion',
  fk2_sword: 'Rusted Thrall', fk2_mace: 'Rusted Guardian', fk2_halberd: 'Rusted Halberdier', fk2_greatsword: 'Rusted Champion',
  fl_hunter: 'Thrall Hunter', fl_crossbow: 'Thrall Crossbow', fl_ranger: 'Flayed Ranger', fl_archer_elite: 'Flayer Archer',
  fl_acolyte: 'Flayer Acolyte', fl_pyromancer: 'Flayer Pyromancer', fl_lich: 'Flayer Lich', fl_elder: 'Elder Brain',
  xeno: 'Void Stalker', grey_gunner: 'Grey Gunner', brain: 'Floating Brain', crab_brute: 'Void Crab',
  ufo: 'Saucer', drone: 'Probe Drone', orb_drone: 'Tesla Orb',
  brainling: 'Brainling', larva: 'Void Larva', void_fly: 'Void Fly', void_scorpion: 'Void Scorpion',
};
