import type Phaser from 'phaser';
import type { EliteMod, EnemyDef } from '../config/enemies';
import type { Element, SpellId } from '../config/types';

export interface Enemy {
  id: number;
  active: boolean;
  def: EnemyDef;
  /** Faction skin (hi-res atlas key) replacing this enemy's art on the long march, or ''. */
  skin: string;
  /** Last drawn facing and pose (co-op snapshots). */
  nd?: number;
  np?: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kx: number;
  ky: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  scale: number;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  facing: 1 | -1;
  /** Behaviour state machine. */
  state: string;
  stateT: number;
  timer: number;
  timer2: number;
  timer3: number;
  attackCd: number;
  tx: number;
  ty: number;
  burnDps: number;
  burnT: number;
  chill: number;
  chillT: number;
  frozenT: number;
  flashT: number;
  elite: EliteMod | null;
  reassembled: boolean;
  pile: boolean;
  required: boolean;
  spawnT: number;
  airborne: number;
  invuln: boolean;
  phase: number;
  animT: number;
  jitter: number;
  /** Set when the boss is an illusion source etc. */
  ownerId: number;
  /** Has walked inside the arena walls (then gets clamped to them). */
  inside: boolean;
  dmgMult: number;
  /** Seconds since spawn (used for summon lifetimes). */
  age: number;
  /** Scratch values for multi-step attacks (boss scripts). */
  count: number;
  sx: number;
  sy: number;
  /** Spell fusion: element mark left by the last spell hit, and the per-enemy reaction cooldown. */
  mark: import('../config/types').Element | null;
  markT: number;
  fuseT: number;
  poisonDps: number;
  poisonT: number;
  hexT: number;
  rootT: number;
  /** Attack-rate multiplier from the wave parameter table. */
  rate: number;
  champion: boolean;
  /** Formation leader id for royal guards (-1 = none). */
  squad: number;
  /** Seconds since last damaged (troll regeneration). */
  lastHitT: number;
  /** Direction the enemy faces (shield arc). */
  faceA: number;
  /** Cloaked (assassins): mostly invisible and ignored by homing. */
  cloaked: boolean;
}

export type ProjOwner = 'player' | 'enemy';

export interface Proj {
  id: number;
  /** Row in the hi-res bolt sheet (assets/hd/proj8.png), or -1 for pixel art. */
  hdRow: number;
  /** Frame in the hi-res enemy projectile sheet (assets/hd/proj_enemy.webp), or -1. */
  ehd: number;
  active: boolean;
  owner: ProjOwner;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  element: Element;
  life: number;
  pierce: number;
  hits: number[];
  spell: SpellId | null;
  homing: number;
  explode: number;
  chain: number;
  curse: boolean;
  /** Enemy projectiles: closest approach to the player (near-miss detection). */
  minDist: number;
  grazed: boolean;
  sprite: Phaser.GameObjects.Image;
  spin: number;
  trail: number;
  /** Set for shrapnel so it can't re-trigger shatter loops. */
  shrapnel: boolean;
}

export type ZoneKind =
  | 'flame_wall'
  | 'blizzard'
  | 'ball'
  | 'meteor'
  | 'flamethrower'
  | 'thunderstorm'
  | 'smash'
  | 'leap'
  | 'curse_zone'
  | 'spawn'
  | 'shock'
  | 'hex'
  | 'poison_cloud'
  | 'entangle'
  | 'orb'
  | 'vortex'
  | 'singularity'
  | 'wrath'
  | 'fire_ground'
  | 'beam'
  | 'cone';

export interface Zone {
  kind: ZoneKind;
  x: number;
  y: number;
  r: number;
  t: number;
  dur: number;
  dmg: number;
  /** Generic extra values. */
  a: number;
  b: number;
  tick: number;
  owner: number;
  done: boolean;
  /** For spawn zones: what to spawn when the telegraph completes. */
  spawn?: { enemy: import('../config/types').EnemyId; elite: EliteMod | null; required: boolean; hpScale: number; champion?: boolean };
  /** Flame wall segments etc. */
  points?: { x: number; y: number }[];
  angle?: number;
  sprite?: Phaser.GameObjects.Image;
}

export type PickupKind = 'xp' | 'gold' | 'heart' | 'item';

export interface Pickup {
  active: boolean;
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  life: number;
  magnet: boolean;
  sprite: Phaser.GameObjects.Image;
  bob: number;
  item?: import('./items').Item;
}
