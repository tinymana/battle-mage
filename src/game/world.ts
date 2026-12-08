import type { EnemyId } from '../config/types';
import type { ComicFx } from './bursts';
import type { SpellFx } from './spellfx';
import type Phaser from 'phaser';
import type { AnnouncerKey, SfxName, VoiceSlug } from '../audio/audio';
import type { Rng } from '../core/rng';
import type { WaveParams } from '../config/waves';
import type { Element, SpellId, Stats } from '../config/types';
import type { Build } from './build';
import type { Fx } from './fx';
import type { GoreSystem } from './gore';
import type { Enemy } from './types';
import type { FusionDef } from '../config/fusions';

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
  /** Seconds left on the hit-reaction pose. */
  hitT?: number;
  dashCd: number;
  dashVx: number;
  dashVy: number;
  aimX: number;
  aimY: number;
  facing: 1 | -1;
  cursedT: number;
  castAnimT: number;
  /** Which hi-res pose the current cast shows (see art/hd Pose). */
  castPose: number;
  alive: boolean;
  cooldowns: Partial<Record<SpellId, number>>;
  boltTimers: { primary: number; secondary: number };
  damageTakenThisWave: number;
}

/** The services every gameplay system can reach. Implemented by GameScene. */
export interface World {
  readonly phaser: Phaser.Scene;
  readonly player: PlayerState;
  /** Co-op: point `player` at the hero this enemy is hunting while it updates (null restores the local hero). */
  /** Elements of the spells known this run (spell fusions need one of each). */
  knownElements(): ReadonlySet<Element>;
  /** Current arena (portal colours). */
  readonly arenaKey?: string;
  onFusion?(f: FusionDef): void;
  /** Run fn once per standing hero with `player` pointed at it (co-op: zones and hazards hit everyone). */
  eachHero?(fn: (p: PlayerState) => void): void;
  /** Heroes in the arena (co-op crew size); 1 solo. Scales wave health and head count. */
  crewSize?(): number;
  focus?(e: Enemy | null): void;
  /** Co-op: other heroes in the arena (for enemy shots and pickups). */
  otherHeroes?(): PlayerState[];
  /** Co-op: tell the guests an enemy died (they play its gore). */
  coopKill?(e: Enemy, element: Element | null, overkill: boolean): void;
  /** Co-op: a remote hero was hit. */
  hurtHero?(p: PlayerState, amount: number, fromX: number, fromY: number): boolean;
  readonly build: Build;
  readonly fx: Fx;
  readonly gore: GoreSystem;
  readonly spellFx: SpellFx;
  readonly comic: ComicFx;
  readonly rng: { spawn: Rng; loot: Rng; ai: Rng };
  readonly runTime: number;
  readonly wave: number;
  readonly panicActive: boolean;
  /** Draw characters with the hi-res atlases when they're loaded. */
  readonly hdArt: boolean;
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
  /** Current wave's parameter-table values. */
  waveParams(): WaveParams;
  /** Faction skin for an enemy spawning now (waves 41–255), if any. */
  skinFor(id: EnemyId): string | undefined;
  /** Summon allied creatures that fight for the player. */
  summon(kind: 'skeleton' | 'wolf', x: number, y: number, count: number, dmg: number, life: number): void;
  /** Player projectile hits a destructible arena object? */
  hitBarrel(x: number, y: number, r: number): boolean;
  /** Drop a pickup (props, chests). */
  dropLoot(kind: 'xp' | 'gold' | 'heart', x: number, y: number, value: number): void;
}
