import Phaser from 'phaser';
import META from '../../public/assets/hd/comic.json';
import EXTRAS from '../../public/assets/hd/extras.json';

const BADGE = Object.fromEntries(EXTRAS.callouts.names.map((n, i) => [n, i])) as Record<string, number>;
export type BadgeName = (typeof EXTRAS.callouts.names)[number];

/** Rows of assets/hd/gore_bursts.webp (8 frames each). */
export const enum BurstRow {
  Blood = 0,
  Slime = 1,
  Bones = 2,
  Dark = 3,
  Remains = 4,
  Meat = 5,
}

/** Frames in the remains row: what's left on the floor. */
export const enum Remains {
  Meat = 0,
  Ribs = 1,
  Pool = 2,
  BonePile = 3,
  Sludge = 4,
  Armor = 5,
  Ash = 6,
  Gore = 7,
}

export type ComicWord = (typeof META.comic.names)[number];

const WORD = Object.fromEntries(META.comic.names.map((n, i) => [n, i])) as Record<string, number>;
const COLS = META.bursts.cols;

interface Pop {
  img: Phaser.GameObjects.Image;
  t: number;
  life: number;
  scale: number;
  rise: number;
  y: number;
  active: boolean;
}

/**
 * Smash TV / comic-book layer: painted death bursts by monster type, remains left on the floor,
 * and POW! / KABOOM! / CLANG! words on the big hits. Rate-limited so they punctuate, not clutter.
 */
export class ComicFx {
  /** Hi-res art on and loaded. */
  enabled = true;
  /** Words follow SCREEN EFFECTS; bursts and remains follow BLOOD & GORE (checked by the caller). */
  words = true;
  private bursts: Pop[] = [];
  private pops: Pop[] = [];
  private remains: Phaser.GameObjects.Image[] = [];
  private wordCd = 0;

  constructor(private scene: Phaser.Scene) {}

  private ready(tex: string): boolean {
    return this.enabled && this.scene.textures.exists(tex);
  }

  private take(list: Pop[], max: number, tex: string, depth: number): Pop {
    let p = list.find((q) => !q.active);
    if (!p) {
      if (list.length >= max) p = list.reduce((a, c) => (c.t > a.t ? c : a));
      else {
        p = { img: this.scene.add.image(0, 0, tex, 0).setDepth(depth), t: 0, life: 0, scale: 1, rise: 0, y: 0, active: false };
        list.push(p);
      }
    }
    return p;
  }

  /** A death burst: random frame from the row, popped and faded. */
  burst(row: BurstRow, x: number, y: number, size: number): void {
    if (!this.ready('hdbursts')) return;
    const p = this.take(this.bursts, 40, 'hdbursts', 4500);
    const frame = row * COLS + Math.floor(Math.random() * COLS);
    Object.assign(p, { t: 0, life: 0.42, scale: (size * 24) / META.bursts.cw, rise: 0, y, active: true });
    p.img.setTexture('hdbursts', frame).setPosition(Math.round(x), Math.round(y)).setAlpha(1).setVisible(true).setRotation((Math.random() - 0.5) * 0.6).setFlipX(Math.random() < 0.5);
  }

  /** What's left on the floor (pooled; the oldest goes first). */
  remain(frame: Remains, x: number, y: number, size: number): void {
    if (!this.ready('hdbursts')) return;
    let img: Phaser.GameObjects.Image;
    if (this.remains.length >= 70) {
      img = this.remains.shift()!;
    } else img = this.scene.add.image(0, 0, 'hdbursts', 0);
    img
      .setTexture('hdbursts', BurstRow.Remains * COLS + frame)
      .setPosition(Math.round(x), Math.round(y))
      .setScale((size * 20) / META.bursts.cw)
      .setDepth(-93)
      .setAlpha(0.95)
      .setVisible(true)
      .setFlipX(Math.random() < 0.5);
    this.remains.push(img);
  }

  /** A comic word. `force` skips the rate limit (bosses, KABOOM barrels). */
  word(name: ComicWord, x: number, y: number, size = 1, force = false): void {
    if (!this.words || !this.ready('hdcomic') || WORD[name] === undefined) return;
    if (!force && (this.wordCd > 0 || this.pops.filter((p) => p.active).length >= 3)) return;
    this.wordCd = 0.3;
    const p = this.take(this.pops, 6, 'hdcomic', 9000);
    Object.assign(p, { t: 0, life: 0.8, scale: (size * 48) / META.comic.cw, rise: 10, y: y - 14, active: true });
    p.img.setTexture('hdcomic', WORD[name]).setPosition(Math.round(x), Math.round(y - 14)).setAlpha(1).setVisible(true).setRotation((Math.random() - 0.5) * 0.35).setScale(0.01);
  }

  private badgeCd: Record<string, number> = {};

  /**
   * A painted badge (CRIT!, 2X COMBO, 1UP, LEVEL UP!, IMMUNE...). Mixed with the pixel numbers: only the moments
   * worth a sticker get one. `cooldown` stops the same badge stacking up.
   */
  badge(name: BadgeName, x: number, y: number, size = 1, cooldown = 0): void {
    if (!this.enabled || !this.scene.textures.exists('hdcallouts') || BADGE[name] === undefined) return;
    const now = this.scene.time.now / 1000;
    if (cooldown > 0 && (this.badgeCd[name] ?? 0) > now) return;
    this.badgeCd[name] = now + cooldown;
    const p = this.take(this.pops, 8, 'hdcallouts', 9000);
    Object.assign(p, { t: 0, life: 0.9, scale: (size * 40) / EXTRAS.callouts.cw, rise: 14, y: y - 12, active: true });
    p.img.setTexture('hdcallouts', BADGE[name]).setPosition(Math.round(x), Math.round(y - 12)).setAlpha(1).setVisible(true).setRotation((Math.random() - 0.5) * 0.2).setScale(0.01);
  }

  update(dt: number): void {
    this.wordCd -= dt;
    for (const p of this.bursts) {
      if (!p.active) continue;
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) {
        p.active = false;
        p.img.setVisible(false);
        continue;
      }
      // Snap out fast, then fade.
      p.img.setScale(p.scale * (0.6 + 0.55 * Math.min(1, p.t / 0.08))).setAlpha(k < 0.4 ? 1 : 1 - (k - 0.4) / 0.6);
    }
    for (const p of this.pops) {
      if (!p.active) continue;
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) {
        p.active = false;
        p.img.setVisible(false);
        continue;
      }
      // Overshoot pop: 0 -> 1.3 -> 1, drift up, fade at the end.
      const pop = p.t < 0.1 ? (p.t / 0.1) * 1.3 : p.t < 0.18 ? 1.3 - ((p.t - 0.1) / 0.08) * 0.3 : 1;
      p.img.setScale(p.scale * pop).setY(Math.round(p.y - p.rise * k)).setAlpha(k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
    }
  }

  /** New arena / gore off: scrub the floor. */
  clear(): void {
    for (const r of this.remains) r.destroy();
    this.remains = [];
    for (const p of [...this.bursts, ...this.pops]) {
      p.active = false;
      p.img.setVisible(false);
    }
  }
}
