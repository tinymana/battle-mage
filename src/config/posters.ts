/**
 * Collectible posters, shown in the Wizard Tower's POSTERS tab. Each one is unlocked by
 * achievements, so there is nothing extra to save: a poster is owned once all of its
 * achievements are. The photoreal movie posters are the legendary tier and need several.
 */
import { ACHIEVEMENTS } from './achievements';

export interface PosterDef {
  id: string;
  name: string;
  /** Achievement id(s) that unlock it; every one is needed. */
  unlock: string | string[];
  /** Legendary tier (gold frame). */
  legendary?: boolean;
  /** Hint shown while locked. */
  hint: string;
  /** Full image and gallery thumbnail, under public/. */
  img: string;
  thumb: string;
}

export const POSTERS: PosterDef[] = [
  { id: 'starfall', name: 'Starfall', unlock: 'goblin_king', hint: 'Defeat the Goblin King', img: 'assets/posters/starfall.webp', thumb: 'assets/posters/starfall_thumb.webp' },
  { id: 'tower_siege', name: 'The Tower Under Siege', unlock: 'tower', hint: 'Buy a Wizard Tower upgrade', img: 'assets/posters/tower_siege.webp', thumb: 'assets/posters/tower_siege_thumb.webp' },
  { id: 'fusion', name: 'Starfall Annihilation', unlock: 'first_fusion', hint: 'Set off a spell fusion', img: 'assets/posters/fusion.webp', thumb: 'assets/posters/fusion_thumb.webp' },
  { id: 'wilderness', name: 'The Infested Wilderness', unlock: 'shepherd', hint: 'Rescue 100 animals', img: 'assets/posters/wilderness.webp', thumb: 'assets/posters/wilderness_thumb.webp' },
  { id: 'fortress', name: 'The Fortress Falls', unlock: 'together', hint: 'Finish an online co-op run', img: 'assets/posters/fortress.webp', thumb: 'assets/posters/fortress_thumb.webp' },
  { id: 'armory', name: 'Stand with the King', unlock: 'black_knight', hint: 'Defeat the Black Knight', img: 'assets/posters/armory.webp', thumb: 'assets/posters/armory_thumb.webp' },
  { id: 'summit', name: 'The Frozen Summit', unlock: 'dragon_slayer', hint: 'Defeat the Ancient Dragon', img: 'assets/posters/summit.webp', thumb: 'assets/posters/summit_thumb.webp' },
  { id: 'coast', name: 'The Fleet Has Landed', unlock: 'wave_100', hint: 'Reach wave 100', img: 'assets/posters/coast.webp', thumb: 'assets/posters/coast_thumb.webp' },
  { id: 'hive', name: 'Into the Alien Hive', unlock: 'bestiary_50', hint: 'Defeat 50 kinds of monster', img: 'assets/posters/hive.webp', thumb: 'assets/posters/hive_thumb.webp' },
  { id: 'royal_keep', name: 'The Royal Keep', unlock: 'regicide', hint: 'Defeat the Mad King', img: 'assets/posters/royal_keep.webp', thumb: 'assets/posters/royal_keep_thumb.webp' },
  { id: 'true_horror', name: 'The True Horror Awakens', unlock: 'into_chaos', hint: 'Reach wave 257', img: 'assets/posters/true_horror.webp', thumb: 'assets/posters/true_horror_thumb.webp' },
  { id: 'summit_8bit', name: 'The Frozen Summit (8-Bit)', unlock: 'fusion_4', hint: 'Discover 4 spell fusions', img: 'assets/posters/summit_8bit.webp', thumb: 'assets/posters/summit_8bit_thumb.webp' },
  { id: 'hive_8bit', name: 'Into the Alien Hive (8-Bit)', unlock: 'massacre', hint: 'Defeat 1,000 enemies in one run', img: 'assets/posters/hive_8bit.webp', thumb: 'assets/posters/hive_8bit_thumb.webp' },
  { id: 'coast_8bit', name: 'The Star Armada Lands (8-Bit)', unlock: 'full_party', hint: 'Unlock all four heroes', img: 'assets/posters/coast_8bit.webp', thumb: 'assets/posters/coast_8bit_thumb.webp' },
  { id: 'invasion', name: 'Magic Clashes with the Stars', unlock: 'mothership', hint: 'Bring down the Mothership', img: 'assets/posters/invasion.webp', thumb: 'assets/posters/invasion_thumb.webp' },
  { id: 'movie_stars_fell', name: 'When the Stars Fell', unlock: ['score_1m', 'combo_150'], hint: 'Score 1,000,000 in one run AND build a 150-hit combo', legendary: true, img: 'assets/posters/movie_stars_fell.webp', thumb: 'assets/posters/movie_stars_fell_thumb.webp' },
  { id: 'movie_clash', name: 'Magic Clashes with the Stars: The Movie', unlock: ['fusion_all', 'collector'], hint: 'Discover every spell fusion AND collect 8 legendaries', legendary: true, img: 'assets/posters/movie_clash.webp', thumb: 'assets/posters/movie_clash_thumb.webp' },
  { id: 'movie_throne', name: 'The Invasion Has Taken the Throne', unlock: ['regicide', 'mothership'], hint: 'Defeat the Mad King AND bring down the Mothership', legendary: true, img: 'assets/posters/movie_throne.webp', thumb: 'assets/posters/movie_throne_thumb.webp' },
  { id: 'king_secret', name: "The King's Secret", unlock: ['regicide', 'career_10k', 'deathless'], hint: 'Defeat the Mad King, defeat 10,000 enemies AND reach wave 15 without losing a life', legendary: true, img: 'assets/posters/king_secret.webp', thumb: 'assets/posters/king_secret_thumb.webp' },
  { id: 'movie_fallen', name: 'The Stars Have Fallen', unlock: ACHIEVEMENTS.map((a) => a.id), hint: 'Earn every achievement', legendary: true, img: 'assets/posters/movie_fallen.webp', thumb: 'assets/posters/movie_fallen_thumb.webp' },
];

const needs = (p: PosterDef): string[] => (Array.isArray(p.unlock) ? p.unlock : [p.unlock]);
export const posterOwned = (p: PosterDef, achievements: readonly string[]): boolean => needs(p).every((id) => achievements.includes(id));
/** How many of a poster's achievements are done. */
export const posterProgress = (p: PosterDef, achievements: readonly string[]): [number, number] => [needs(p).filter((id) => achievements.includes(id)).length, needs(p).length];
/** Posters that this achievement just completed (given the achievements now earned). */
export const postersCompletedBy = (achievementId: string, achievements: readonly string[]): PosterDef[] =>
  POSTERS.filter((p) => needs(p).includes(achievementId) && posterOwned(p, achievements));
export const postersOwned = (achievements: readonly string[]): PosterDef[] => POSTERS.filter((p) => posterOwned(p, achievements));
