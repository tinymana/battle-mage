import Phaser from 'phaser';
import HD_JSON from '../../public/assets/hd/hd.json';

/**
 * Hi-res character atlases from scripts/import_art.py.
 * Rows 0–7 are the 8 facings (N, NE, E, SE, S, SW, W, NW); walk sheets have a 6-frame cycle per row.
 * Turnaround characters have one frame per facing plus a 9th row of poses that face east:
 * [attack1, attack2, special1, special2, special3].
 */
export interface HdMeta {
  cols: number;
  rows: number;
  cw: number;
  ch: number;
  frames: number;
  poses: number;
  originY: number;
  scale: number;
  /** 8-way attack art: column 1 of each facing is the attack frame (any pose shows it). */
  attack?: number;
  /** Hero atlases: columns holding the dodge and hit frames. */
  dodge?: number;
  hit?: number;
  /** fusionfx: drawn width (px) of each row's peak frame, for sizing blasts. */
  peak?: number[];
  /** File extension (faction monsters ship as WebP). */
  ext?: string;
}

export const HD_META = HD_JSON as Record<string, HdMeta>;

/** Arenas with painted backgrounds. */
export const ARENA_ART = ['goblin_forest', 'royal_courtyard', 'haunted_graveyard', 'dragons_lair', 'kings_throne_room', 'eternal_void'] as const;

export const enum Pose {
  Attack1 = 0,
  Attack2 = 1,
  Special1 = 2,
  Special2 = 3,
  Special3 = 4,
}

/** Background-load every atlas after boot; sprites keep their pixel art until theirs arrives. */
export function loadHd(scene: Phaser.Scene): void {
  let queued = 0;
  for (const [key, m] of Object.entries(HD_META)) {
    const tex = `hd_${key}`;
    if (scene.textures.exists(tex)) continue;
    scene.load.spritesheet(tex, `assets/hd/${key}.${m.ext ?? 'png'}`, { frameWidth: m.cw, frameHeight: m.ch });
    queued++;
  }
  // Spell effects: 8 bolt types x 8 facings, and 6 ground blasts x 6 frames.
  if (!scene.textures.exists('hdproj')) {
    scene.load.spritesheet('hdproj', 'assets/hd/proj8.png', { frameWidth: 64, frameHeight: 64 });
    scene.load.spritesheet('hdground', 'assets/hd/ground_fx.webp', { frameWidth: 192, frameHeight: 144 });
    scene.load.spritesheet('hdbarrel', 'assets/hd/barrels.png', { frameWidth: 72, frameHeight: 72 });
    scene.load.spritesheet('hdcomic', 'assets/hd/comic.png', { frameWidth: 160, frameHeight: 112 });
    scene.load.spritesheet('hdbursts', 'assets/hd/gore_bursts.webp', { frameWidth: 128, frameHeight: 96 });
    scene.load.spritesheet('hdpickups', 'assets/hd/pickups.png', { frameWidth: 64, frameHeight: 64 });
    scene.load.spritesheet('hdking', 'assets/hd/king_balcony.png', { frameWidth: 192, frameHeight: 184 });
    scene.load.spritesheet('hdcallouts', 'assets/hd/callouts.webp', { frameWidth: 128, frameHeight: 96 });
    scene.load.spritesheet('hdprops', 'assets/hd/props.webp', { frameWidth: 96, frameHeight: 96 });
    scene.load.spritesheet('hdgibs', 'assets/hd/gore_flayer.webp', { frameWidth: 64, frameHeight: 64 });
    scene.load.spritesheet('hdeproj', 'assets/hd/proj_enemy.webp', { frameWidth: 64, frameHeight: 64 });
    scene.load.spritesheet('hdtraps', 'assets/hd/traps.webp', { frameWidth: 128, frameHeight: 96 });
    scene.load.spritesheet('hdportals', 'assets/hd/portals.webp', { frameWidth: 160, frameHeight: 128 });
    queued += 13;
  }
  // Painted arenas (1920x960, shown at 1/4): floors fitted to ARENA.wallX/wallTop/wallBottom by scripts.
  for (const a of ARENA_ART) {
    const tex = `arenahd_${a}`;
    if (scene.textures.exists(tex)) continue;
    scene.load.image(tex, `assets/hd/arena_${a}.webp`);
    queued++;
  }
  if (!queued) return;
  scene.load.on(Phaser.Loader.Events.FILE_COMPLETE, (k: string) => {
    // Smooth filtering: the atlases are drawn at 4x and shown at 1/4, sometimes scaled for elites and bosses.
    if (k.startsWith('hd_') || k.startsWith('arenahd_') || k === 'hdproj' || k === 'hdground' || k === 'hdcomic' || k === 'hdbursts' || k.startsWith('hd')) scene.textures.get(k).setFilter(Phaser.Textures.FilterMode.LINEAR);
  });
  scene.load.start();
}

/** Screen-space direction (y down) to a facing row: 0 = N, 2 = E, 4 = S, 6 = W. */
export function dir8(dx: number, dy: number): number {
  const a = Math.atan2(dx, -dy);
  return (((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8);
}

export interface HdState {
  /** Facing row, from dir8(). */
  dir: number;
  moving: boolean;
  /** Animation clock in seconds. */
  t: number;
  /** A pose from the 9th row, or -1. Poses face east and are flipped when `west` is set. */
  pose: number;
  west: boolean;
}

export interface HdResult {
  /** Extra vertical lift for the procedural hop of single-frame characters. */
  bob: number;
}

const NO_BOB: HdResult = { bob: 0 };

/**
 * Puts the hi-res atlas for `key` on the sprite (if it's loaded and enabled) and picks its frame.
 * Returns null when the caller should keep drawing pixel art. `baseScale` is the world scale the
 * pixel sprite would have had; the atlas factor is applied on top.
 */
/** Special poses for hero atlases (fall back to idle when an atlas has no such column). */
export const POSE_DODGE = 100;
export const POSE_HIT = 101;

/** Atlases whose dodge/hit poses live in a separate sheet. */
const ACTION_ALT: Record<string, string> = { wizard: 'mage_action' };

export function applyHd(s: Phaser.GameObjects.Sprite, key: string, st: HdState, baseScale: number, enabled: boolean): HdResult | null {
  const alt = ACTION_ALT[key];
  if (alt && (st.pose === POSE_DODGE || st.pose === POSE_HIT) && s.scene.textures.exists(`hd_${alt}`)) key = alt;
  const m = HD_META[key];
  const tex = `hd_${key}`;
  if (!enabled || !m || !s.scene.textures.exists(tex)) {
    if (s.texture.key.startsWith('hd_')) {
      // Switching back to pixel art: the caller re-picks the pixel frame next.
      s.setTexture(key, 0).setOrigin(0.5, key === 'cow' || key === 'chicken' ? 1 : 0.92).setAngle(0);
    }
    return null;
  }
  if (s.texture.key !== tex) s.setTexture(tex, 0);
  s.setOrigin(0.5, m.originY);
  let frame: number;
  let flip = false;
  let res = NO_BOB;
  if (m.attack) {
    // Idle or attack, facing any of 8 ways; walking gets the procedural hop.
    const special = st.pose === POSE_DODGE ? m.dodge : st.pose === POSE_HIT ? m.hit : undefined;
    const col = special ?? (st.pose >= 0 && st.pose < POSE_DODGE ? 1 : 0);
    frame = st.dir * m.cols + col;
    if (st.moving && st.pose < 0) {
      const ph = st.t * 13;
      res = { bob: Math.abs(Math.sin(ph)) * 1.6 };
      s.setAngle(Math.sin(ph) * 5);
    } else s.setAngle(0);
  } else if (st.pose >= 0 && st.pose < POSE_DODGE && m.poses > 0) {
    frame = 8 * m.cols + Math.min(st.pose, m.poses - 1);
    flip = st.west;
    s.setAngle(0);
  } else if (m.frames > 1) {
    frame = st.dir * m.cols + (st.moving ? Math.floor(st.t * 10) % m.frames : 0);
    s.setAngle(0);
  } else {
    frame = st.dir * m.cols;
    if (st.moving) {
      // Turnaround art has no walk cycle: a quick hop and waddle sells the stride.
      const ph = st.t * 13;
      res = { bob: Math.abs(Math.sin(ph)) * 1.6 };
      s.setAngle(Math.sin(ph) * 5);
    } else s.setAngle(0);
  }
  if (Number(s.frame.name) !== frame) s.setFrame(frame);
  s.setFlipX(flip);
  s.setScale(baseScale * m.scale);
  return res;
}
