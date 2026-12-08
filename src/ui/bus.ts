/** Messages between the Phaser simulation and the HTML UI. */
import { Emitter } from '../core/events';
import type { SlotId, SpellId } from '../config/types';

export interface SlotHud {
  slot: SlotId;
  spell: SpellId | null;
  cd: number;
  cdMax: number;
  affordable: boolean;
}

export interface HudState {
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  xp: number;
  xpNext: number;
  level: number;
  points: number;
  wave: number;
  waveTitle: string;
  remaining: number;
  score: number;
  multiplier: number;
  streak: number;
  panic: number;
  panicMax: number;
  panicActive: boolean;
  panicLeft: number;
  time: number;
  gold: number;
  dashCd: number;
  dashMax: number;
  cursed: boolean;
  slots: SlotHud[];
  boss: { name: string; hp: number; max: number; phase: number } | null;
  recovery: number | null;
  /** Player position as fractions of the arena (for fading the HUD out of the way). */
  px: number;
  py: number;
  souls: number;
  bag: number;
  comboT: number;
  comboName: string;
  cows: number;
  chickens: number;
  rescued: number;
  herd: number;
  lives: number;
}

export interface GameOverData {
  score: number;
  wave: number;
  time: number;
  kills: number;
  bosses: number;
  bestStreak: number;
  level: number;
  gold: number;
  essence: number;
  damageBySpell: { spell: string; name: string; dmg: number }[];
  build: { name: string; rank: number; max: number; discipline: string }[];
  discovered: string[];
  newBests: string[];
  mode: 'standard' | 'daily';
  seed: string;
  cheated: boolean;
  runId: string;
  kingTime: number | null;
  /** Online co-op run: goes on the CO-OP board under the crew's names. */
  coop?: { crew: string; players: number };
  /** This browser was a guest (the host submits the crew's score). */
  coopGuest?: boolean;
  gear: { name: string; rarity: string }[];
  /** Achievement names earned during the run. */
  achievements?: string[];
}

export interface UIEvents extends Record<string, unknown> {
  hud: HudState;
  callout: { text: string; kind: 'info' | 'warn' | 'big' | 'announcer' };
  banner: { title: string; subtitle: string; boss?: boolean; party?: boolean; img?: string };
  recovery: { active: boolean; wave: number; bonus: number; rescued?: number; total?: number };
  comboTier: { name: string; hits: number; level: number };
  comboEnd: { hits: number; name: string; broken: boolean };
  levelBurst: { level: number };
  screenBlood: { count: number; big: boolean };
  gameover: GameOverData;
  pause: boolean;
  levelup: { level: number; points: number };
  victory: { title: string; subtitle: string; cutscene?: 'king' | 'ending' };
  cutscene: { id: 'mothership' };
  started: { mode: 'standard' | 'daily' };
  loot: { name: string; rarity: string };
  achievement: AchievementToast;
}

export interface AchievementToast {
  id: string;
  name: string;
  desc: string;
  tier: 'bronze' | 'silver' | 'gold';
  essence: number;
  /** Hero name unlocked with it. */
  hero?: string;
}

export interface UICommands extends Record<string, unknown> {
  pause: boolean;
  nextWave: undefined;
  holdRecovery: boolean;
  quit: undefined;
  restart: undefined;
  buildChanged: undefined;
}

export const ui = new Emitter<UIEvents>();
export const commands = new Emitter<UICommands>();
