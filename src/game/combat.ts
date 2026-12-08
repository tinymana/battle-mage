import { KING_WAVE } from '../config/waves';
import EXTRAS from '../../public/assets/hd/extras.json';
import { dir8 } from '../art/hd';
/**
 * Projectiles (player + enemy), area zones (spells, telegraphs, spawns) and
 * spell casting. Every damage number in the game flows through here or
 * EnemySystem.damage so modifiers apply consistently.
 */
import Phaser from 'phaser';
import { ARENA, CURSE, PANIC } from '../config/balance';
import { VERSATILITY_BONUS } from '../config/classes';
import { FUSIONS, fusionFor, FUSION_ENEMY_CD, MARK_ELEMENTS, MARK_TIME, type FusionDef } from '../config/fusions';
import { HD_META } from '../art/hd';
import type { EliteMod } from '../config/enemies';
import { SPELLS, spellDamage, ELEMENT_COLORS } from '../config/spells';
import type { Element, EnemyId, EntryKind, SlotId, SpellId } from '../config/types';
import type { EnemySystem } from './enemies';
import { drawCone, inCone } from './behaviors2';
import type { Enemy, Proj, Zone, ZoneKind } from './types';
import type { PlayerState, World } from './world';

const W = ARENA.width;
const H = ARENA.height;
const WX = ARENA.wallX;
const WT = ARENA.wallTop;
const WB = ARENA.wallBottom;
const MAX_PROJ = 700;

export interface ZoneInit {
  kind: ZoneKind;
  x: number;
  y: number;
  r: number;
  dur: number;
  dmg?: number;
  owner?: number;
  a?: number;
  b?: number;
  angle?: number;
  points?: { x: number; y: number }[];
}

/** Pixel bolt texture -> [row in the hi-res bolt sheet, display scale]. Enemy shots stay pixel for readability. */
const HD_BOLT: Record<string, [number, number]> = {
  p_fireball: [0, 0.3], p_missile: [1, 0.22], p_dark: [2, 0.26], p_ice: [3, 0.24], p_shard: [3, 0.15], p_bolt: [4, 0.26], p_thorn: [5, 0.2],
};
const BOLT_LIGHTNING = 4;
const EPROJ_ROW = Object.fromEntries(EXTRAS.eproj.rows.map((r, i) => [r, i])) as Record<string, number>;

export class Combat {
  readonly projs: Proj[] = [];
  readonly zones: Zone[] = [];
  private hitBuf: Enemy[] = [];
  private staticT = 1.1;
  /** Soul Harvest stacks (lost when the player is hit). */
  souls = 0;
  private healBudget = 10;
  /** Damage dealt per spell this run (for the game-over breakdown). */
  readonly damageBySpell: Record<string, number> = {};

  constructor(private w: World, private enemies: EnemySystem) {
    for (let i = 0; i < MAX_PROJ; i++) {
      const sprite = w.phaser.add.image(0, 0, 'p_missile').setVisible(false);
      this.projs.push({
        id: i, active: false, owner: 'player', x: 0, y: 0, vx: 0, vy: 0, r: 3, dmg: 0, element: 'arcane',
        life: 0, pierce: 0, hits: [], spell: null, homing: 0, explode: 0, chain: 0, curse: false,
        minDist: 999, grazed: false, sprite, spin: 0, trail: 0, shrapnel: false, hdRow: -1, ehd: -1,
      });
    }
  }

  // ───────── damage model ─────────
  elementMult(el: Element): number {
    const m = this.w.build.mods();
    if (el === 'fire') return 1 + (m.fireDamage ?? 0);
    if (el === 'frost') return 1 + (m.frostDamage ?? 0);
    if (el === 'lightning') return 1 + (m.lightningDamage ?? 0);
    if (el === 'dark') return 1 + (m.darkDamage ?? 0);
    if (el === 'nature') return 1 + (m.natureDamage ?? 0);
    if (el === 'arcane') return 1 + (m.arcaneDamage ?? 0);
    return 1;
  }

  /** Damage before crit for a base value. */
  scale(base: number, el: Element): number {
    const st = this.w.stats();
    const m = this.w.build.mods();
    const per = (this.w.build.cls.id === 'battle_mage' ? VERSATILITY_BONUS : 0) + (m.versatility ?? 0);
    const versatility = 1 + per * this.w.build.disciplinesInvested();
    const souls = 1 + this.souls * 0.005;
    return base * st.spellPower * this.elementMult(el) * versatility * souls * (1 + (m.allDamage ?? 0)) * (this.w.panicActive ? PANIC.damageMult : 1);
  }

  /** Roll a crit against a target and deal damage. Returns the damage dealt. */
  hit(e: Enemy, base: number, el: Element, spell: SpellId | null, kx = 0, ky = 0, allowCrit = true, fromX?: number, fromY?: number): number {
    if (!e.active) return 0;
    const st = this.w.stats();
    let dmg = this.scale(base, el);
    let chance = st.critChance;
    if (e.burnT > 0) chance += 0.12 * this.w.build.mod('kindling');
    const crit = allowCrit && Math.random() < chance;
    if (crit) dmg *= st.critDamage;
    const wasBurning = e.burnT > 0;
    const killed = this.enemies.damage(e, dmg, el, kx, ky, fromX, fromY);
    const ls = this.w.build.mod('lifeSteal');
    if (ls && this.healBudget > 0) {
      const heal = Math.min(this.healBudget, dmg * 0.02 * ls);
      this.healBudget -= heal;
      const pl = this.w.player;
      pl.hp = Math.min(this.w.stats().maxHealth, pl.hp + heal);
    }
    this.damageBySpell[spell ?? 'other'] = (this.damageBySpell[spell ?? 'other'] ?? 0) + dmg;
    if (!e.pile || killed) this.onHitEffects(e, dmg, el, crit, killed, spell);
    if (!e.pile) this.react(e, dmg, el, killed);
    if (crit) {
      this.w.fx.text(e.x, e.y - e.radius * 2 - 4, `${Math.round(dmg)}!`, '#ffd060');
      if (dmg >= 40 || e.def.boss) this.w.comic.badge('crit', e.x, e.y - e.radius * 2, 0.8, 0.7);
      this.w.sfx('crit');
    } else if (dmg >= 30) this.w.fx.text(e.x, e.y - e.radius * 2 - 4, `${Math.round(dmg)}`, '#ffffff');
    else this.w.sfx('hit', 1 + Math.random() * 0.2);
    void wasBurning;
    return dmg;
  }

  private onHitEffects(e: Enemy, dmg: number, el: Element, crit: boolean, killed: boolean, spell: SpellId | null) {
    const m = this.w.build.mods();
    if (el === 'fire' && m.burn && !killed) {
      e.burnDps = Math.max(e.burnDps, (dmg * 0.25 * m.burn) / 3);
      e.burnT = 3;
    }
    if (el === 'frost' && !killed) this.enemies.applyFrost(e);
    if (el === 'dark' && !killed && m.withering) e.hexT = Math.max(e.hexT, 0.8 * m.withering);
    if (el === 'arcane' && m.echo && spell !== 'magic_missile' && Math.random() < 0.08 * m.echo) {
      const pl = this.w.player;
      const a = Math.atan2(e.y - pl.y, e.x - pl.x);
      this.firePlayer('magic_missile', pl.x, pl.y - 9, a, { speed: 270, dmg: SPELLS.magic_missile.damage, r: 3, life: 1.2, homing: 3.2, texture: 'p_missile', element: 'arcane' });
    }
    if (el === 'lightning' && crit && m.overload) {
      const r = 26 + 6 * m.overload;
      this.w.fx.ring(e.x, e.y - 4, r, 0x9fe8ff, 0.25);
      for (const o of this.enemies.inCircle(e.x, e.y, r, [])) {
        if (o !== e) this.enemies.damage(o, dmg * 0.4 * m.overload, 'lightning');
      }
      this.w.sfx('zap');
    }
    void spell;
  }

  // ───────── spell fusions ─────────
  private globalFuseT: Record<string, number> = {};
  fusionsFired = 0;

  /** Marks the enemy with the hit's element, or sets off a fusion if it already carries another one. */
  private react(e: Enemy, dmg: number, el: Element, killed: boolean) {
    const f = e.markT > 0 && e.fuseT <= 0 ? fusionFor(e.mark, el, this.w.knownElements()) : null;
    if (f && (this.globalFuseT[f.id] ?? 0) <= this.w.phaser.time.now) {
      e.mark = null;
      e.markT = 0;
      e.fuseT = FUSION_ENEMY_CD;
      this.fuse(f, e, Math.max(dmg, 8 * this.w.stats().spellPower));
      return;
    }
    if (!killed && MARK_ELEMENTS.includes(el)) {
      e.mark = el;
      e.markT = MARK_TIME;
    }
  }

  private fuse(f: FusionDef, e: Enemy, dmg: number) {
    const fx = this.w.fx;
    const x = e.x;
    const y = e.y - 6;
    const area = this.w.stats().area;
    const near = (r: number) => this.enemies.inCircle(x, y + 6, r * area, []).slice();
    this.fusionsFired++;
    fx.text(x, y - e.radius * 2 - 10, f.name.toUpperCase(), `#${f.color.toString(16).padStart(6, '0')}`);
    this.playFusionFx(f, x, y, area);
    switch (f.id) {
      case 'plasma': {
        fx.ring(x, y, 34 * area, f.color, 0.3);
        fx.burst(x, y, f.color, 22, 120, 0.5, 2);
        for (const o of near(34)) {
          if (o !== e) fx.lightning(x, y, o.x, o.y - 6, f.color, 0.18, 2);
          this.enemies.damage(o, dmg * 0.6, 'lightning');
          o.burnDps = Math.max(o.burnDps, dmg * 0.15);
          o.burnT = Math.max(o.burnT, 3);
        }
        this.w.sfx('zap', 0.8);
        break;
      }
      case 'superconductor': {
        this.enemies.damage(e, dmg, 'lightning');
        fx.burst(x, y, f.color, 16, 100, 0.4, 2);
        for (const o of near(72)) {
          if (o === e || (o.chillT <= 0 && o.frozenT <= 0)) continue;
          fx.lightning(x, y, o.x, o.y - 6, f.color, 0.2, 2);
          this.enemies.damage(o, dmg * 0.7, 'lightning');
        }
        this.w.sfx('zap', 1.3);
        break;
      }
      case 'steam': {
        fx.burst(x, y, 0xffffff, 30, 70, 0.9, 3, -20);
        fx.ring(x, y, 40 * area, f.color, 0.35);
        for (const o of near(40)) {
          this.enemies.damage(o, dmg * 0.5, 'fire');
          o.chill = Math.max(o.chill, 1);
          o.chillT = Math.max(o.chillT, 2);
        }
        this.w.sfx('burn', 0.7);
        break;
      }
      case 'time_freeze': {
        this.globalFuseT[f.id] = this.w.phaser.time.now + 2500;
        fx.ring(x, y, 46 * area, f.color, 0.5);
        fx.flash(f.color, 0.18, 160);
        for (const o of near(46)) {
          if (o.def.boss) {
            o.chill = Math.max(o.chill, 2);
            o.chillT = 2;
          } else this.enemies.freeze(o, 1.6);
        }
        this.w.sfx('freeze', 0.6);
        break;
      }
      case 'hellfire': {
        fx.burst(x, y, f.color, 20, 80, 0.6, 2, -30);
        e.burnDps = Math.max(e.burnDps, dmg * 0.45);
        e.burnT = Math.max(e.burnT, 4);
        for (const o of near(26)) {
          if (o === e) continue;
          o.burnDps = Math.max(o.burnDps, dmg * 0.2);
          o.burnT = Math.max(o.burnT, 3);
        }
        this.w.sfx('burn', 0.5);
        break;
      }
      case 'blight': {
        fx.ring(x, y, 50 * area, f.color, 0.4);
        fx.burst(x, y, f.color, 18, 60, 0.7, 2);
        for (const o of near(50)) {
          this.enemies.damage(o, dmg * 0.3, 'dark');
          o.poisonDps = Math.max(o.poisonDps, dmg * 0.22);
          o.poisonT = Math.max(o.poisonT, 4);
        }
        this.w.sfx('curse', 0.7);
        break;
      }
      case 'wildfire': {
        fx.ring(x, y, 44 * area, f.color, 0.35);
        fx.burst(x, y, f.color, 26, 110, 0.6, 2);
        for (const o of near(44)) {
          this.enemies.damage(o, dmg * 0.7, 'fire');
          o.burnDps = Math.max(o.burnDps, dmg * 0.12);
          o.burnT = Math.max(o.burnT, 3);
          o.rootT = Math.max(o.rootT, 0.8);
        }
        this.w.sfx('burn', 1.1);
        break;
      }
      case 'void_rift': {
        this.globalFuseT[f.id] = this.w.phaser.time.now + 2500;
        this.addZone({ kind: 'singularity', x, y: y + 6, r: 50 * area, dur: 1.4, dmg: dmg * 0.25 });
        this.w.sfx('nova', 1.3);
        break;
      }
    }
    this.w.sfx('fusion');
    this.w.onFusion?.(f);
  }

  /** Lightning chain from a struck enemy. */
  chain(from: Enemy, base: number, jumps: number, spell: SpellId | null) {
    let cur: Enemy | null = from;
    const visited = new Set<number>([from.id]);
    let dmg = base * 0.65;
    for (let j = 0; j < jumps && cur; j++) {
      const sx: number = cur.x;
      const sy: number = cur.y - 6;
      const nxt = this.enemies.nearest(sx, sy + 6, 78, (o) => visited.has(o.id));
      if (!nxt) break;
      visited.add(nxt.id);
      this.w.fx.lightning(sx, sy, nxt.x, nxt.y - 6, 0x9fe8ff, 0.16, 2);
      this.hit(nxt, dmg, 'lightning', spell);
      cur = nxt;
      dmg *= 0.9;
    }
  }

  // ───────── projectiles ─────────
  private alloc(): Proj | null {
    for (let i = 0; i < MAX_PROJ; i++) {
      const p = this.projs[i];
      if (!p.active) return p;
    }
    return null;
  }

  firePlayer(spell: SpellId, x: number, y: number, angle: number, opts: { speed: number; dmg: number; r: number; life: number; pierce?: number; homing?: number; explode?: number; chain?: number; texture: string; element: Element; hd?: [number, number] }): Proj | null {
    const p = this.alloc();
    if (!p) return null;
    const st = this.w.stats();
    const sp = opts.speed * st.projectileSpeed;
    Object.assign(p, {
      active: true, owner: 'player', x, y, vx: Math.cos(angle) * sp, vy: Math.sin(angle) * sp, r: opts.r,
      dmg: opts.dmg, element: opts.element, life: opts.life, pierce: (opts.pierce ?? 0) + this.w.build.mod('pierce'),
      spell, homing: opts.homing ?? 0, explode: opts.explode ?? 0, chain: opts.chain ?? 0, curse: false,
      minDist: 999, grazed: false, spin: 0, trail: 0, shrapnel: false,
    } satisfies Partial<Proj>);
    p.hits.length = 0;
    p.sprite.setTexture(opts.texture).setVisible(true).setPosition(x, y).setRotation(angle).setAlpha(1).setScale(1).setDepth(4000).setBlendMode(Phaser.BlendModes.ADD);
    p.hdRow = -1;
    p.ehd = -1;
    p.sprite.setFlipY(false);
    const hd = opts.hd ?? HD_BOLT[opts.texture];
    if (hd && this.w.hdArt && this.w.phaser.textures.exists('hdproj')) {
      p.hdRow = hd[0];
      p.sprite.setTexture('hdproj', hd[0] * 8).setScale(hd[1]).setBlendMode(hd[0] === BOLT_LIGHTNING ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
      this.orient(p);
    }
    return p;
  }

  /** Shatter shrapnel. */
  playerShard(x: number, y: number, angle: number, dmg: number) {
    const p = this.firePlayer('ice_shards', x, y, angle, { speed: 200, dmg, r: 2, life: 0.35, texture: 'p_shard', element: 'frost' });
    if (p) {
      p.shrapnel = true;
      p.pierce = 0;
    }
  }

  enemyShot(x: number, y: number, angle: number, speed: number, dmg: number, texture: string, opts: { curse?: boolean; homing?: number; style?: string } = {}): void {
    const p = this.alloc();
    if (!p) return;
    Object.assign(p, {
      active: true, owner: 'enemy', x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      r: texture === 'p_arrow' ? 2 : 3, dmg, element: 'dark', life: 6, pierce: 0, spell: null,
      homing: opts.homing ?? 0, explode: 0, chain: 0, curse: !!opts.curse, minDist: 999, grazed: false,
      spin: texture === 'p_curse' ? 4 : 0, trail: 0, shrapnel: false,
    } satisfies Partial<Proj>);
    p.hits.length = 0;
    p.sprite.setTexture(texture).setVisible(true).setPosition(x, y).setRotation(angle).setAlpha(1).setScale(1).setDepth(4100).setBlendMode(Phaser.BlendModes.NORMAL).setFlipY(false);
    p.hdRow = -1;
    p.ehd = -1;
    // Painted enemy magic: curses become orbs, bullet-hell shots become fireballs (arrows stay crisp pixel art).
    const chaos = this.w.wave > KING_WAVE;
    const style = opts.style ?? (texture === 'p_curse' ? (chaos ? 'eye' : 'void') : texture === 'p_bullet' ? (chaos ? 'green' : 'fire') : '');
    const row = style ? EPROJ_ROW[style] : undefined;
    if (row !== undefined && this.w.hdArt && this.w.phaser.textures.exists('hdeproj')) {
      p.ehd = row * 8 + 2;
      p.spin = 0;
      p.sprite.setTexture('hdeproj', p.ehd).setScale(style.endsWith('_big') ? 0.24 : 0.19);
      this.orientEnemy(p);
    }
  }

  /** Painted enemy shots use their east-facing frame, rotated to the flight angle and kept upright. */
  private orientEnemy(p: Proj) {
    const a = Math.atan2(p.vy, p.vx);
    const left = p.vx < 0;
    p.sprite.setFlipY(left).setRotation(a);
  }

  /** Hi-res bolts: nearest of the 8 painted facings, rotated by what's left so aim stays 360°. */
  private orient(p: Proj) {
    const ang = Math.atan2(p.vy, p.vx);
    const d = dir8(p.vx, p.vy);
    const f = p.hdRow * 8 + d;
    if (Number(p.sprite.frame.name) !== f) p.sprite.setFrame(f);
    let rest = ang - (-Math.PI / 2 + d * (Math.PI / 4));
    rest = Math.atan2(Math.sin(rest), Math.cos(rest));
    p.sprite.setRotation(rest);
  }

  private kill(p: Proj) {
    if (p.owner === 'enemy' && !p.grazed) {
      const pl = this.w.player;
      const nm = PANIC.fill.nearMissRadius + pl.radius;
      if (p.minDist < nm && p.minDist > pl.radius + p.r && pl.alive) {
        this.w.addPanic(PANIC.fill.nearMiss);
        this.w.fx.text(pl.x, pl.y - 22, 'CLOSE!', '#ff9af0');
      }
    }
    if (p.owner === 'player' && p.explode > 0) this.explode(p);
    p.active = false;
    p.sprite.setVisible(false);
  }

  private explode(p: Proj) {
    const st = this.w.stats();
    const lvl = p.explode;
    const r = (16 + lvl * 6) * st.area;
    this.w.fx.burst(p.x, p.y, 0xff8a1c, 16, 110, 0.4);
    this.w.fx.burst(p.x, p.y, 0xffd060, 8, 60, 0.3);
    this.w.fx.ring(p.x, p.y, r, 0xff6a1c, 0.2);
    this.w.spellFx.blast('fire', p.x, p.y, r);
    this.w.sfx('explosion');
    for (const e of this.enemies.inCircle(p.x, p.y, r, this.hitBuf)) {
      this.hit(e, p.dmg * (0.25 + 0.15 * lvl), 'fire', p.spell, 0, 0);
    }
    p.explode = 0;
  }

  // ───────── zones ─────────
  addZone(z: ZoneInit): Zone {
    const zone: Zone = {
      kind: z.kind, x: z.x, y: z.y, r: z.r, t: 0, dur: z.dur, dmg: z.dmg ?? 0, a: z.a ?? 0, b: z.b ?? 0,
      tick: 0, owner: z.owner ?? -1, done: false, angle: z.angle, points: z.points,
    };
    this.zones.push(zone);
    return zone;
  }

  // ───────── painted fusion explosions (hd_fusionfx: 8 rows x 6 frames) ─────────
  private static FUSION_RADIUS: Record<string, number> = { plasma: 34, superconductor: 32, steam: 40, time_freeze: 46, hellfire: 28, blight: 50, wildfire: 44, void_rift: 50 };
  private fusionPool: Phaser.GameObjects.Image[] = [];
  private fusionAnims: { img: Phaser.GameObjects.Image; t: number; row: number }[] = [];

  private playFusionFx(f: FusionDef, x: number, y: number, area: number) {
    const sc = this.w.phaser;
    const meta = HD_META.fusionfx;
    if (!this.w.hdArt || !meta || !sc.textures.exists('hd_fusionfx')) return;
    const row = FUSIONS.indexOf(f);
    if (row < 0) return;
    const img = this.fusionPool.pop() ?? sc.add.image(0, 0, 'hd_fusionfx', 0);
    const r = (Combat.FUSION_RADIUS[f.id] ?? 36) * area;
    const peak = meta.peak?.[row] ?? meta.cw * 0.7;
    img.setTexture('hd_fusionfx', row * 6).setPosition(x, y).setScale((r * 2.1) / peak).setDepth(y + 30).setAlpha(1).setVisible(true);
    this.fusionAnims.push({ img, t: 0, row });
  }

  private updateFusionFx(dt: number) {
    const DUR = 0.55;
    for (let i = this.fusionAnims.length - 1; i >= 0; i--) {
      const a = this.fusionAnims[i];
      a.t += dt;
      const fi = Math.floor((a.t / DUR) * 6);
      if (fi >= 6) {
        a.img.setVisible(false);
        this.fusionPool.push(a.img);
        this.fusionAnims.splice(i, 1);
        continue;
      }
      a.img.setFrame(a.row * 6 + fi);
    }
  }

  /** Co-op: run fn for every standing hero except the host (with `player` pointed at each). */
  private forOthers(fn: (p: PlayerState) => void) {
    if (!this.w.eachHero) return;
    const host = this.w.player;
    this.w.eachHero((p) => {
      if (p !== host) fn(p);
    });
  }

  /** Every standing hero (just the player in solo). */
  private forAll(fn: (p: PlayerState) => void) {
    if (this.w.eachHero) this.w.eachHero(fn);
    else fn(this.w.player);
  }

  // ───────── painted spawn markers (hdportals) ─────────
  private portalPool: Phaser.GameObjects.Image[] = [];
  private fading: { img: Phaser.GameObjects.Image; t: number; s: number }[] = [];

  /** Portal colour per arena: frames 0 purple, 1 blue, 2 orange, 3 red, 4 green, 5 violet. */
  private static PORTAL_BY_ARENA: Record<string, number> = { goblin_forest: 4, royal_courtyard: 1, haunted_graveyard: 5, dragons_lair: 2, kings_throne_room: 3, eternal_void: 0 };

  /** Draw a spawn zone with painted art; false if hi-res art is off or not loaded yet. */
  private paintSpawn(z: Zone, f: number): boolean {
    const sc = this.w.phaser;
    if (!this.w.hdArt || !sc.textures.exists('hdportals')) return false;
    if (!z.sprite) {
      const img = this.portalPool.pop() ?? sc.add.image(0, 0, 'hdportals', 0);
      let frame: number;
      if (z.a === 1) frame = z.spawn && (z.spawn.elite || z.spawn.champion || z.spawn.enemy === 'assassin') ? 7 : 6;
      else if (z.a === 2) frame = 8;
      else if (z.a === 3) frame = Math.random() < 0.5 ? 9 : 10;
      else frame = Combat.PORTAL_BY_ARENA[this.w.arenaKey ?? ''] ?? 0;
      const standing = z.a === 2 || z.a === 3;
      img.setTexture('hdportals', frame).setVisible(true).setAlpha(0).setAngle(0)
        .setOrigin(0.5, standing ? 0.85 : 0.5).setDepth(standing ? z.y - 1 : 0.55);
      z.sprite = img;
      if (z.a === 0 || z.a === 2) this.w.sfx('portal', 0.9 + Math.random() * 0.2);
    }
    const ease = 1 - (1 - Math.min(1, f * 1.4)) ** 3;
    const base = z.a === 0 ? 0.2 : z.a === 2 ? 0.17 : 0.16;
    // Swirls breathe; holes and graves just open up.
    const pulse = z.a === 0 ? 1 + Math.sin(z.t * 9) * 0.05 : 1;
    z.sprite.setPosition(z.x, z.y).setAlpha(Math.min(1, f * 3)).setScale(base * (0.35 + 0.65 * ease) * pulse, base * (0.35 + 0.65 * ease) * pulse);
    return true;
  }

  private fadePortal(img: Phaser.GameObjects.Image) {
    this.fading.push({ img, t: 0, s: img.scaleX });
  }

  /** Called every frame: shrink and fade used portals back into the pool. */
  private updatePortals(dt: number) {
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const p = this.fading[i];
      p.t += dt;
      const k = p.t / 0.45;
      if (k >= 1) {
        p.img.setVisible(false);
        this.portalPool.push(p.img);
        this.fading.splice(i, 1);
        continue;
      }
      p.img.setAlpha(1 - k).setScale(p.s * (1 - k * 0.6));
    }
  }

  /** Telegraphed spawn (portal / burrow) that produces an enemy when it completes. */
  spawnZone(enemy: EnemyId, x: number, y: number, entry: EntryKind, elite: EliteMod | null, required: boolean, hpScale: number, dur = 0.85, raise = false, champion = false): void {
    const z = this.addZone({ kind: 'spawn', x: Math.max(WX + 10, Math.min(W - WX - 10, x)), y: Math.max(WT + 12, Math.min(H - WB - 6, y)), r: 10, dur });
    z.spawn = { enemy, elite, required, hpScale, champion };
    z.a = raise ? 3 : entry === 'burrow' ? 1 : entry === 'warp' ? 2 : 0;
  }

  clear(): void {
    for (const p of this.projs) {
      p.active = false;
      p.sprite.setVisible(false);
    }
    for (const z of this.zones) {
      if (z.kind === 'spawn' && z.sprite) {
        z.sprite.setVisible(false);
        this.portalPool.push(z.sprite);
      } else z.sprite?.destroy();
    }
    this.zones.length = 0;
    for (const p of this.fading) {
      p.img.setVisible(false);
      this.portalPool.push(p.img);
    }
    this.fading.length = 0;
    for (const a of this.fusionAnims) {
      a.img.setVisible(false);
      this.fusionPool.push(a.img);
    }
    this.fusionAnims.length = 0;
  }

  clearEnemyProjectiles(): void {
    for (const p of this.projs) {
      if (p.active && p.owner === 'enemy') {
        this.w.fx.burst(p.x, p.y, 0xb07aff, 3, 30, 0.3);
        p.active = false;
        p.sprite.setVisible(false);
      }
    }
    for (const z of this.zones) if (z.kind === 'smash' || z.kind === 'leap' || z.kind === 'curse_zone') z.done = true;
  }

  /** Pending required spawns (so a wave doesn't end while portals are open). */
  pendingRequiredSpawns(): number {
    let n = 0;
    for (const z of this.zones) if (z.kind === 'spawn' && !z.done && z.spawn?.required) n++;
    return n;
  }

  // ───────── casting ─────────
  /** Cast an ability/ultimate (cooldown based). Bolts are fired by fireBolt. */
  castAbility(spell: SpellId): boolean {
    const def = SPELLS[spell];
    const pl = this.w.player;
    const st = this.w.stats();
    if ((pl.cooldowns[spell] ?? 0) > 0) return false;
    const cost = this.w.panicActive && PANIC.removeManaCosts ? 0 : def.manaCost;
    if (pl.mana < cost) {
      this.w.fx.text(pl.x, pl.y - 26, 'NO MANA', '#6ad8ff');
      return false;
    }
    pl.mana -= cost;
    pl.cooldowns[spell] = (def.cooldown ?? 1) * (1 - st.cooldownReduction);
    pl.castAnimT = 0.3;
    pl.castPose = def.kind === 'ultimate' ? 4 : this.w.rng.ai.next() < 0.5 ? 1 : 2;
    const rank = this.w.build.spellRank(spell);
    const base = spellDamage(def, rank);
    const ax = pl.aimX;
    const ay = pl.aimY;
    const ang = Math.atan2(ay, ax);
    const inferno = 1 + 0.3 * this.w.build.mod('inferno');
    switch (spell) {
      case 'flame_wall': {
        const cx = Phaser.Math.Clamp(pl.x + ax * 52, WX + 8, W - WX - 8);
        const cy = Phaser.Math.Clamp(pl.y + ay * 52, WT + 8, H - WB - 4);
        const n = Math.round((def.count ?? 9) * inferno * st.area);
        const pts = [];
        for (let i = 0; i < n; i++) {
          const o = (i - (n - 1) / 2) * 9;
          pts.push({ x: cx - ay * o, y: cy + ax * o });
        }
        this.addZone({ kind: 'flame_wall', x: cx, y: cy, r: (def.radius ?? 9) * st.area, dur: (def.duration ?? 4) * inferno, dmg: base, points: pts });
        this.w.sfx('cast_fire');
        break;
      }
      case 'flamethrower':
        this.addZone({ kind: 'flamethrower', x: pl.x, y: pl.y, r: (def.radius ?? 78) * st.area * inferno, dur: (def.duration ?? 1.6) * inferno, dmg: base, a: ((def.spreadDeg ?? 38) * Math.PI) / 180 });
        this.w.sfx('cast_fire');
        break;
      case 'meteor_shower':
        this.addZone({ kind: 'thunderstorm', x: 0, y: 0, r: (def.radius ?? 30) * st.area, dur: def.duration ?? 3, dmg: base, a: 1, b: (def.duration ?? 3) / (def.count ?? 16) });
        this.w.callout('METEOR SHOWER!', 'big');
        this.w.voice('meteor_shower');
        this.w.sfx('meteor');
        break;
      case 'frost_nova': {
        const r = (def.radius ?? 72) * st.area;
        this.w.fx.ring(pl.x, pl.y - 4, r, 0xaaf0ff, 0.35);
        this.w.fx.ring(pl.x, pl.y - 4, r * 0.6, 0xffffff, 0.25);
        this.w.fx.burst(pl.x, pl.y - 4, 0xc8f6ff, 40, r * 2.2, 0.4);
        for (const e of this.enemies.inCircle(pl.x, pl.y, r, this.hitBuf).slice()) {
          const dx = e.x - pl.x;
          const dy = e.y - pl.y;
          const d = Math.hypot(dx, dy) || 1;
          this.hit(e, base, 'frost', spell, (dx / d) * 120, (dy / d) * 120);
          if (e.active) this.enemies.freeze(e, def.duration ?? 1.5);
        }
        this.w.spellFx.blast('frost', pl.x, pl.y, r * 0.7, { hold: 0.4 });
        this.w.sfx('nova');
        break;
      }
      case 'blizzard': {
        const tx = Phaser.Math.Clamp(pl.x + ax * 105, WX + 20, W - WX - 20);
        const ty = Phaser.Math.Clamp(pl.y + ay * 105, WT + 20, H - WB - 10);
        this.addZone({ kind: 'blizzard', x: tx, y: ty, r: (def.radius ?? 60) * st.area, dur: def.duration ?? 5, dmg: base });
        this.w.spellFx.blast('frost', tx, ty, (def.radius ?? 60) * st.area * 0.8, { burst: 0.5, hold: (def.duration ?? 5) - 0.8 });
        this.w.sfx('cast_frost');
        break;
      }
      case 'absolute_zero': {
        this.w.fx.flash(0xc8f6ff, 0.5, 260);
        this.w.callout('ABSOLUTE ZERO!', 'big');
        this.w.voice('absolute_zero');
        for (const e of this.enemies.list) {
          if (!e.active || e.state === 'intro') continue;
          this.hit(e, base, 'frost', spell, 0, 0, false);
          if (e.active) this.enemies.freeze(e, def.duration ?? 3.2);
          if (e.active) this.w.fx.burst(e.x, e.y - 6, 0xe8fbff, 4, 40, 0.5);
        }
        this.w.spellFx.blast('frost', pl.x, pl.y, 95, { burst: 0.5, hold: 1.2 });
        this.w.sfx('freeze');
        this.w.sfx('nova');
        break;
      }
      case 'ball_lightning':
        this.addZone({ kind: 'ball', x: pl.x + ax * 10, y: pl.y - 6 + ay * 10, r: (def.radius ?? 64) * st.area, dur: def.duration ?? 4.5, dmg: base, a: Math.cos(ang) * (def.speed ?? 62) * st.projectileSpeed, b: Math.sin(ang) * (def.speed ?? 62) * st.projectileSpeed });
        this.w.sfx('cast_lightning');
        break;
      case 'thunderstorm':
        this.addZone({ kind: 'thunderstorm', x: 0, y: 0, r: 18 * st.area, dur: def.duration ?? 6, dmg: base, a: 0, b: 0.15 });
        this.w.callout('THUNDERSTORM!', 'big');
        this.w.voice('thunderstorm');
        this.w.sfx('thunder');
        break;
      case 'hex': {
        const tx = Phaser.Math.Clamp(pl.x + ax * 95, WX + 20, W - WX - 20);
        const ty = Phaser.Math.Clamp(pl.y + ay * 95, WT + 20, H - WB - 10);
        const r = (def.radius ?? 54) * st.area;
        for (const e of this.enemies.inCircle(tx, ty, r, this.hitBuf).slice()) {
          this.hit(e, base, 'dark', spell);
          if (e.active) e.hexT = Math.max(e.hexT, def.duration ?? 5);
        }
        this.addZone({ kind: 'hex', x: tx, y: ty, r, dur: 0.6 });
        this.w.spellFx.blast('dark', tx, ty, r * 0.8, { burst: 0.5 });
        this.w.sfx('curse');
        break;
      }
      case 'poison_cloud': {
        const tx = Phaser.Math.Clamp(pl.x + ax * 90, WX + 20, W - WX - 20);
        const ty = Phaser.Math.Clamp(pl.y + ay * 90, WT + 20, H - WB - 10);
        const plague = this.w.build.mod('plague');
        this.addZone({ kind: 'poison_cloud', x: tx, y: ty, r: (def.radius ?? 46) * st.area * (1 + 0.2 * plague), dur: def.duration ?? 6, dmg: base });
        this.w.sfx('burn');
        break;
      }
      case 'entangle': {
        const tx = Phaser.Math.Clamp(pl.x + ax * 90, WX + 20, W - WX - 20);
        const ty = Phaser.Math.Clamp(pl.y + ay * 90, WT + 20, H - WB - 10);
        const r = (def.radius ?? 52) * st.area;
        const dur = (def.duration ?? 2.2) * (1 + 0.3 * this.w.build.mod('overgrowth'));
        for (const e of this.enemies.inCircle(tx, ty, r, this.hitBuf).slice()) {
          this.hit(e, base, 'nature', spell);
          if (e.active) e.rootT = Math.max(e.rootT, dur);
        }
        this.addZone({ kind: 'entangle', x: tx, y: ty, r, dur });
        this.w.spellFx.blast('nature', tx, ty, r * 0.8, { burst: 0.5, hold: Math.max(0, dur - 0.9) });
        this.w.sfx('summon', 0.6);
        break;
      }
      case 'raise_skeletons': {
        const n = (def.count ?? 3) + Math.floor((rank - 1) / 2) + this.w.build.mod('packSize');
        this.w.summon('skeleton', pl.x, pl.y, n, base, def.duration ?? 14);
        this.w.sfx('summon', 0.8);
        break;
      }
      case 'army_of_the_dead': {
        const n = (def.count ?? 12) + this.w.build.mod('packSize') * 2;
        this.w.summon('skeleton', pl.x, pl.y, n, base, def.duration ?? 12);
        this.w.callout('ARMY OF THE DEAD!', 'big');
        this.w.sfx('summon', 0.5);
        this.w.fx.flash(0x6a2fb8, 0.4, 250);
        break;
      }
      case 'summon_wolves': {
        const n = (def.count ?? 2) + this.w.build.mod('packSize');
        this.w.summon('wolf', pl.x, pl.y, n, base, def.duration ?? 16);
        this.w.sfx('summon', 1.2);
        break;
      }
      case 'wrath_of_nature': {
        this.w.callout('WRATH OF NATURE!', 'big');
        this.w.fx.flash(0x6cd040, 0.4, 250);
        let k = 0;
        for (const e of this.enemies.list) {
          if (!e.active || e.state === 'intro' || !e.inside) continue;
          const z = this.addZone({ kind: 'wrath', x: e.x, y: e.y, r: 16 * st.area, dur: 0.35 + (k++ % 12) * 0.06, dmg: base });
          if (k < 14) this.w.spellFx.blast('nature', e.x, e.y, 20 * st.area, { burst: 0.4, hold: 0.2 });
          z.owner = e.id;
        }
        this.w.sfx('smash');
        break;
      }
      case 'arcane_orb':
        this.addZone({ kind: 'orb', x: pl.x + ax * 8, y: pl.y - 8 + ay * 8, r: (def.radius ?? 18) * st.area, dur: def.duration ?? 2.4, dmg: base, a: ax * (def.speed ?? 110) * st.projectileSpeed, b: ay * (def.speed ?? 110) * st.projectileSpeed });
        this.w.sfx('cast_arcane', 0.6);
        break;
      case 'gravity_vortex': {
        const tx = Phaser.Math.Clamp(pl.x + ax * 100, WX + 20, W - WX - 20);
        const ty = Phaser.Math.Clamp(pl.y + ay * 100, WT + 20, H - WB - 10);
        this.addZone({ kind: 'vortex', x: tx, y: ty, r: (def.radius ?? 70) * st.area, dur: def.duration ?? 3, dmg: base });
        this.w.spellFx.blast('arcane', tx, ty, (def.radius ?? 70) * st.area * 0.7, { loop: (def.duration ?? 3) - 0.6, hold: 0 });
        this.w.sfx('nova');
        break;
      }
      case 'arcane_singularity': {
        const tx = Phaser.Math.Clamp(pl.x + ax * 110, WX + 30, W - WX - 30);
        const ty = Phaser.Math.Clamp(pl.y + ay * 110, WT + 30, H - WB - 20);
        this.addZone({ kind: 'singularity', x: tx, y: ty, r: (def.radius ?? 120) * st.area, dur: def.duration ?? 5, dmg: base });
        this.w.spellFx.blast('arcane', tx, ty, 80, { loop: (def.duration ?? 5) - 0.6, hold: 0.3 });
        this.w.callout('ARCANE SINGULARITY!', 'big');
        this.w.sfx('nova');
        break;
      }
      default:
        return false;
    }
    return true;
  }

  /** A miniature singularity (Eye of the Void). */
  miniSingularity(x: number, y: number) {
    this.addZone({ kind: 'singularity', x, y, r: 50, dur: 1.6, dmg: 20 * this.w.stats().spellPower });
  }

  /** Fire a bolt spell; returns false if out of mana. */
  fireBolt(spell: SpellId): boolean {
    const def = SPELLS[spell];
    const pl = this.w.player;
    const cost = this.w.panicActive && PANIC.removeManaCosts ? 0 : def.manaCost;
    if (pl.mana < cost) return false;
    pl.mana -= cost;
    pl.castAnimT = 0.12;
    pl.castPose = 0;
    const rank = this.w.build.spellRank(spell);
    const base = spellDamage(def, rank);
    const ang = Math.atan2(pl.aimY, pl.aimX);
    const ox = pl.x + pl.aimX * 8;
    const oy = pl.y - 9 + pl.aimY * 6;
    const m = this.w.build.mods();
    const common = { speed: def.speed ?? 250, dmg: base, r: def.radius ?? 3, life: def.life ?? 1.2, element: def.element };
    switch (spell) {
      case 'magic_missile': {
        const n = 1 + Math.floor((rank - 1) / 2);
        for (let i = 0; i < n; i++) this.firePlayer(spell, ox, oy, ang + (n === 1 ? (Math.random() - 0.5) * 0.08 : (i - (n - 1) / 2) * 0.22), { ...common, homing: 3.2, texture: 'p_missile' });
        this.w.sfx('cast_arcane');
        break;
      }
      case 'arcane_barrage': {
        const n = Math.min(7, (def.count ?? 3) + Math.floor((rank - 1) / 2));
        const spread = ((def.spreadDeg ?? 30) * Math.PI) / 180;
        for (let i = 0; i < n; i++) this.firePlayer(spell, ox, oy, ang + (i - (n - 1) / 2) * (spread / (n - 1)), { ...common, homing: 3.6, texture: 'p_missile', hd: [8, 0.2] });
        this.w.sfx('crystal');
        break;
      }
      case 'holy_wave': {
        const n = rank >= 5 ? 3 : rank >= 3 ? 2 : 1;
        for (let i = 0; i < n; i++) this.firePlayer(spell, ox, oy, ang + (i - (n - 1) / 2) * 0.32, { ...common, pierce: def.pierce ?? 5, texture: 'p_missile', hd: [9, 0.32] });
        this.w.sfx('sword');
        break;
      }
      case 'hunter_arrow': {
        const n = rank >= 4 ? 2 : 1;
        for (let i = 0; i < n; i++) this.firePlayer(spell, ox, oy, ang + (n === 1 ? (Math.random() - 0.5) * 0.04 : (i - 0.5) * 0.12), { ...common, pierce: (def.pierce ?? 1) + Math.floor(rank / 3), texture: 'p_thorn', hd: [10, 0.21] });
        this.w.sfx('bow');
        break;
      }
      case 'soul_skull':
        this.firePlayer(spell, ox, oy, ang, { ...common, homing: 1.2 + rank * 0.1, explode: rank >= 3 ? 1 : 0, texture: 'p_dark', hd: [11, 0.24] });
        this.w.sfx('skull');
        break;
      case 'shadow_bolt':
        this.firePlayer(spell, ox, oy, ang, { ...common, homing: 1.6, texture: 'p_dark' });
        this.w.sfx('curse');
        break;
      case 'thorn_shot':
        this.firePlayer(spell, ox, oy, ang, { ...common, pierce: def.pierce ?? 1, texture: 'p_thorn' });
        this.w.sfx('arrow');
        break;
      case 'fireball': {
        const n = 1 + (m.fireSplit ?? 0);
        for (let i = 0; i < n; i++) {
          const a = ang + (n === 1 ? 0 : (i - (n - 1) / 2) * 0.2);
          this.firePlayer(spell, ox, oy, a, { ...common, explode: m.explode ?? 0, texture: 'p_fireball' });
        }
        this.w.sfx('cast_fire');
        break;
      }
      case 'ice_shards': {
        const n = def.count ?? 3;
        const spread = ((def.spreadDeg ?? 16) * Math.PI) / 180;
        for (let i = 0; i < n; i++) {
          const a = ang + (i - (n - 1) / 2) * (spread / (n - 1));
          this.firePlayer(spell, ox, oy, a, { ...common, pierce: def.pierce ?? 1, texture: 'p_ice' });
        }
        this.w.sfx('cast_frost');
        break;
      }
      case 'lightning_bolt':
        this.firePlayer(spell, ox, oy, ang + (Math.random() - 0.5) * 0.05, { ...common, chain: m.chain ?? 0, texture: 'p_bolt' });
        this.w.sfx('cast_lightning');
        break;
      default:
        return false;
    }
    return true;
  }

  /** Called every frame for held bolt slots. */
  updateBoltSlot(slot: Extract<SlotId, 'primary' | 'secondary'>, held: boolean, dt: number, fallback: SpellId): void {
    const pl = this.w.player;
    const spell = this.w.build.slots[slot];
    if (!spell) return;
    const def = SPELLS[spell];
    if (def.kind !== 'bolt') return;
    pl.boltTimers[slot] = Math.max(-0.05, pl.boltTimers[slot] - dt);
    if (!held || pl.boltTimers[slot] > 0) return;
    const st = this.w.stats();
    let use: SpellId = spell;
    if (!this.fireBolt(spell)) {
      if (slot === 'primary' && spell !== fallback) {
        use = fallback;
        this.fireBolt(fallback);
      } else {
        pl.boltTimers[slot] = 0.2;
        return;
      }
    }
    pl.boltTimers[slot] += 1 / ((SPELLS[use].rate ?? 3) * st.castSpeed);
  }

  // ───────── update ─────────
  update(dt: number): void {
    const pl = this.w.player;
    this.healBudget = Math.min(10, this.healBudget + dt * 8);
    this.updatePortals(dt);
    this.updateFusionFx(dt);
    for (const p of this.projs) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.homing > 0) {
        const target = p.owner === 'player' ? this.enemies.nearest(p.x, p.y, 110) : pl.alive ? pl : null;
        if (target) {
          const want = Math.atan2(target.y - (p.owner === 'player' ? 6 : 0) - p.y, target.x - p.x);
          const cur = Math.atan2(p.vy, p.vx);
          let d = want - cur;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          const turn = Math.max(-p.homing * dt, Math.min(p.homing * dt, d));
          const sp = Math.hypot(p.vx, p.vy);
          p.vx = Math.cos(cur + turn) * sp;
          p.vy = Math.sin(cur + turn) * sp;
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0 || p.x < -20 || p.x > W + 20 || p.y < -30 || p.y > H + 20) {
        this.kill(p);
        continue;
      }
      if (p.owner === 'player') {
        // Trails.
        p.trail -= dt;
        if (p.trail <= 0) {
          p.trail = 0.03;
          const col = p.spell === 'fireball' ? 0xff8a1c : p.spell === 'lightning_bolt' ? 0x9fe8ff : p.spell === 'ice_shards' ? 0xaaf0ff : 0xc98bff;
          this.w.fx.spawn(p.x, p.y, -p.vx * 0.05, -p.vy * 0.05, col, 0.22, p.spell === 'fireball' ? 1.5 : 1, 4);
        }
        if (this.w.hitBarrel(p.x, p.y, p.r)) {
          this.kill(p);
          continue;
        }
        const cands = this.enemies.inCircle(p.x, p.y + 6, p.r, this.hitBuf);
        let consumed = false;
        for (const e of cands) {
          if (p.hits.includes(e.id) || (e.def.id === 'illusion' && false)) continue;
          p.hits.push(e.id);
          const kl = Math.hypot(p.vx, p.vy) || 1;
          const kb = p.spell === 'fireball' ? 70 : 35;
          this.hit(e, p.dmg, p.element, p.spell, (p.vx / kl) * kb, (p.vy / kl) * kb, true, p.x - p.vx * 0.05, p.y - p.vy * 0.05);
          if (p.chain > 0 && !p.shrapnel) this.chain(e, p.dmg, p.chain, p.spell);
          const ph = this.w.build.mod('poisonHits');
          if (ph && e.active) {
            e.poisonDps = Math.max(e.poisonDps, 4 * ph * this.w.stats().spellPower);
            e.poisonT = 3;
          }
          if (p.pierce <= 0) {
            consumed = true;
            break;
          }
          p.pierce--;
        }
        if (consumed) {
          this.w.fx.burst(p.x, p.y, ELEMENT_COLORS[p.element], 5, 50, 0.25);
          this.kill(p);
          continue;
        }
        p.sprite.setPosition(Math.round(p.x), Math.round(p.y));
        if (p.hdRow >= 0) this.orient(p);
        else p.sprite.setRotation(Math.atan2(p.vy, p.vx));
      } else {
        // Enemy projectile vs player.
        const dx = pl.x - p.x;
        const dy = pl.y - 7 - p.y;
        const d = Math.hypot(dx, dy);
        if (d < p.minDist) p.minDist = d;
        if (pl.alive && d < pl.radius + p.r) {
          if (this.w.damagePlayer(p.dmg, p.x, p.y, { curse: p.curse })) {
            p.grazed = true;
            this.kill(p);
            continue;
          }
        }
        // Co-op: shots hit the other heroes too.
        const others = this.w.otherHeroes?.();
        if (others?.length) {
          let hit = false;
          for (const h of others) {
            if (!h.alive || Math.hypot(h.x - p.x, h.y - 7 - p.y) >= h.radius + p.r) continue;
            if (this.w.hurtHero!(h, p.dmg, p.x, p.y)) {
              hit = true;
              break;
            }
          }
          if (hit) {
            this.kill(p);
            continue;
          }
        }
        if (p.spin) p.sprite.rotation += p.spin * dt;
        else if (p.ehd >= 0) this.orientEnemy(p);
        else if (p.hdRow >= 0) this.orient(p);
        else p.sprite.setRotation(Math.atan2(p.vy, p.vx));
        p.sprite.setPosition(Math.round(p.x), Math.round(p.y));
      }
    }

    // Static Field aura.
    const sf = this.w.build.mod('staticField');
    if (sf && pl.alive) {
      this.staticT -= dt;
      if (this.staticT <= 0) {
        this.staticT = 1.1;
        const targets = this.enemies.inCircle(pl.x, pl.y, 72, []).filter((e) => !e.pile).slice(0, 1 + sf);
        for (const e of targets) {
          this.w.fx.lightning(pl.x, pl.y - 10, e.x, e.y - 6, 0xfff07a, 0.12, 1);
          this.hit(e, 6 + 4 * sf, 'lightning', null);
        }
        if (targets.length) this.w.sfx('zap');
      }
    }

    this.updateZones(dt);
  }

  private updateZones(dt: number) {
    const pl = this.w.player;
    const g = this.w.telegraph();
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t += dt;
      const f = Math.min(1, z.t / z.dur);
      switch (z.kind) {
        case 'smash':
        case 'leap':
        case 'curse_zone': {
          // Enemy telegraph: red (or magenta) circle that fills as it nears impact.
          const col = z.kind === 'curse_zone' ? 0xff3ad8 : 0xff3040;
          g.fillStyle(col, 0.1 + f * 0.25);
          g.fillEllipse(z.x, z.y, z.r * 2, z.r * 1.6);
          g.lineStyle(1, col, 0.5 + f * 0.5);
          g.strokeEllipse(z.x, z.y, z.r * 2, z.r * 1.6);
          g.fillStyle(col, 0.35);
          g.fillEllipse(z.x, z.y, z.r * 2 * f, z.r * 1.6 * f);
          if (z.t >= z.dur && !z.done) {
            z.done = true;
            const owner = this.enemies.list[z.owner];
            const ownerAlive = z.owner < 0 || (owner && owner.active && owner.frozenT <= 0) || z.kind !== 'smash';
            if (ownerAlive) {
              const dx = (pl.x - z.x) / z.r;
              const dy = (pl.y - z.y) / (z.r * 0.8);
              const inside = dx * dx + dy * dy <= 1;
              // Co-op: everyone standing in it gets hit (the host is handled right below).
              this.forOthers((o) => {
                const ox = (o.x - z.x) / z.r;
                const oy = (o.y - z.y) / (z.r * 0.8);
                if (ox * ox + oy * oy <= 1) this.w.damagePlayer(z.dmg, z.x, z.y, { curse: z.kind === 'curse_zone' });
              });
              if (inside) this.w.damagePlayer(z.dmg, z.x, z.y, { curse: z.kind === 'curse_zone' });
              else if (dx * dx + dy * dy <= 1.8 && pl.alive) {
                this.w.addPanic(PANIC.fill.meleeNearMiss);
                this.w.fx.text(pl.x, pl.y - 22, 'CLOSE!', '#ff9af0');
              }
              const col2 = z.kind === 'curse_zone' ? 0xff5ad8 : 0xc7851c;
              this.w.fx.burst(z.x, z.y, col2, z.kind === 'leap' ? 40 : 18, z.r * 3, 0.45, z.kind === 'leap' ? 2 : 1);
              this.w.fx.shake(z.kind === 'leap' ? 6 : z.kind === 'smash' ? 3 : 1.5);
              this.w.sfx(z.kind === 'curse_zone' ? 'curse' : 'smash');
              if (z.kind === 'leap' && z.a > 0) {
                for (let k = 0; k < z.a; k++) this.enemyShot(z.x, z.y - 4, (k / z.a) * Math.PI * 2, 95, 12, 'p_bullet');
              }
            }
          }
          if (z.done) this.zones.splice(i, 1);
          continue;
        }
        case 'spawn': {
          const burrow = z.a === 1;
          const col = burrow ? 0x8a5a2e : z.a === 3 ? 0x7aff8a : z.a === 2 ? 0xe8fbff : 0xb05aff;
          const painted = this.paintSpawn(z, f);
          if (painted) {
            // Painted marker grows in; a few particles keep it alive.
            if (Math.random() < dt * (burrow ? 30 : 20)) this.w.fx.spawn(z.x + (Math.random() - 0.5) * 16, z.y - 2, (Math.random() - 0.5) * (burrow ? 40 : 10), burrow ? -40 - Math.random() * 30 : -18, burrow ? col : 0xffffff, 0.4, 1, 1, burrow ? 160 : 0);
          } else if (z.a === 3) {
            g.lineStyle(2, 0x7aff8a, 0.4 + f * 0.6);
            g.strokeEllipse(z.x, z.y, 10 + f * 12, 6 + f * 8);
            if (Math.random() < dt * 25) this.w.fx.spawn(z.x + (Math.random() - 0.5) * 14, z.y, 0, -25, 0x7aff8a, 0.4);
          } else if (z.a === 2) {
            g.lineStyle(1, 0xe8fbff, 0.3 + f * 0.7);
            g.strokeEllipse(z.x, z.y - 6, 4 + f * 10, 14 + f * 6);
            if (Math.random() < dt * 30) this.w.fx.spawn(z.x + (Math.random() - 0.5) * 10, z.y - 6 + (Math.random() - 0.5) * 16, 0, 0, 0xffffff, 0.25);
          } else if (burrow) {
            g.fillStyle(0x2a1a14, 0.4 + f * 0.4);
            g.fillEllipse(z.x, z.y, 10 + f * 10, 5 + f * 5);
            if (Math.random() < dt * 30) this.w.fx.spawn(z.x + (Math.random() - 0.5) * 12, z.y, (Math.random() - 0.5) * 40, -40 - Math.random() * 30, col, 0.4, 1, 1, 160);
          } else {
            g.lineStyle(2, col, 0.4 + f * 0.6);
            g.strokeEllipse(z.x, z.y - 6, 6 + f * 14, 10 + f * 18);
            g.fillStyle(0x140c1c, 0.6);
            g.fillEllipse(z.x, z.y - 6, 3 + f * 10, 6 + f * 14);
            if (Math.random() < dt * 25) this.w.fx.spawn(z.x + (Math.random() - 0.5) * 16, z.y - 6 + (Math.random() - 0.5) * 20, 0, -10, 0xd890ff, 0.35);
          }
          if (z.t >= z.dur && !z.done && z.spawn) {
            z.done = true;
            const e = this.enemies.spawn(z.spawn.enemy, z.x, z.y, { elite: z.spawn.elite, required: z.spawn.required, hpScale: z.spawn.hpScale, champion: z.spawn.champion });
            e.inside = true;
            this.w.fx.burst(z.x, z.y - 4, col, 10, 60, 0.35);
          }
          if (z.done) {
            if (z.sprite) this.fadePortal(z.sprite);
            z.sprite = undefined;
            this.zones.splice(i, 1);
          }
          continue;
        }
        case 'flame_wall': {
          z.tick -= dt;
          const pts = z.points!;
          for (const pt of pts) {
            if (Math.random() < dt * 22) this.w.fx.spawn(pt.x + (Math.random() - 0.5) * 6, pt.y, (Math.random() - 0.5) * 8, -30 - Math.random() * 30, Math.random() < 0.3 ? 0xffd060 : 0xff6a1c, 0.45, 1.5, 1);
          }
          g.fillStyle(0xff6a1c, 0.18 * (1 - f * 0.5));
          for (const pt of pts) g.fillEllipse(pt.x, pt.y, z.r * 1.6, z.r);
          if (z.tick <= 0) {
            z.tick = 0.2;
            const hitSet = new Set<number>();
            for (const pt of pts) {
              for (const e of this.enemies.inCircle(pt.x, pt.y, z.r, this.hitBuf)) {
                if (hitSet.has(e.id)) continue;
                hitSet.add(e.id);
                this.hit(e, z.dmg * 0.2, 'fire', 'flame_wall', 0, 0);
                if (e.active) {
                  e.burnDps = Math.max(e.burnDps, z.dmg * 0.15);
                  e.burnT = Math.max(e.burnT, 1.5);
                }
              }
            }
          }
          break;
        }
        case 'flamethrower': {
          z.x = pl.x;
          z.y = pl.y - 8;
          const ang = Math.atan2(pl.aimY, pl.aimX);
          this.w.fx.cone(z.x + pl.aimX * 6, z.y + pl.aimY * 6, ang, z.a, Math.random() < 0.4 ? 0xffd060 : 0xff6a1c, 6, z.r * 2.2, 0.38, 1.5);
          z.tick -= dt;
          if (z.tick <= 0) {
            z.tick = 0.1;
            for (const e of this.enemies.inCircle(z.x, z.y + 8, z.r, this.hitBuf).slice()) {
              const ea = Math.atan2(e.y - 6 - z.y, e.x - z.x);
              let d = ea - ang;
              while (d > Math.PI) d -= Math.PI * 2;
              while (d < -Math.PI) d += Math.PI * 2;
              if (Math.abs(d) <= z.a / 2 + 0.12) this.hit(e, z.dmg * 0.1, 'fire', 'flamethrower', pl.aimX * 12, pl.aimY * 12);
            }
            this.w.sfx('burn');
          }
          break;
        }
        case 'blizzard': {
          g.fillStyle(0xc8f6ff, 0.08 + Math.sin(z.t * 6) * 0.02);
          g.fillEllipse(z.x, z.y, z.r * 2, z.r * 1.6);
          g.lineStyle(1, 0xc8f6ff, 0.35);
          g.strokeEllipse(z.x, z.y, z.r * 2, z.r * 1.6);
          for (let k = 0; k < 3; k++) {
            const a = Math.random() * Math.PI * 2;
            const rr = Math.sqrt(Math.random()) * z.r;
            this.w.fx.spawn(z.x + Math.cos(a) * rr - 10, z.y + Math.sin(a) * rr * 0.8 - 20, 40, 60, Math.random() < 0.5 ? 0xffffff : 0xaaf0ff, 0.35, 1, 0);
          }
          z.tick -= dt;
          if (z.tick <= 0) {
            z.tick = 0.25;
            for (const e of this.enemies.inCircle(z.x, z.y, z.r * 0.9, this.hitBuf).slice()) this.hit(e, z.dmg * 0.25, 'frost', 'blizzard');
          }
          break;
        }
        case 'ball': {
          z.x += z.a * dt;
          z.y += z.b * dt;
          if (z.x < WX || z.x > W - WX) z.a *= -1;
          if (z.y < WT || z.y > H - WB) z.b *= -1;
          if (!z.sprite) z.sprite = this.w.phaser.add.image(z.x, z.y, 'p_ball').setBlendMode(Phaser.BlendModes.ADD).setDepth(4000);
          z.sprite.setPosition(z.x, z.y).setScale(1.3 + Math.sin(z.t * 20) * 0.25);
          if (Math.random() < dt * 30) this.w.fx.spawn(z.x, z.y, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, 0x9fe8ff, 0.2);
          z.tick -= dt;
          if (z.tick <= 0) {
            z.tick = 0.22;
            const targets = this.enemies.inCircle(z.x, z.y + 6, z.r, []).filter((e) => !e.pile);
            targets.sort((p1, p2) => Math.hypot(p1.x - z.x, p1.y - z.y) - Math.hypot(p2.x - z.x, p2.y - z.y));
            const count = SPELLS.ball_lightning.count ?? 2;
            for (const e of targets.slice(0, count)) {
              this.w.fx.lightning(z.x, z.y, e.x, e.y - 6, 0x9fe8ff, 0.12, 2);
              this.hit(e, z.dmg, 'lightning', 'ball_lightning');
              const ch = this.w.build.mod('chain');
              if (ch && e.active) this.chain(e, z.dmg, Math.ceil(ch / 2), 'ball_lightning');
            }
            if (targets.length) this.w.sfx('zap');
          }
          break;
        }
        case 'thunderstorm': {
          // a=0 thunderstorm (lightning strikes), a=1 meteor shower (telegraphed meteors).
          z.tick -= dt;
          if (z.tick <= 0) {
            z.tick = z.b;
            const targets = this.enemies.list.filter((e) => e.active && !e.pile && e.state !== 'intro' && e.inside);
            const tgt = targets.length ? targets[Math.floor(Math.random() * targets.length)] : null;
            const tx = tgt ? tgt.x + (Math.random() - 0.5) * 10 : 40 + Math.random() * (W - 80);
            const ty = tgt ? tgt.y : 40 + Math.random() * (H - 80);
            if (z.a === 0) {
              this.w.fx.lightning(tx + (Math.random() - 0.5) * 30, -10, tx, ty - 4, 0xfffa9a, 0.18, 3);
              this.w.fx.burst(tx, ty, 0xfffa9a, 8, 70, 0.3);
              this.w.spellFx.blast('lightning', tx, ty, z.r * 1.3, { burst: 0.3, hold: 0.1 });
              for (const e of this.enemies.inCircle(tx, ty, z.r, this.hitBuf).slice()) {
                this.hit(e, z.dmg, 'lightning', 'thunderstorm');
                const ch = this.w.build.mod('chain');
                if (ch && e.active) this.chain(e, z.dmg * 0.6, ch, 'thunderstorm');
              }
              this.w.sfx('thunder');
              this.w.fx.shake(1.5);
            } else {
              this.addZone({ kind: 'meteor', x: tx, y: ty, r: z.r, dur: 0.7, dmg: z.dmg });
            }
          }
          if (z.a === 0 && Math.random() < 0.05) this.w.fx.flash(0xfffa9a, 0.1, 60);
          break;
        }
        case 'meteor': {
          g.lineStyle(1, 0xff8a1c, 0.5 + f * 0.5);
          g.strokeEllipse(z.x, z.y, z.r * 2, z.r * 1.6);
          g.fillStyle(0xff6a1c, 0.12 + f * 0.2);
          g.fillEllipse(z.x, z.y, z.r * 2 * f, z.r * 1.6 * f);
          if (!z.sprite) z.sprite = this.w.phaser.add.image(z.x, z.y, 'meteor').setDepth(7000);
          z.sprite.setPosition(z.x + (1 - f) * 60, z.y - (1 - f) * 200);
          this.w.fx.spawn(z.sprite.x, z.sprite.y, 20, -40, 0xff8a1c, 0.3, 1.5);
          if (z.t >= z.dur && !z.done) {
            z.done = true;
            this.w.fx.burst(z.x, z.y, 0xff8a1c, 26, 140, 0.5, 2);
            this.w.fx.burst(z.x, z.y, 0xffd060, 12, 80, 0.4);
            this.w.spellFx.blast('fire', z.x, z.y, z.r * 1.2, { hold: 0.5 });
            this.w.fx.shake(3);
            this.w.sfx('explosion');
            for (const e of this.enemies.inCircle(z.x, z.y, z.r, this.hitBuf).slice()) {
              const dx = e.x - z.x;
              const dy = e.y - z.y;
              const d = Math.hypot(dx, dy) || 1;
              this.hit(e, z.dmg, 'fire', 'meteor_shower', (dx / d) * 140, (dy / d) * 140);
              if (e.active && this.w.build.mod('burn')) {
                e.burnDps = Math.max(e.burnDps, z.dmg * 0.1);
                e.burnT = 3;
              }
            }
          }
          break;
        }
        case 'hex':
          g.lineStyle(2, 0x9a4aff, 1 - f);
          g.strokeEllipse(z.x, z.y, z.r * 2 * (0.6 + f * 0.4), z.r * 1.6 * (0.6 + f * 0.4));
          if (z.t < dt * 1.5) this.w.fx.burst(z.x, z.y - 4, 0xb05aff, 24, z.r * 2, 0.5);
          break;
        case 'poison_cloud': {
          g.fillStyle(0x7ad040, 0.12 + Math.sin(z.t * 5) * 0.03);
          g.fillEllipse(z.x, z.y, z.r * 2, z.r * 1.6);
          for (let k = 0; k < 2; k++) {
            const a = Math.random() * Math.PI * 2;
            const rr = Math.sqrt(Math.random()) * z.r;
            this.w.fx.spawn(z.x + Math.cos(a) * rr, z.y + Math.sin(a) * rr * 0.8, 0, -8, Math.random() < 0.5 ? 0x7ad040 : 0xb0ff60, 0.6, 2, 0);
          }
          z.tick -= dt;
          if (z.tick <= 0) {
            z.tick = 0.33;
            for (const e of this.enemies.inCircle(z.x, z.y, z.r * 0.9, this.hitBuf)) {
              e.poisonDps = Math.max(e.poisonDps, z.dmg * this.scale(1, 'dark'));
              e.poisonT = Math.max(e.poisonT, 1.2);
            }
          }
          break;
        }
        case 'entangle':
          g.lineStyle(2, 0x6cd040, 0.5 * (1 - f) + 0.2);
          for (let k = 0; k < 7; k++) {
            const a = (k / 7) * Math.PI * 2 + z.t;
            g.lineBetween(z.x + Math.cos(a) * z.r * 0.3, z.y + Math.sin(a) * z.r * 0.25, z.x + Math.cos(a) * z.r * 0.95, z.y + Math.sin(a) * z.r * 0.75);
          }
          if (Math.random() < dt * 20) this.w.fx.spawn(z.x + (Math.random() - 0.5) * z.r * 1.6, z.y + (Math.random() - 0.5) * z.r, 0, -14, 0x8ae050, 0.4);
          break;
        case 'wrath':
          if (z.t >= z.dur && !z.done) {
            z.done = true;
            const e = this.enemies.list[z.owner];
            const tx = e && e.active ? e.x : z.x;
            const ty = e && e.active ? e.y : z.y;
            this.w.fx.burst(tx, ty, 0x6cd040, 14, 90, 0.45, 1.5);
            this.w.fx.cone(tx, ty, -Math.PI / 2, 0.7, 0x8ae050, 10, 120, 0.4, 1.5);
            for (const o of this.enemies.inCircle(tx, ty, z.r, this.hitBuf).slice()) {
              this.hit(o, z.dmg, 'nature', 'wrath_of_nature');
              if (o.active) o.rootT = Math.max(o.rootT, 3);
            }
          }
          break;
        case 'orb': {
          z.x += z.a * dt;
          z.y += z.b * dt;
          if (!z.sprite) z.sprite = this.w.phaser.add.image(z.x, z.y, 'p_ball').setBlendMode(Phaser.BlendModes.ADD).setDepth(4000).setTint(0xff7ad8);
          z.sprite.setPosition(z.x, z.y).setScale(2.4 + Math.sin(z.t * 18) * 0.3);
          this.w.fx.spawn(z.x + (Math.random() - 0.5) * 10, z.y + (Math.random() - 0.5) * 10, 0, 0, 0xff7ad8, 0.3, 1.5);
          z.tick -= dt;
          if (z.tick <= 0) {
            z.tick = 0.15;
            for (const e of this.enemies.inCircle(z.x, z.y + 6, z.r, this.hitBuf).slice()) this.hit(e, z.dmg * 0.3, 'arcane', 'arcane_orb');
          }
          if (z.t >= z.dur) this.unstable(z.x, z.y, 'arcane_orb');
          break;
        }
        case 'vortex':
        case 'singularity': {
          const sing = z.kind === 'singularity';
          const pull = sing ? 260 : 150;
          g.lineStyle(2, sing ? 0xff7ad8 : 0xd890ff, 0.5);
          for (let k = 0; k < 3; k++) {
            const rr = z.r * (((z.t * 0.8 + k / 3) % 1));
            g.strokeEllipse(z.x, z.y, rr * 2, rr * 1.6);
          }
          g.fillStyle(0x140c1c, sing ? 0.8 : 0.5);
          g.fillCircle(z.x, z.y - 4, sing ? 9 : 5);
          for (let k = 0; k < (sing ? 4 : 2); k++) {
            const a = Math.random() * Math.PI * 2;
            const rr = z.r * (0.6 + Math.random() * 0.4);
            this.w.fx.spawn(z.x + Math.cos(a) * rr, z.y + Math.sin(a) * rr * 0.8, -Math.cos(a) * rr * 1.5, -Math.sin(a) * rr * 1.2, sing ? 0xff7ad8 : 0xd890ff, 0.5, 1, 0);
          }
          for (const e of this.enemies.inCircle(z.x, z.y, z.r, this.hitBuf)) {
            if (e.def.boss) continue;
            const dx = z.x - e.x;
            const dy = z.y - e.y;
            const d = Math.hypot(dx, dy) || 1;
            e.kx += (dx / d) * pull * dt * 6 / e.def.mass;
            e.ky += (dy / d) * pull * dt * 6 / e.def.mass;
          }
          z.tick -= dt;
          if (z.tick <= 0) {
            z.tick = 0.25;
            for (const e of this.enemies.inCircle(z.x, z.y, z.r * 0.5, this.hitBuf).slice()) this.hit(e, z.dmg * 0.25, 'arcane', sing ? 'arcane_singularity' : 'gravity_vortex');
          }
          if (z.t >= z.dur) {
            if (sing) {
              this.w.fx.burst(z.x, z.y, 0xff7ad8, 60, 240, 0.7, 2);
              this.w.fx.flash(0xff7ad8, 0.4, 200);
              this.w.fx.shake(6);
              this.w.sfx('explosion');
              for (const e of this.enemies.inCircle(z.x, z.y, z.r * 0.7, this.hitBuf).slice()) {
                const dx = e.x - z.x;
                const dy = e.y - z.y;
                const d = Math.hypot(dx, dy) || 1;
                this.hit(e, z.dmg * 2, 'arcane', 'arcane_singularity', (dx / d) * 200, (dy / d) * 200);
              }
            } else this.unstable(z.x, z.y, 'gravity_vortex');
          }
          break;
        }
        case 'fire_ground': {
          // Burning ground left by dragons: always visible, hurts while you stand in it.
          g.fillStyle(0xff5a10, 0.18 * (1 - f * 0.6));
          g.fillEllipse(z.x, z.y, z.r * 2, z.r * 1.4);
          if (Math.random() < dt * 14) this.w.fx.spawn(z.x + (Math.random() - 0.5) * z.r * 1.6, z.y + (Math.random() - 0.5) * z.r, 0, -26, Math.random() < 0.4 ? 0xffd060 : 0xff6a1c, 0.45, 1.5);
          z.tick -= dt;
          if (z.tick <= 0) {
            z.tick = 0.5;
            this.forAll((o) => {
              const dx = (o.x - z.x) / z.r;
              const dy = (o.y - z.y) / (z.r * 0.7);
              if (dx * dx + dy * dy <= 1) this.w.damagePlayer(z.dmg, z.x, z.y);
            });
          }
          break;
        }
        case 'beam': {
          // Void beam: thin telegraph line, then a damaging beam for the last 0.35s.
          const ang = z.angle ?? 0;
          const live = z.t > z.dur - 0.35;
          const len = 600;
          const x2 = z.x + Math.cos(ang) * len;
          const y2 = z.y + Math.sin(ang) * len;
          if (!live) {
            g.lineStyle(1, 0xff5ad8, 0.3 + f * 0.7);
            g.lineBetween(z.x, z.y, x2, y2);
          } else {
            g.lineStyle(z.r * 2, 0xb05aff, 0.8);
            g.lineBetween(z.x, z.y, x2, y2);
            g.lineStyle(3, 0xffffff, 0.9);
            g.lineBetween(z.x, z.y, x2, y2);
            if (!z.done) {
              this.forOthers((o) => {
                const ox = o.x - z.x;
                const oy = o.y - 7 - z.y;
                const al = ox * Math.cos(ang) + oy * Math.sin(ang);
                if (al > 0 && Math.abs(-ox * Math.sin(ang) + oy * Math.cos(ang)) < z.r + o.radius) this.w.damagePlayer(z.dmg, z.x, z.y);
              });
              const px = pl.x - z.x;
              const py = pl.y - 7 - z.y;
              const along = px * Math.cos(ang) + py * Math.sin(ang);
              const across = Math.abs(-px * Math.sin(ang) + py * Math.cos(ang));
              if (along > 0 && across < z.r + pl.radius) {
                if (this.w.damagePlayer(z.dmg, z.x, z.y)) z.done = true;
              } else if (along > 0 && across < z.r + 18 && !z.b) {
                z.b = 1;
                this.w.addPanic(PANIC.fill.nearMiss);
              }
            }
          }
          break;
        }
        case 'cone':
          drawCone(g, z.x, z.y, z.angle ?? 0, z.a, z.r, 0xff8a1c, 0.2 * (1 - f));
          void inCone;
          break;
        case 'shock':
          break;
      }
      if (z.t >= z.dur) {
        z.sprite?.destroy();
        this.zones.splice(i, 1);
      }
    }
  }

  private unstable(x: number, y: number, spell: SpellId) {
    const u = this.w.build.mod('unstable');
    if (!u) return;
    this.w.fx.burst(x, y, 0xff7ad8, 30, 140, 0.5, 1.5);
    this.w.fx.ring(x, y, 40, 0xff7ad8, 0.3);
    this.w.spellFx.blast('arcane', x, y, 40);
    this.w.sfx('explosion');
    for (const e of this.enemies.inCircle(x, y, 44, this.hitBuf).slice()) this.hit(e, 40 * u, 'arcane', spell);
  }

  /** Dragon breath (Heart of the Dragon). */
  dragonBreath() {
    const pl = this.w.player;
    this.w.sfx('breath');
    const ang = Math.atan2(pl.aimY, pl.aimX);
    const z = this.addZone({ kind: 'cone', x: pl.x, y: pl.y - 8, r: 80, dur: 0.5, a: 0.45, angle: ang });
    void z;
    this.w.fx.cone(pl.x, pl.y - 10, ang, 0.9, 0xff8a1c, 40, 180, 0.45, 2);
    for (const e of this.enemies.inCircle(pl.x, pl.y, 80, this.hitBuf).slice()) {
      if (inCone(e.x, e.y, pl.x, pl.y - 8, ang, 0.5, 86)) {
        this.hit(e, 30, 'fire', null);
        if (e.active) {
          e.burnDps = Math.max(e.burnDps, 8);
          e.burnT = 3;
        }
      }
    }
    this.w.sfx('cast_fire');
  }

  /** Robe of Eternal Frost pulse. */
  frostPulse() {
    const pl = this.w.player;
    this.w.fx.ring(pl.x, pl.y - 4, 60, 0xaaf0ff, 0.35);
    for (const e of this.enemies.inCircle(pl.x, pl.y, 60, this.hitBuf).slice()) {
      this.hit(e, 10, 'frost', null, 0, 0, false);
      if (e.active) this.enemies.freeze(e, 1.2);
    }
    this.w.sfx('freeze');
  }

  /** Thorns: burst when the player is struck. */
  thornBurst(rank: number) {
    const pl = this.w.player;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      this.firePlayer('thorn_shot', pl.x, pl.y - 8, a, { speed: 200, dmg: 20 * rank, r: 3, life: 0.4, texture: 'p_thorn', element: 'nature' });
    }
  }

  /** Storm Step: shock around a point. */
  shockAt(x: number, y: number, dmg: number) {
    this.w.fx.ring(x, y - 4, 30, 0x9fe8ff, 0.2);
    for (let k = 0; k < 4; k++) {
      const a = Math.random() * Math.PI * 2;
      this.w.fx.lightning(x, y - 6, x + Math.cos(a) * 28, y - 6 + Math.sin(a) * 22, 0x9fe8ff, 0.12, 1);
    }
    for (const e of this.enemies.inCircle(x, y, 30, this.hitBuf).slice()) this.hit(e, dmg, 'lightning', null);
    this.w.sfx('zap');
  }

  curseDuration(): number {
    return CURSE.duration;
  }
}
