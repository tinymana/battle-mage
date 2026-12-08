import Phaser from 'phaser';
import FX_META from '../../public/assets/hd/fx.json';
import type { Element } from '../config/types';

/** Ground rows in assets/hd/ground_fx.webp; each is rune, 4 burst frames, aftermath. */
const GROUND_ROW: Partial<Record<Element, number>> = Object.fromEntries(FX_META.ground.rows.map((r, i) => [r, i]));
const FRAMES = FX_META.ground.frames;
const CW = FX_META.ground.cw;
const MAX = 48;

interface Blast {
  sprite: Phaser.GameObjects.Sprite;
  row: number;
  t: number;
  /** Seconds for the four burst frames (looped when `loop` > 0). */
  burst: number;
  /** Extra seconds the burst keeps looping (vortex, singularity). */
  loop: number;
  /** Seconds the aftermath frame lingers before fading. */
  hold: number;
  active: boolean;
}

/**
 * Painted ground blasts (fire eruptions, ice spikes, lightning fields, shadow pits, thorns, arcane vortices)
 * played on spell impacts. Purely visual: damage stays in combat.ts.
 */
export class SpellFx {
  enabled = true;
  private pool: Blast[] = [];

  constructor(private scene: Phaser.Scene) {}

  private ready(): boolean {
    return this.enabled && this.scene.textures.exists('hdground');
  }

  /** One-shot blast; `loop` keeps the burst going (seconds), `hold` lingers on the aftermath. */
  blast(element: Element, x: number, y: number, r: number, opts: { burst?: number; loop?: number; hold?: number } = {}): void {
    const row = GROUND_ROW[element];
    if (row === undefined || !this.ready()) return;
    let b = this.pool.find((p) => !p.active);
    if (!b) {
      if (this.pool.length >= MAX) {
        // Recycle the oldest so big fights keep showing the newest hits.
        b = this.pool.reduce((a, c) => (c.t > a.t ? c : a));
      } else {
        b = { sprite: this.scene.add.sprite(0, 0, 'hdground', 0).setOrigin(0.5, 0.6), row: 0, t: 0, burst: 0, loop: 0, hold: 0, active: false };
        this.pool.push(b);
      }
    }
    Object.assign(b, { row, t: 0, burst: opts.burst ?? 0.42, loop: opts.loop ?? 0, hold: opts.hold ?? 0.25, active: true });
    const shown = Math.min(r, 95);
    b.sprite
      .setTexture('hdground', row * FRAMES + 1)
      .setVisible(true)
      .setAlpha(0.95)
      .setPosition(Math.round(x), Math.round(y))
      .setScale((shown * 2.3) / CW)
      // Enemies standing in the front half draw over the blast, the back half behind it.
      .setDepth(y - shown * 0.3);
  }

  update(dt: number): void {
    for (const b of this.pool) {
      if (!b.active) continue;
      b.t += dt;
      const s = b.sprite;
      let frame: number;
      if (b.t < b.burst + b.loop) {
        const k = b.t < b.burst ? (b.t / b.burst) * 4 : (b.t * 10) % 4;
        frame = 1 + Math.min(3, Math.floor(k));
      } else {
        frame = 5;
        const fadeT = b.t - b.burst - b.loop - b.hold;
        if (fadeT > 0) s.setAlpha(Math.max(0, 0.95 - fadeT / 0.35));
        if (fadeT > 0.35) {
          b.active = false;
          s.setVisible(false);
          continue;
        }
      }
      const f = b.row * FRAMES + frame;
      if (Number(s.frame.name) !== f) s.setFrame(f);
    }
  }

  clear(): void {
    for (const b of this.pool) {
      b.active = false;
      b.sprite.setVisible(false);
    }
  }
}
