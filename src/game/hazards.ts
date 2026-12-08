/**
 * Arena hazards. All are clearly telegraphed and avoidable:
 *  - Poison pools / lava pools: always visible; hurt while you stand in them.
 *  - Rune traps: dormant, then glow and grow for a full second before bursting.
 *  - Falling rocks: a shadow circle marks the spot for over a second first.
 *  - Explosive barrels: shoot them to blow up nearby enemies.
 * Hazards hurt enemies too.
 */
import BARRELS from '../../public/assets/hd/barrels.json';
import Phaser from 'phaser';
import { arenaLayout, type ArenaLayout } from '../art/arena2';
import type { ArenaKey } from '../config/waves';
import type { Combat } from './combat';
import type { EnemySystem } from './enemies';
import type { World } from './world';

interface Rune {
  x: number;
  y: number;
  state: 'idle' | 'arming';
  t: number;
}

interface Barrel {
  x: number;
  y: number;
  alive: boolean;
  sprite: Phaser.GameObjects.Image;
  /** Painted barrel (standing) and its debris pile, frames in assets/hd/barrels.png. */
  look: number;
  wreck: number;
}

/** Barrel mood per arena: polished in the courtyard, mossy in the graveyard, worn elsewhere. */
const BARREL_SET: Partial<Record<ArenaKey, keyof typeof BARRELS.sets>> = { royal_courtyard: 'clean', kings_throne_room: 'clean', haunted_graveyard: 'mossy', goblin_forest: 'mossy' };

export class HazardSystem {
  layout: ArenaLayout = { pools: [], runes: [], barrels: [], rocks: false };
  private runes: Rune[] = [];
  private barrels: Barrel[] = [];
  private gfx: Phaser.GameObjects.Graphics;
  private tick = 0;
  private rockT = 4;
  private arena: ArenaKey = 'goblin_forest';

  constructor(private w: World, private enemies: EnemySystem, private combat: Combat) {
    this.gfx = w.phaser.add.graphics().setDepth(0.5);
  }

  setArena(key: ArenaKey): void {
    this.arena = key;
    this.layout = arenaLayout(key);
    this.runes = this.layout.runes.map((r, i) => ({ x: r.x, y: r.y, state: 'idle', t: 2 + i * 0.9 }));
    for (const b of this.barrels) b.sprite.destroy();
    const set = BARRELS.sets[BARREL_SET[key] ?? 'worn'];
    this.barrels = this.layout.barrels.map((b, i) => ({
      x: b.x, y: b.y, alive: true, sprite: this.w.phaser.add.image(b.x, b.y, 'barrel').setOrigin(0.5, 0.9).setDepth(b.y),
      look: set[i % set.length], wreck: BARRELS.sets.debris[i % BARRELS.sets.debris.length],
    }));
    for (const b of this.barrels) this.skin(b);
    this.rockT = 4;
  }

  /** New wave: barrels come back. */
  resetWave(): void {
    for (const b of this.barrels) {
      b.alive = true;
      b.sprite.setVisible(true).setAlpha(1);
      this.skin(b);
    }
  }

  /** Painted barrel or debris when hi-res art is on and loaded; the pixel barrel otherwise. */
  private skin(b: Barrel) {
    const s = b.sprite;
    const hd = this.w.hdArt && this.w.phaser.textures.exists('hdbarrel');
    if (!hd) {
      if (s.texture.key !== 'barrel') s.setTexture('barrel').setOrigin(0.5, 0.9).setScale(1).setDepth(b.y);
      if (!b.alive) s.setVisible(false);
      return;
    }
    const f = b.alive ? b.look : b.wreck;
    if (s.texture.key !== 'hdbarrel' || Number(s.frame.name) !== f) {
      s.setTexture('hdbarrel', f).setOrigin(0.5, 70 / 72).setScale(0.25);
      // The debris pile lies on the floor under everything.
      if (!b.alive) s.setDepth(-80).setVisible(true).setAlpha(0.95);
    }
  }

  hitBarrel(x: number, y: number, r: number): boolean {
    for (const b of this.barrels) {
      if (!b.alive) continue;
      if (Math.abs(b.x - x) < 5 + r && y > b.y - 12 - r && y < b.y + 2 + r) {
        this.explode(b);
        return true;
      }
    }
    return false;
  }

  private explode(b: Barrel) {
    b.alive = false;
    this.skin(b);
    if (b.sprite.texture.key !== 'hdbarrel') b.sprite.setVisible(false);
    this.w.spellFx.blast('fire', b.x, b.y, 30, { burst: 0.35, hold: 0.2 });
    this.w.comic.word('kaboom', b.x, b.y - 6, 1.3, true);
    this.w.fx.burst(b.x, b.y - 4, 0xff8a1c, 30, 150, 0.5, 2);
    this.w.fx.burst(b.x, b.y - 4, 0xffd060, 14, 90, 0.4);
    this.w.fx.ring(b.x, b.y, 38, 0xff6a1c, 0.25);
    this.w.fx.shake(4);
    this.w.sfx('explosion');
    for (const e of this.enemies.inCircle(b.x, b.y, 38, []).slice()) this.combat.hit(e, 50, 'fire', null, (e.x - b.x) * 3, (e.y - b.y) * 3);
    const p = this.w.player;
    if (Math.hypot(p.x - b.x, p.y - b.y) < 26) this.w.damagePlayer(10, b.x, b.y);
    for (const o of this.barrels) if (o.alive && Math.hypot(o.x - b.x, o.y - b.y) < 40) this.w.phaser.time.delayedCall(120, () => o.alive && this.explode(o));
  }

  update(dt: number): void {
    const g = this.gfx;
    g.clear();
    const p = this.w.player;
    this.tick -= dt;
    const doTick = this.tick <= 0;
    if (doTick) this.tick = 0.5;

    // Pools.
    for (const pool of this.layout.pools) {
      const lava = pool.kind === 'lava';
      if (Math.random() < dt * (lava ? 6 : 3)) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 0.8;
        this.w.fx.spawn(pool.x + Math.cos(a) * pool.rx * r, pool.y + Math.sin(a) * pool.ry * r, 0, -14, lava ? 0xffb030 : 0xb0ff60, 0.6, 1.5, 0);
      }
      g.lineStyle(1, lava ? 0xffd060 : 0xb0ff60, 0.25 + Math.sin(this.w.runTime * 4 + pool.x) * 0.1);
      g.strokeEllipse(pool.x, pool.y, pool.rx * 2 + 4, pool.ry * 2 + 4);
      if (!doTick) continue;
      const dx = (p.x - pool.x) / pool.rx;
      const dy = (p.y - pool.y) / pool.ry;
      if (p.alive && p.dashT <= 0 && dx * dx + dy * dy <= 1) this.w.damagePlayer(lava ? 12 : 6, pool.x, pool.y);
      for (const e of this.enemies.inCircle(pool.x, pool.y, pool.rx, [])) {
        if (e.def.flying || e.def.boss) continue;
        if ((e.y - pool.y) ** 2 / pool.ry ** 2 + (e.x - pool.x) ** 2 / pool.rx ** 2 > 1) continue;
        this.enemies.damage(e, lava ? 10 : 5, lava ? 'fire' : 'nature');
      }
    }

    // Rune traps.
    for (const r of this.runes) {
      r.t -= dt;
      if (r.state === 'idle') {
        g.lineStyle(1, 0xff5a8a, 0.25);
        g.strokeEllipse(r.x, r.y, 28, 17);
        if (r.t <= 0) {
          r.state = 'arming';
          r.t = 1.1;
        }
      } else {
        const f = 1 - r.t / 1.1;
        g.fillStyle(0xff3040, 0.12 + f * 0.3);
        g.fillEllipse(r.x, r.y, 46 * f + 10, 28 * f + 6);
        g.lineStyle(2, 0xff3040, 0.5 + f * 0.5);
        g.strokeEllipse(r.x, r.y, 46, 28);
        if (r.t <= 0) {
          r.state = 'idle';
          r.t = 2.6 + Math.random() * 1.6;
          this.w.fx.burst(r.x, r.y, 0xff5a8a, 24, 120, 0.4, 1.5);
          this.w.sfx('trap');
          const dx = (p.x - r.x) / 23;
          const dy = (p.y - r.y) / 14;
          if (dx * dx + dy * dy <= 1) this.w.damagePlayer(16, r.x, r.y);
          else if (dx * dx + dy * dy <= 2) this.w.addPanic(6);
          for (const e of this.enemies.inCircle(r.x, r.y, 23, []).slice()) this.enemies.damage(e, 40, 'arcane');
        }
      }
    }

    // Falling rocks / void shards near the player.
    if (this.layout.rocks && p.alive) {
      this.rockT -= dt;
      if (this.rockT <= 0) {
        this.rockT = this.arena === 'eternal_void' ? 2.6 : 3.6;
        const x = Phaser.Math.Clamp(p.x + (Math.random() - 0.5) * 140, 30, 480 - 30);
        const y = Phaser.Math.Clamp(p.y + (Math.random() - 0.5) * 90, 30, 240 - 20);
        this.combat.addZone({ kind: 'smash', x, y, r: 16, dur: 1.3, dmg: 16, owner: -1 });
        this.w.fx.spawn(x + 30, y - 160, -24, 125, this.arena === 'eternal_void' ? 0xff5ad8 : 0x8a7a70, 1.3, 3, 0);
      }
    }

    for (const b of this.barrels) {
      if (b.alive) b.sprite.setDepth(b.y);
      this.skin(b);
    }
  }
}
