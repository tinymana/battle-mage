/**
 * Builds every runtime texture: procedural placeholders from sprites.ts (or
 * final PNGs when the manifest says they exist), the arena, and small helper
 * textures. Also renders icons/portraits as data URLs for the HTML UI.
 */
import type Phaser from 'phaser';
import { ALL_ARENAS, paintArena } from './arena2';
import { map } from './pixel';
import { ASSET_MANIFEST } from './manifest';
import { makeCanvas, paint, strip } from './pixel';
import { ICON_SPECS, SPRITE_SPECS } from './sprites';
import HD_ICON_LIST from './hd-icons.json';

function addStrip(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement, fw: number, fh: number, frames: number) {
  const tex = scene.textures.addCanvas(key, canvas)!;
  for (let i = 0; i < frames; i++) tex.add(i, 0, i * fw, 0, fw, fh);
}

/** Queue final PNGs for any manifest entries marked as final art. */
export function preloadFinalArt(scene: Phaser.Scene): void {
  for (const entry of ASSET_MANIFEST) {
    if (entry.file) scene.load.spritesheet(entry.key, entry.expected, { frameWidth: entry.frameWidth, frameHeight: entry.frameHeight });
  }
}

export function buildTextures(scene: Phaser.Scene): void {
  for (const spec of SPRITE_SPECS) {
    if (scene.textures.exists(spec.key)) continue; // final art already loaded
    const fw = Math.max(...spec.frames.map((f) => f.w));
    const fh = Math.max(...spec.frames.map((f) => f.h));
    addStrip(scene, spec.key, strip(spec.frames), fw, fh, spec.frames.length);
  }

  // 2x2 white pixel for particles.
  const px = makeCanvas(2, 2);
  px.getContext('2d')!.fillStyle = '#fff';
  px.getContext('2d')!.fillRect(0, 0, 2, 2);
  scene.textures.addCanvas('px', px);

  // Soft radial glow.
  const glow = makeCanvas(32, 32);
  const gctx = glow.getContext('2d')!;
  const grad = gctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 32, 32);
  scene.textures.addCanvas('glow', glow);

  // Pixel shadow ellipse.
  const sh = makeCanvas(12, 5);
  const sctx = sh.getContext('2d')!;
  sctx.fillStyle = 'rgba(8,4,16,0.8)';
  for (const [x, y, w] of [[3, 0, 6], [1, 1, 10], [0, 2, 12], [1, 3, 10], [3, 4, 6]]) sctx.fillRect(x, y, w, 1);
  scene.textures.addCanvas('shadow', sh);

  // Aim reticle (chevron pointing right).
  const ret = makeCanvas(7, 7);
  paint(ret.getContext('2d')!, { w: 7, h: 7, rows: ['y......', '.yy....', '..yyy..', '...yyyy', '..yyy..', '.yy....', 'y......'] });
  scene.textures.addCanvas('reticle', ret);

  for (const key of ALL_ARENAS) scene.textures.addCanvas(`arena_${key}`, paintArena(key));

  // Dropped equipment.
  for (const [key, m] of Object.entries(ITEM_MAPS)) {
    const c = makeCanvas(m.w, m.h);
    paint(c.getContext('2d')!, m);
    scene.textures.addCanvas(key, c);
  }
}

export const ITEM_MAPS = {
  i_staff: map(['..yy..', '.yOOy.', '..yy..', '..bb..', '..bb..', '..bb..', '..bb..', '..bb..', '..bB..', '..BB..']),
  i_hat: map(['...pk...', '..pPk...', '..pPpk..', '.ppPppk.', 'kyyyyyyk', 'kkkkkkkk']),
  i_robe: map(['.kk..kk.', 'kPpkkpPk', 'kPppppPk', '.kpyypk.', '.kppppk.', 'kpppyppk', 'kpppyppk', 'kkkkkkkk']),
  i_ring: map(['...cc...', '..kcck..', '.kyyyyk.', 'kyk..kyk', 'kyk..kyk', '.kyyyyk.', '..kkkk..']),
  i_amulet: map(['k.....k', '.k...k.', '..k.k..', '...y...', '..yry..', '.yrrry.', '..yry..', '...y...']),
};

/** Hi-res painted icons from the art pipeline (scripts/import_art.py icons). */
const HD_ICONS = new Set<string>(HD_ICON_LIST);

const urlCache = new Map<string, string>();

/** Item icon (by slot) as a data URL, for the gear screen. */
export function itemIconUrl(slot: string, scale = 4): string {
  if (HD_ICONS.has(`item_${slot}`)) return `assets/icons/item_${slot}.png`;
  const key = `item:${slot}:${scale}`;
  const hit = urlCache.get(key);
  if (hit) return hit;
  const m = ITEM_MAPS[`i_${slot}` as keyof typeof ITEM_MAPS];
  if (!m) return '';
  const c = makeCanvas(m.w * scale, m.h * scale);
  paint(c.getContext('2d')!, m, 0, 0, scale);
  const url = c.toDataURL();
  urlCache.set(key, url);
  return url;
}


/** Spell icon as a crisp scaled PNG data URL. */
export function iconUrl(id: string, scale = 4): string {
  if (HD_ICONS.has(id)) return `assets/icons/${id}.png`;
  const key = `icon:${id}:${scale}`;
  const hit = urlCache.get(key);
  if (hit) return hit;
  const m = ICON_SPECS[id];
  if (!m) return '';
  const c = makeCanvas(m.w * scale, m.h * scale);
  paint(c.getContext('2d')!, m, 0, 0, scale);
  const url = c.toDataURL();
  urlCache.set(key, url);
  return url;
}

/** Character portrait (frame 0) as a scaled PNG data URL. */
export function portraitUrl(key: string, scale = 3): string {
  const ck = `portrait:${key}:${scale}`;
  const hit = urlCache.get(ck);
  if (hit) return hit;
  const spec = SPRITE_SPECS.find((s) => s.key === key);
  if (!spec) return '';
  const f = spec.frames[0];
  const c = makeCanvas(f.w * scale, f.h * scale);
  paint(c.getContext('2d')!, f, 0, 0, scale);
  const url = c.toDataURL();
  urlCache.set(ck, url);
  return url;
}
