import type Phaser from 'phaser';
import type { AnnouncerKey, SfxName, VoiceSlug } from '../audio/audio';
import type { Rng } from '../core/rng';
import type { Element, SpellId, Stats } from '../config/types';
import type { Build } from './build';
import type { Fx } from './fx';
import type { Enemy } from './types';

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  mana: number;
  invulnT: number;
  dashT: number;
  dashCd: number;
  dashVx: number;
  dashVy: number;
  aimX: number;
  aimY: number;
  facing: 1 | -1;
  cursedT: number;
  castAnimT: number;
  alive: boolean;
  cooldowns: Partial<Record<SpellId, number>>;
  boltTimers: { primary: number; secondary: number };
  damageTakenThisWave: number;
}

/** The services every gameplay system can reach. Implemented by GameScene. */
export interface World {
  readonly phaser: Phaser.Scene;
  readonly player: PlayerState;
  readonly build: Build;
  readonly fx: Fx;
  readonly rng: { spawn: Rng; loot: Rng; ai: Rng };
  readonly runTime: number;
  readonly wave: number;
  readonly panicActive: boolean;
  stats(): Stats;
  damagePlayer(amount: number, fromX: number, fromY: number, opts?: { curse?: boolean; unblockable?: boolean }): boolean;
  onEnemyKilled(e: Enemy, element: Element | null): void;
  addPanic(amount: number): void;
  sfx(name: SfxName, pitch?: number): void;
  announce(key: AnnouncerKey): void;
  /** Recorded voice line (no-op until the recording exists). */
  voice(slug: VoiceSlug): void;
  callout(text: string, kind?: 'info' | 'warn' | 'big'): void;
  telegraph(): Phaser.GameObjects.Graphics;
}
