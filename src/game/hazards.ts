import EXTRAS from '../../public/assets/hd/extras.json';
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
import type { PlayerState, World } from './world';

interface Rune {
  x: number;
  y: number;
  state: 'idle' | 'arming';
  t: number;
  /** Painted trap tile (spike plate or fire grate) when hi-res art is on. */
  tile?: Phaser.GameObjects.Image;
  /** Seconds the spikes / flames stay up after firing. */
  up: number;
}

/** Textures a hazard image can use (co-op mirroring sends the index). */
export const HAZARD_TEX = ['barrel', 'hdbarrel', 'hdprops', 'hdtraps', 'barrel_wreck'];

/** Spike plates in the castle, fire grates in the void. Frames in assets/hd/traps.webp. */
const TRAP_FRAMES: Partial<Record<ArenaKey, [number, number]>> = { royal_courtyard: [0, 1], kings_throne_room: [0, 1], eternal_void: [2, 3] };

/** A breakable painted prop: intact frame 2i, broken frame 2i+1 in assets/hd/props.webp. */
interface Prop {
  x: number;
  y: number;
  kind: string;
  frame: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  flashT: number;
  sprite: Phaser.GameObjects.Image | null;
}

const PROP_INDEX = Object.fromEntries(EXTRAS.props.names.map((n, i) => [n, i])) as Record<string, number>;
/** Hits to break, and the burst colour of what it's made of. */
const STONE = new Set(['statue', 'pillar', 'sarcophagus', 'altar', 'fountain', 'boulder']);
const CERAMIC = new Set(['amphora', 'vase', 'jar']);
const METAL = new Set(['cage', 'candelabra', 'brazier', 'rack', 'lamp', 'torch']);
const RICH = new Set(['chest', 'crates', 'sarcophagus', 'altar']);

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
  layout: ArenaLayout = { pools: [], runes: [], barrels: [], rocks: false, props: [] };
  private props: Prop[] = [];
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
    for (const r of this.runes) r.tile?.destroy();
    this.runes = this.layout.runes.map((r, i) => ({ x: r.x, y: r.y, state: 'idle', t: 2 + i * 0.9, up: 0 }));
    for (const b of this.barrels) b.sprite.destroy();
    const set = BARRELS.sets[BARREL_SET[key] ?? 'worn'];
    this.barrels = this.layout.barrels.map((b, i) => ({
      x: b.x, y: b.y, alive: true, sprite: this.w.phaser.add.image(b.x, b.y, 'barrel').setOrigin(0.5, 0.9).setDepth(b.y),
      look: set[i % set.length], wreck: BARRELS.sets.debris[i % BARRELS.sets.debris.length],
    }));
    for (const b of this.barrels) this.skin(b);
    this.rockT = 4;
    for (const p of this.props) p.sprite?.destroy();
    this.props = this.layout.props.map((p) => {
      const hp = STONE.has(p.kind) ? 4 : CERAMIC.has(p.kind) ? 1 : 2;
      return { x: p.x, y: p.y, kind: p.kind, frame: (PROP_INDEX[p.kind] ?? 0) * 2, hp, maxHp: hp, alive: true, flashT: 0, sprite: null };
    });
  }

  /** New wave: barrels come back. */
  resetWave(): void {
    for (const p of this.props) {
      p.alive = true;
      p.hp = p.maxHp;
    }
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

  /** A player shot or blast reaching a painted prop: chip it, then smash it open for loot. */
  private hitProp(x: number, y: number, r: number, dmg = 1): boolean {
    if (!this.propsVisible()) return false;
    let hit = false;
    for (const p of this.props) {
      if (!p.alive) continue;
      const tall = STONE.has(p.kind) && p.kind !== 'boulder' ? 18 : 11;
      if (Math.abs(p.x - x) < 6 + r && y > p.y - tall - r && y < p.y + 3 + r) {
        hit = true;
        p.hp -= dmg;
        p.flashT = 0.08;
        if (p.hp <= 0) this.breakProp(p);
        else this.w.fx.burst(p.x, p.y - 6, this.propColor(p), 4, 50, 0.25);
        if (dmg < 99) break;
      }
    }
    return hit;
  }

  private propColor(p: Prop): number {
    return STONE.has(p.kind) ? 0xb8b0a8 : CERAMIC.has(p.kind) ? 0xd08048 : METAL.has(p.kind) ? 0x9a9aa8 : p.kind === 'web_egg' ? 0xf0ecd8 : p.kind === 'mushrooms' ? 0xe05040 : 0xa0703c;
  }

  private breakProp(p: Prop) {
    p.alive = false;
    const col = this.propColor(p);
    this.w.fx.burst(p.x, p.y - 8, col, 18, 110, 0.5, 1.5);
    this.w.fx.burst(p.x, p.y - 4, 0xd8d0c0, 8, 60, 0.4);
    this.w.fx.shake(1.5);
    this.w.sfx(STONE.has(p.kind) ? 'smash' : CERAMIC.has(p.kind) ? 'block' : 'bone', 0.9 + Math.random() * 0.2);
    this.w.comic.word(STONE.has(p.kind) ? 'crash' : CERAMIC.has(p.kind) ? 'smash' : 'crunch', p.x, p.y - 10, 0.9);
    // Loot: urns and crates pay out often, chests and tombs always pay well.
    const roll = Math.random();
    if (RICH.has(p.kind)) {
      for (let i = 0; i < 5; i++) this.w.dropLoot('gold', p.x, p.y - 4, 2);
      this.w.dropLoot('xp', p.x, p.y - 4, 10);
      if (roll < 0.35) this.w.dropLoot('heart', p.x, p.y - 4, 1);
    } else if (roll < 0.4) for (let i = 0; i < 3; i++) this.w.dropLoot('gold', p.x, p.y - 4, 1);
    else if (roll < 0.55) this.w.dropLoot('heart', p.x, p.y - 4, 1);
    else if (roll < 0.8) this.w.dropLoot('xp', p.x, p.y - 4, 5);
  }

  private propsVisible(): boolean {
    return this.w.hdArt && this.w.phaser.textures.exists('hdprops');
  }

  hitBarrel(x: number, y: number, r: number): boolean {
    if (this.hitProp(x, y, r)) return true;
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
    this.hitProp(b.x, b.y, 34, 99);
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
    const each = (fn: (p: PlayerState) => void) => (this.w.eachHero ? this.w.eachHero(fn) : fn(this.w.player));
    each((p) => {
      if (Math.hypot(p.x - b.x, p.y - b.y) < 26) this.w.damagePlayer(10, b.x, b.y);
    });
    for (const o of this.barrels) if (o.alive && Math.hypot(o.x - b.x, o.y - b.y) < 40) this.w.phaser.time.delayedCall(120, () => o.alive && this.explode(o));
  }

  /**
   * Co-op: every visible hazard / prop image, stride 7: texture index (HAZARD_TEX), frame (+1000 if flipped),
   * x, y, scale*1000, alpha*100, originY*100. Depth is the y (or floor) on the guest.
   */
  mirror(): number[] {
    const out: number[] = [];
    const add = (img: Phaser.GameObjects.Image | null | undefined) => {
      if (!img || !img.visible || img.alpha < 0.02) return;
      const t = HAZARD_TEX.indexOf(img.texture.key);
      if (t < 0) return;
      out.push(t, (Number(img.frame.name) || 0) + (img.flipX ? 1000 : 0), Math.round(img.x), Math.round(img.y), Math.round(img.scaleX * 1000), Math.round(img.alpha * 100), Math.round(img.originY * 100));
    };
    for (const b of this.barrels) add(b.sprite);
    for (const p of this.props) add(p.sprite);
    for (const r of this.runes) add(r.tile);
    return out;
  }

  /** Co-op: trap plates, stride 3: x, y, state (0 idle, 1-100 arming progress, 101 fired). */
  runeStates(): number[] {
    const out: number[] = [];
    for (const r of this.runes) out.push(Math.round(r.x), Math.round(r.y), r.up > 0 ? 101 : r.state === 'arming' ? Math.max(1, Math.round((1 - r.t / 1.1) * 100)) : 0);
    return out;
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
      const hurtIn = (h: PlayerState) => {
        const dx = (h.x - pool.x) / pool.rx;
        const dy = (h.y - pool.y) / pool.ry;
        if (h.alive && h.dashT <= 0 && dx * dx + dy * dy <= 1) this.w.damagePlayer(lava ? 12 : 6, pool.x, pool.y);
      };
      if (this.w.eachHero) this.w.eachHero(hurtIn);
      else hurtIn(p);
      for (const e of this.enemies.inCircle(pool.x, pool.y, pool.rx, [])) {
        if (e.def.flying || e.def.boss) continue;
        if ((e.y - pool.y) ** 2 / pool.ry ** 2 + (e.x - pool.x) ** 2 / pool.rx ** 2 > 1) continue;
        this.enemies.damage(e, lava ? 10 : 5, lava ? 'fire' : 'nature');
      }
    }

    // Rune traps (painted spike plates / fire grates when hi-res art is on).
    const frames = TRAP_FRAMES[this.arena];
    const painted = !!frames && this.w.hdArt && this.w.phaser.textures.exists('hdtraps');
    for (const r of this.runes) {
      r.t -= dt;
      r.up -= dt;
      if (painted) {
        if (!r.tile) r.tile = this.w.phaser.add.image(r.x, r.y + 7, 'hdtraps', frames![0]).setOrigin(0.5, 1).setScale(0.36).setDepth(-88);
        const firing = r.up > 0;
        const f = r.state === 'arming' ? 1 - r.t / 1.1 : 0;
        r.tile.setVisible(true).setFrame(firing ? frames![1] : frames![0]);
        // Arming: the plate rattles and glows hotter and hotter.
        if (r.state === 'arming') r.tile.setTint(Phaser.Display.Color.GetColor(255, Math.round(255 - f * 150), Math.round(255 - f * 170))).setX(r.x + (Math.random() - 0.5) * f * 1.5);
        else r.tile.clearTint().setX(r.x);
        // Firing spikes/flames stand up: they draw over feet in front, behind bodies at the back.
        r.tile.setDepth(firing ? r.y + 6 : -88);
      } else r.tile?.setVisible(false);
      if (r.state === 'idle') {
        if (!painted) {
          g.lineStyle(1, 0xff5a8a, 0.25);
          g.strokeEllipse(r.x, r.y, 28, 17);
        }
        if (r.t <= 0) {
          r.state = 'arming';
          r.t = 1.1;
        }
      } else {
        const f = 1 - r.t / 1.1;
        // The danger zone always shows; painted traps keep it subtle so the art reads.
        g.fillStyle(0xff3040, (0.12 + f * 0.3) * (painted ? 0.45 : 1));
        g.fillEllipse(r.x, r.y, 46 * f + 10, 28 * f + 6);
        g.lineStyle(painted ? 1 : 2, 0xff3040, (0.5 + f * 0.5) * (painted ? 0.6 : 1));
        g.strokeEllipse(r.x, r.y, 46, 28);
        if (r.t <= 0) {
          r.state = 'idle';
          r.t = 2.6 + Math.random() * 1.6;
          this.w.fx.burst(r.x, r.y, 0xff5a8a, 24, 120, 0.4, 1.5);
          this.w.sfx('trap');
          r.up = 0.6;
          const dx = (p.x - r.x) / 23;
          const dy = (p.y - r.y) / 14;
          if (dx * dx + dy * dy <= 1) this.w.damagePlayer(16, r.x, r.y);
          else if (dx * dx + dy * dy <= 2) this.w.addPanic(6);
          if (this.w.eachHero) {
            const host = p;
            this.w.eachHero((o) => {
              if (o === host) return;
              const ox = (o.x - r.x) / 23;
              const oy = (o.y - r.y) / 14;
              if (ox * ox + oy * oy <= 1) this.w.damagePlayer(16, r.x, r.y);
            });
          }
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
    const show = this.propsVisible();
    for (const p of this.props) {
      if (!show) {
        p.sprite?.setVisible(false);
        continue;
      }
      if (!p.sprite) p.sprite = this.w.phaser.add.image(p.x, p.y, 'hdprops', p.frame).setOrigin(0.5, 94 / 96).setScale(0.25);
      p.flashT -= dt;
      const f = p.alive ? p.frame : p.frame + 1;
      if (Number(p.sprite.frame.name) !== f) p.sprite.setFrame(f);
      p.sprite.setVisible(true).setDepth(p.alive ? p.y : -86);
      if (p.flashT > 0) p.sprite.setTintFill(0xffffff);
      else p.sprite.clearTint();
    }
  }
}
