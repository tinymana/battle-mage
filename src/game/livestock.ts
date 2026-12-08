import { applyHd, dir8 } from '../art/hd';
/**
 * Livestock rescue: Robotron's "save the last human family", but cows and
 * chickens. They wander the arena; touch one to rescue it for an escalating
 * bonus (1000, 2000 ... 5000, reset each wave).
 *  - Brutes (orcs, trolls, knights, royal guards, bosses) trample them and
 *    drift toward any animal that is closer to them than you are.
 *  - Dragons roast them when they fly over.
 *  - Witches turn them into imps after a short pink telegraph (Robotron's
 *    Brains turning humans into Progs); necromancers raise them as skeletons.
 * Your spells never hurt them, and they don't hold up the end of a wave.
 */
import Phaser from 'phaser';
import { ARENA } from '../config/balance';
import type { EnemyId } from '../config/types';
import type { EnemySystem } from './enemies';
import type { HazardSystem } from './hazards';
import type { Enemy } from './types';
import type { World } from './world';

const W = ARENA.width;
const H = ARENA.height;
const WX = ARENA.wallX;
const WT = ARENA.wallTop;
const WB = ARENA.wallBottom;

export type AnimalKind = 'cow' | 'chicken';

export interface Animal {
  active: boolean;
  kind: AnimalKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  turnT: number;
  hopT: number;
  dir: number;
  /** Converter enemy id while a witch / necromancer is casting on it. */
  markBy: number;
  markT: number;
  leaving: number;
  sprite: Phaser.GameObjects.Sprite;
}

const TRAMPLERS = new Set<EnemyId>(['orc', 'troll', 'knight', 'royal_guard', 'goblin_king', 'black_knight', 'mad_king', 'king_captain']);
const CONVERTERS: Partial<Record<EnemyId, EnemyId>> = { witch: 'imp', grand_witch: 'imp', necromancer: 'skeleton' };
const MARK_TIME = 0.9;
const SPEED: Record<AnimalKind, number> = { cow: 16, chicken: 30 };

export interface RescueEvent {
  kind: AnimalKind;
  x: number;
  y: number;
}

export class LivestockSystem {
  list: Animal[] = [];
  /** This wave's tally. */
  total = 0;
  rescued = 0;
  lost = 0;
  private scratch: Enemy[] = [];
  private gfx: Phaser.GameObjects.Graphics;
  onRescue: (e: RescueEvent) => void = () => {};
  onLost: (kind: AnimalKind, how: 'trampled' | 'roasted' | 'cursed' | 'raised', x: number, y: number) => void = () => {};

  constructor(private w: World, private enemies: EnemySystem, private hazards: HazardSystem) {
    this.gfx = w.phaser.add.graphics().setDepth(0.6);
  }

  get alive(): number {
    return this.list.filter((a) => a.active && a.leaving <= 0).length;
  }

  aliveOf(kind: AnimalKind): number {
    return this.list.filter((a) => a.active && a.leaving <= 0 && a.kind === kind).length;
  }

  /** New wave: any stragglers wander off, a fresh herd appears around the arena. */
  spawnWave(cows: number, chickens: number): void {
    for (const a of this.list) if (a.active && a.leaving <= 0) a.leaving = 0.6;
    this.total = cows + chickens;
    this.rescued = 0;
    this.lost = 0;
    const rng = this.w.rng.spawn;
    const p = this.w.player;
    const kinds: AnimalKind[] = [...Array(cows).fill('cow'), ...Array(chickens).fill('chicken')];
    for (const kind of kinds) {
      let x = W / 2;
      let y = H / 2;
      for (let t = 0; t < 20; t++) {
        x = rng.range(WX + 20, W - WX - 20);
        y = rng.range(WT + 22, H - WB - 10);
        const inPool = this.hazards.layout.pools.some((pl) => ((x - pl.x) / (pl.rx + 10)) ** 2 + ((y - pl.y) / (pl.ry + 8)) ** 2 < 1);
        // Not right on top of the wizard: you should have to go and get them.
        if (!inPool && Math.hypot(x - p.x, y - p.y) > 60) break;
      }
      const a = this.alloc(kind);
      Object.assign(a, { x, y, vx: 0, vy: 0, turnT: rng.range(0, 1.5), hopT: 0, dir: 4, markBy: -1, markT: 0, leaving: 0 });
      a.sprite.setPosition(x, y).setVisible(true).setAlpha(1).setScale(1);
      this.w.fx.burst(x, y - 5, 0xffffff, 8, 40, 0.35);
    }
  }

  clear(): void {
    for (const a of this.list) {
      a.active = false;
      a.sprite.setVisible(false);
    }
    this.gfx.clear();
  }

  private alloc(kind: AnimalKind): Animal {
    let a = this.list.find((x) => !x.active);
    if (!a) {
      a = {
        active: false, kind, x: 0, y: 0, vx: 0, vy: 0, turnT: 0, hopT: 0, dir: 4, markBy: -1, markT: 0, leaving: 0,
        sprite: this.w.phaser.add.sprite(0, 0, kind, 0).setOrigin(0.5, 1),
      };
      this.list.push(a);
    }
    a.active = true;
    a.kind = kind;
    a.sprite.setTexture(kind, 0).clearTint();
    return a;
  }

  private remove(a: Animal) {
    a.active = false;
    a.sprite.setVisible(false);
  }

  update(dt: number): void {
    const g = this.gfx;
    g.clear();
    const p = this.w.player;
    const rng = this.w.rng.ai;
    for (const a of this.list) {
      if (!a.active) continue;
      if (a.leaving > 0) {
        a.leaving -= dt;
        a.sprite.setAlpha(Math.max(0, a.leaving / 0.6));
        a.sprite.y -= dt * 20;
        if (a.leaving <= 0) this.remove(a);
        continue;
      }
      // Rescue: touch it.
      if (p.alive && Math.abs(a.x - p.x) < 11 && Math.abs(a.y - p.y) < 11) {
        this.rescued++;
        this.w.fx.burst(a.x, a.y - 6, 0xffe08a, 22, 90, 0.5, 1.5);
        this.w.fx.ring(a.x, a.y - 4, 18, 0xffffff, 0.25);
        for (let i = 0; i < 8; i++) this.w.fx.spawn(a.x, a.y - 6, (i - 3.5) * 12, -60 - i * 4, 0xffffff, 0.7, 1.5, 1, 140);
        this.onRescue({ kind: a.kind, x: a.x, y: a.y });
        this.remove(a);
        continue;
      }
      // Wander (Robotron humans amble about aimlessly; chickens are twitchier).
      a.turnT -= dt;
      if (a.turnT <= 0) {
        a.turnT = a.kind === 'chicken' ? rng.range(0.3, 1.1) : rng.range(1, 2.6);
        if (rng.chance(a.kind === 'cow' ? 0.3 : 0.15)) {
          a.vx = 0;
          a.vy = 0;
        } else {
          const ang = rng.range(0, Math.PI * 2);
          a.vx = Math.cos(ang) * SPEED[a.kind];
          a.vy = Math.sin(ang) * SPEED[a.kind] * 0.7;
        }
      }
      // Scared of whatever is closest.
      const near = this.enemies.inCircle(a.x, a.y, 36, this.scratch);
      let fx = 0;
      let fy = 0;
      for (const e of near) {
        if (e.pile || e.def.summon || e.state === 'intro') continue;
        const dx = a.x - e.x;
        const dy = a.y - e.y;
        const d = Math.max(4, Math.hypot(dx, dy));
        fx += dx / d;
        fy += dy / d;
      }
      // Stay out of poison and lava.
      for (const pl of this.hazards.layout.pools) {
        const dx = a.x - pl.x;
        const dy = a.y - pl.y;
        if ((dx / (pl.rx + 10)) ** 2 + (dy / (pl.ry + 8)) ** 2 < 1) {
          const d = Math.hypot(dx, dy) || 1;
          fx += (dx / d) * 2;
          fy += (dy / d) * 2;
        }
      }
      const panic = Math.hypot(fx, fy) > 0.1;
      const sp = SPEED[a.kind] * (panic ? 1.8 : 1);
      let vx = a.vx;
      let vy = a.vy;
      if (panic) {
        const l = Math.hypot(fx, fy);
        vx = (fx / l) * sp;
        vy = (fy / l) * sp;
        if (a.kind === 'chicken' && a.hopT <= 0) {
          a.hopT = 0.35;
          this.w.fx.spawn(a.x, a.y - 4, (Math.random() - 0.5) * 30, -20, 0xffffff, 0.4, 1, 2, 60);
        }
      }
      if (a.markBy >= 0) {
        vx *= 0.2;
        vy *= 0.2;
      }
      a.hopT = Math.max(0, a.hopT - dt);
      a.x += vx * dt;
      a.y += vy * dt;
      if (a.x < WX + 8 || a.x > W - WX - 8) a.vx = -a.vx;
      if (a.y < WT + 12 || a.y > H - WB - 2) a.vy = -a.vy;
      a.x = Phaser.Math.Clamp(a.x, WX + 8, W - WX - 8);
      a.y = Phaser.Math.Clamp(a.y, WT + 12, H - WB - 2);
      const moving = Math.abs(vx) + Math.abs(vy) > 1;
      if (moving) a.dir = dir8(vx, vy);
      const hd = applyHd(a.sprite, a.kind, { dir: a.dir, moving, t: this.w.runTime * (a.kind === 'chicken' ? 1.4 : 0.8), pose: -1, west: vx < 0 }, 1, this.w.hdArt);
      if (!hd) {
        if (Math.abs(vx) > 1) a.sprite.setFlipX(vx < 0);
        a.sprite.setScale(1).setFrame(moving && Math.floor(this.w.runTime * (a.kind === 'chicken' ? 10 : 5)) % 2 ? 1 : 0);
      }
      const lift = a.hopT > 0 ? Math.sin((a.hopT / 0.35) * Math.PI) * 4 : 0;
      a.sprite.setPosition(Math.round(a.x), Math.round(a.y - lift)).setDepth(a.y);

      // Danger.
      if (this.checkThreats(a, dt)) continue;
      if (a.markBy >= 0) {
        const f = a.markT / MARK_TIME;
        g.lineStyle(1, 0xff5ad8, 0.5 + f * 0.5);
        g.strokeEllipse(a.x, a.y - 4, 22 - f * 10, 14 - f * 6);
        a.sprite.setTint(Math.floor(this.w.runTime * 12) % 2 ? 0xff9af0 : 0xffffff);
      } else a.sprite.clearTint();
    }
    // Hunters drift toward animals that are closer to them than the wizard is.
    for (const e of this.enemies.list) {
      if (!e.active || !TRAMPLERS.has(e.def.id) || e.def.boss) continue;
      let best: Animal | null = null;
      let bd = 70;
      for (const a of this.list) {
        if (!a.active || a.leaving > 0) continue;
        const d = Math.hypot(a.x - e.x, a.y - e.y);
        if (d < bd) {
          bd = d;
          best = a;
        }
      }
      if (best && bd < Math.hypot(p.x - e.x, p.y - e.y)) {
        e.kx += ((best.x - e.x) / bd) * 220 * dt;
        e.ky += ((best.y - e.y) / bd) * 220 * dt;
      }
    }
  }

  /** Returns true if the animal was lost this frame. */
  private checkThreats(a: Animal, dt: number): boolean {
    const near = this.enemies.inCircle(a.x, a.y, 40, this.scratch);
    // Converters keep casting on their mark.
    if (a.markBy >= 0) {
      const caster = near.find((e) => e.id === a.markBy && e.active);
      if (!caster) {
        a.markBy = -1;
        a.markT = 0;
      } else {
        a.markT += dt;
        if (a.markT >= MARK_TIME) {
          const into = CONVERTERS[caster.def.id]!;
          this.w.fx.burst(a.x, a.y - 6, into === 'imp' ? 0xff5ad8 : 0x7aff8a, 24, 90, 0.5, 1.5);
          this.w.sfx(into === 'imp' ? 'curse' : 'summon');
          this.enemies.spawn(into, a.x, a.y, { required: false });
          this.lost++;
          this.onLost(a.kind, into === 'imp' ? 'cursed' : 'raised', a.x, a.y);
          this.remove(a);
          return true;
        }
      }
    }
    for (const e of near) {
      if (e.pile || e.state === 'intro' || e.airborne > 0.5) continue;
      const d = Math.hypot(e.x - a.x, e.y - a.y);
      if (e.def.id === 'dragon' || e.def.id === 'ancient_dragon') {
        if (d < e.radius + 4) {
          this.w.fx.burst(a.x, a.y - 6, 0xff8a1c, 26, 100, 0.5, 1.5);
          this.w.fx.burst(a.x, a.y - 6, 0x3a2a20, 10, 40, 0.8);
          this.w.sfx('burn');
          this.lost++;
          this.onLost(a.kind, 'roasted', a.x, a.y);
          this.remove(a);
          return true;
        }
      } else if (TRAMPLERS.has(e.def.id)) {
        if (d < e.radius + 5) {
          this.w.fx.burst(a.x, a.y - 4, 0xffffff, 20, 90, 0.5, 1.5);
          this.w.fx.burst(a.x, a.y - 2, 0xe03a3a, 10, 60, 0.4);
          this.w.sfx('smash', 1.4);
          this.lost++;
          this.onLost(a.kind, 'trampled', a.x, a.y);
          this.remove(a);
          return true;
        }
      } else if (CONVERTERS[e.def.id] && a.markBy < 0 && d < 34 && !this.list.some((o) => o.active && o.markBy === e.id)) {
        a.markBy = e.id;
        a.markT = 0;
      }
    }
    return false;
  }
}
