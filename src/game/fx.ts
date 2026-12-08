/**
 * Pooled visual effects: pixel particles, floating combat text, lightning arcs,
 * screen shake and flashes. Purely cosmetic randomness uses Math.random.
 */
import Phaser from 'phaser';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  drag: number;
  grav: number;
  size: number;
  sprite: Phaser.GameObjects.Image;
}

/** Floating combat text uses a bitmap font made from Press Start 2P at start-up. */
const PX_FONT = 'pxfont';
/** Glyph size in the font texture (the 8 px world font drawn at 4x for crisp hi-res). */
const GLYPH = 32;
const CELL_W = 36;
const CELL_H = 40;
const CHARS = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
const PER_ROW = 16;

function drawGlyphs(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.font = `${GLYPH}px "Press Start 2P", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#140c1c';
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < CHARS.length; i++) {
    const x = (i % PER_ROW) * CELL_W + CELL_W / 2;
    const y = Math.floor(i / PER_ROW) * CELL_H + CELL_H / 2 + 2;
    ctx.strokeText(CHARS[i], x, y);
    ctx.fillText(CHARS[i], x, y);
  }
}

/** Build the bitmap font once per game (redrawn when the web font finishes loading). */
function ensurePixelFont(scene: Phaser.Scene) {
  if (scene.cache.bitmapFont.exists(PX_FONT)) return;
  const tex = scene.textures.createCanvas(`${PX_FONT}_img`, CELL_W * PER_ROW, CELL_H * Math.ceil(CHARS.length / PER_ROW));
  if (!tex) return;
  drawGlyphs(tex.getContext());
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  const data = Phaser.GameObjects.RetroFont.Parse(scene, {
    image: `${PX_FONT}_img`, width: CELL_W, height: CELL_H, chars: CHARS, charsPerRow: PER_ROW,
    'spacing.x': 0, 'spacing.y': 0, 'offset.x': 0, 'offset.y': 0, lineSpacing: 0,
  });
  scene.cache.bitmapFont.add(PX_FONT, data);
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
  if (fonts && !fonts.check(`${GLYPH}px "Press Start 2P"`)) {
    fonts.load(`${GLYPH}px "Press Start 2P"`).then(() => {
      drawGlyphs(tex.getContext());
      tex.refresh();
    }).catch(() => {});
  }
}

function cssColor(c: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(c);
  if (m) return parseInt(m[1], 16);
  const s = /^#?([0-9a-f]{3})$/i.exec(c);
  if (s) return parseInt(s[1].split('').map((ch) => ch + ch).join(''), 16);
  return 0xffffff;
}

interface FloatText {
  active: boolean;
  t: number;
  vy: number;
  obj: Phaser.GameObjects.BitmapText;
}

interface Arc {
  pts: number[];
  t: number;
  dur: number;
  color: number;
  width: number;
}

const MAX_PARTICLES = 900;
const MAX_TEXTS = 36;

export class Fx {
  private parts: Particle[] = [];
  private texts: FloatText[] = [];
  private arcs: Arc[] = [];
  private arcGfx: Phaser.GameObjects.Graphics;
  private cursor = 0;
  private shakeAmt = 0;
  shakeEnabled = true;
  numbersEnabled = true;
  /** 0..1 global intensity scale (raised during Archmage Unleashed). */
  intensity = 1;

  constructor(private scene: Phaser.Scene) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const sprite = scene.add.image(0, 0, 'px').setVisible(false).setDepth(5000).setBlendMode(Phaser.BlendModes.ADD);
      this.parts.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, drag: 0, grav: 0, size: 1, sprite });
    }
    for (let i = 0; i < MAX_TEXTS; i++) {
      // Bitmap font: drawn once, so a new number costs no text rendering or texture upload.
      ensurePixelFont(scene);
      const obj = scene.add.bitmapText(0, 0, PX_FONT, '').setOrigin(0.5).setDepth(9000).setVisible(false).setLetterSpacing(-5);
      this.texts.push({ active: false, t: 0, vy: 0, obj });
    }
    this.arcGfx = scene.add.graphics().setDepth(6000).setBlendMode(Phaser.BlendModes.ADD);
  }

  burst(x: number, y: number, color: number, count: number, speed = 60, life = 0.45, size = 1, grav = 0): void {
    const n = Math.round(count * Math.min(1.6, this.intensity));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.9);
      this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, color, life * (0.6 + Math.random() * 0.6), size, 3, grav);
    }
  }

  cone(x: number, y: number, angle: number, spread: number, color: number, count: number, speed: number, life: number, size = 1): void {
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const s = speed * (0.5 + Math.random() * 0.7);
      this.spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, color, life * (0.6 + Math.random() * 0.6), size, 1.5, 0);
    }
  }

  spawn(x: number, y: number, vx: number, vy: number, color: number, life: number, size = 1, drag = 3, grav = 0): void {
    const p = this.parts[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = life;
    p.max = life;
    p.drag = drag;
    p.grav = grav;
    p.size = size;
    p.sprite.setVisible(true).setTint(color).setPosition(x, y).setScale(size).setAlpha(1);
  }

  private textBudget = 14;

  text(x: number, y: number, str: string, color = '#ffffff', big = false): void {
    if (!this.numbersEnabled && !big) return;
    // Rate-limit small combat numbers so hordes stay readable.
    if (!big && this.textBudget < 1) return;
    if (!big) this.textBudget--;
    let t = this.texts.find((tt) => !tt.active);
    if (!t) t = this.texts.reduce((a, b) => (a.t > b.t ? a : b));
    t.active = true;
    t.t = 0;
    t.vy = big ? -18 : -30;
    t.obj
      .setText(str)
      .setTint(cssColor(color))
      .setPosition(x + (Math.random() - 0.5) * 6, y)
      .setVisible(true)
      .setAlpha(1)
      .setScale((big ? 12 * 1.2 : 8) / GLYPH);
  }

  /** Jagged lightning between two points. */
  lightning(x1: number, y1: number, x2: number, y2: number, color = 0x9fe8ff, dur = 0.14, width = 2): void {
    const pts: number[] = [x1, y1];
    const segs = Math.max(3, Math.floor(Math.hypot(x2 - x1, y2 - y1) / 10));
    const nx = -(y2 - y1);
    const ny = x2 - x1;
    const nl = Math.hypot(nx, ny) || 1;
    for (let i = 1; i < segs; i++) {
      const f = i / segs;
      const off = (Math.random() - 0.5) * 12;
      pts.push(x1 + (x2 - x1) * f + (nx / nl) * off, y1 + (y2 - y1) * f + (ny / nl) * off);
    }
    pts.push(x2, y2);
    this.arcs.push({ pts, t: 0, dur, color, width });
  }

  ring(x: number, y: number, r: number, color: number, dur = 0.3): void {
    const pts: number[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.85);
    }
    this.arcs.push({ pts, t: 0, dur, color, width: 2 });
  }

  shake(amount: number): void {
    if (!this.shakeEnabled) return;
    this.shakeAmt = Math.min(8, Math.max(this.shakeAmt, amount));
  }

  flash(color: number, alpha = 0.35, ms = 120): void {
    const cam = this.scene.cameras.main;
    const r = (color >> 16) & 255;
    const g = (color >> 8) & 255;
    const b = color & 255;
    cam.flash(ms, r, g, b, true);
    void alpha;
  }

  update(dt: number): void {
    this.textBudget = Math.min(14, this.textBudget + dt * 14);
    for (const p of this.parts) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.sprite.setVisible(false);
        continue;
      }
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d;
      p.vy = p.vy * d + p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const f = p.life / p.max;
      p.sprite.setPosition(p.x, p.y).setAlpha(f).setScale(p.size * (0.5 + f * 0.5));
    }
    for (const t of this.texts) {
      if (!t.active) continue;
      t.t += dt;
      t.obj.y += t.vy * dt;
      t.vy *= 1 - 2.5 * dt;
      if (t.t > 0.75) t.obj.setAlpha(Math.max(0, 1 - (t.t - 0.75) / 0.3));
      if (t.t > 1.05) {
        t.active = false;
        t.obj.setVisible(false);
      }
    }
    const g = this.arcGfx;
    g.clear();
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.t += dt;
      if (a.t >= a.dur) {
        this.arcs.splice(i, 1);
        continue;
      }
      const alpha = 1 - a.t / a.dur;
      g.lineStyle(a.width + 2, a.color, alpha * 0.35);
      g.beginPath();
      g.moveTo(a.pts[0], a.pts[1]);
      for (let j = 2; j < a.pts.length; j += 2) g.lineTo(a.pts[j], a.pts[j + 1]);
      g.strokePath();
      g.lineStyle(Math.max(1, a.width - 1), 0xffffff, alpha);
      g.beginPath();
      g.moveTo(a.pts[0], a.pts[1]);
      for (let j = 2; j < a.pts.length; j += 2) g.lineTo(a.pts[j], a.pts[j + 1]);
      g.strokePath();
    }
    const cam = this.scene.cameras.main;
    if (this.shakeAmt > 0.05) {
      cam.setScroll((Math.random() - 0.5) * this.shakeAmt, (Math.random() - 0.5) * this.shakeAmt);
      this.shakeAmt *= Math.max(0, 1 - 9 * dt);
    } else if (cam.scrollX || cam.scrollY) {
      cam.setScroll(0, 0);
      this.shakeAmt = 0;
    }
  }

  clear(): void {
    for (const p of this.parts) {
      p.active = false;
      p.sprite.setVisible(false);
    }
    for (const t of this.texts) {
      t.active = false;
      t.obj.setVisible(false);
    }
    this.arcs.length = 0;
    this.arcGfx.clear();
  }
}
