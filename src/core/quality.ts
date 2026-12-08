/**
 * Render quality: the 480x240 world is drawn at 4x (HIGH), 3x (BALANCED) or 2x (PERFORMANCE) detail.
 * AUTO starts at the level this device settled on last time and steps down one level whenever a few
 * seconds of play run slow (average under ~52 fps, or too many long frames).
 */
import type Phaser from 'phaser';
import { ARENA, RENDER_SCALE, RENDER_SCALE_FORCED } from '../config/balance';

export type GraphicsSetting = 'auto' | 'high' | 'balanced' | 'performance';
export const GRAPHICS_LEVELS: Record<Exclude<GraphicsSetting, 'auto'>, number> = { high: 4, balanced: 3, performance: 2 };
const AUTO_KEY = 'battle-mage.autoScale';

let current = RENDER_SCALE;

export function renderScale(): number {
  return current;
}

function storedAuto(): number {
  try {
    const n = Number(localStorage.getItem(AUTO_KEY));
    return n >= 2 && n <= 4 ? n : 4;
  } catch {
    return 4;
  }
}

/** The scale to boot with for this setting (?rs= in the URL always wins). */
export function initialScale(setting: GraphicsSetting): number {
  if (RENDER_SCALE_FORCED) return (current = RENDER_SCALE);
  current = setting === 'auto' ? storedAuto() : GRAPHICS_LEVELS[setting];
  return current;
}

/** Resize the canvas and re-zoom every running scene's camera. */
export function applyScale(game: Phaser.Game, rs: number): void {
  if (RENDER_SCALE_FORCED || rs === current) return;
  current = rs;
  game.scale.resize(ARENA.width * rs, ARENA.height * rs);
  for (const s of game.scene.getScenes(true)) s.cameras.main.setZoom(rs);
}

export function applySetting(game: Phaser.Game, setting: GraphicsSetting): void {
  if (setting === 'auto') {
    // Picking AUTO again starts it fresh from HIGH.
    try {
      localStorage.removeItem(AUTO_KEY);
    } catch {
      /* storage blocked */
    }
  }
  applyScale(game, setting === 'auto' ? storedAuto() : GRAPHICS_LEVELS[setting]);
}

/**
 * AUTO's watchdog, fed every rendered frame with the real frame time (ms). Steps down one level after a
 * slow 3 s window and remembers it for next time.
 */
export class FrameWatch {
  private t = 0;
  private frames = 0;
  private slow = 0;

  constructor(private game: Phaser.Game, private setting: () => GraphicsSetting) {}

  feed(ms: number): void {
    if (RENDER_SCALE_FORCED || this.setting() !== 'auto' || current <= 2) return;
    if (ms > 250) return; // tab switch / stall: not a frame-rate signal
    this.t += ms;
    this.frames++;
    if (ms > 24) this.slow++;
    if (this.t < 3000) return;
    const fps = (this.frames * 1000) / this.t;
    const slowFrac = this.slow / this.frames;
    this.t = 0;
    this.frames = 0;
    this.slow = 0;
    if (fps >= 52 && slowFrac <= 0.12) return;
    const next = current - 1;
    applyScale(this.game, next);
    try {
      localStorage.setItem(AUTO_KEY, String(next));
    } catch {
      /* storage blocked */
    }
  }
}
