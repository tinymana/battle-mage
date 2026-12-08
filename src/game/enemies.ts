import { applyHd, dir8, HD_META, Pose } from '../art/hd';
/**
 * Enemy pool, AI behaviours, status effects, separation and damage.
 * Hundreds of enemies: sprites are pooled, collisions use a spatial hash and
 * the per-enemy update is allocation-free.
 */
import Phaser from 'phaser';
import { ARENA, PANIC } from '../config/balance';
import { ENEMIES, type EliteMod } from '../config/enemies';
import type { Element, EnemyId } from '../config/types';
import { SpatialHash } from '../core/spatialHash';
import { updateBoss } from './bosses';
import { behave2 } from './behaviors2';
import { updateBoss2 } from './bosses2';
import type { Combat } from './combat';
import type { Enemy } from './types';
import type { World } from './world';

const MARGIN = 90;
const W = ARENA.width;
const H = ARENA.height;
const WX = ARENA.wallX;
const WT = ARENA.wallTop;
const WB = ARENA.wallBottom;
const MAX_ENEMY_RADIUS = 18;

export interface SpawnOpts {
  elite?: EliteMod | null;
  required?: boolean;
  hpScale?: number;
  dmgMult?: number;
  speedMult?: number;
  rate?: number;
  champion?: boolean;
  ownerId?: number;
  /** Skip the wave HP multiplier (already applied by the caller). */
  rawHp?: boolean;
}

/** States where an enemy is just getting around: it faces where it walks. Anything else faces the wizard. */
const ROAM = new Set(['move', 'stalk', 'circle', 'advance', 'drift', 'idle', 'recover', 'float']);

export class EnemySystem {
  readonly list: Enemy[] = [];
  readonly hash = new SpatialHash(-MARGIN, -MARGIN, W + MARGIN * 2, H + MARGIN * 2, 24, 1024);
  combat!: Combat;
  private scratch: number[] = [];
  private scratch2: number[] = [];
  activeCount = 0;
  requiredAlive = 0;
  boss: Enemy | null = null;
  /** Per-kind counters for the bestiary. */
  seen = new Set<EnemyId>();
  /** Recent deaths, for necromancers to raise. */
  corpses: { x: number; y: number; t: number }[] = [];
  clock = 0;

  constructor(private w: World) {}

  private create(): Enemy {
    const scene = this.w.phaser;
    const shadow = scene.add.image(0, 0, 'shadow').setVisible(false).setDepth(1);
    const sprite = scene.add.sprite(0, 0, 'goblin').setVisible(false).setOrigin(0.5, 0.92);
    const e: Enemy = {
      id: this.list.length, active: false, def: ENEMIES.goblin, skin: '', x: 0, y: 0, vx: 0, vy: 0, kx: 0, ky: 0,
      radius: 6, hp: 1, maxHp: 1, speed: 0, scale: 1, sprite, shadow, facing: 1, state: 'move', stateT: 0,
      timer: 0, timer2: 0, timer3: 0, attackCd: 0, tx: 0, ty: 0, mark: null, markT: 0, fuseT: 0, burnDps: 0, burnT: 0, chill: 0, chillT: 0,
      frozenT: 0, flashT: 0, elite: null, reassembled: false, pile: false, required: true, spawnT: 0,
      airborne: 0, invuln: false, phase: 1, animT: 0, jitter: 0, ownerId: -1, inside: false, dmgMult: 1, age: 0, count: 0, sx: 0, sy: 0,
      poisonDps: 0, poisonT: 0, hexT: 0, rootT: 0, rate: 1, champion: false, squad: -1, lastHitT: 99, faceA: 0, cloaked: false,
    };
    this.list.push(e);
    return e;
  }

  spawn(id: EnemyId, x: number, y: number, opts: SpawnOpts = {}): Enemy {
    let e = this.list.find((en) => !en.active);
    if (!e) e = this.create();
    const def = ENEMIES[id];
    const params = this.w.waveParams();
    const elite = opts.elite ?? (opts.champion ? { id: 'hulking' as const, name: 'Champion', hpMult: 3.5, speedMult: 1.1, scale: 1.3, tint: 0xffd060 } : null);
    const hp = def.hp * (opts.hpScale ?? 1) * (elite?.hpMult ?? 1) * (opts.rawHp ? 1 : params.hpMult);
    Object.assign(e, {
      active: true, def, skin: this.w.skinFor(id) ?? '', x, y, vx: 0, vy: 0, kx: 0, ky: 0,
      radius: def.radius * (elite?.scale ?? 1), hp, maxHp: hp,
      speed: def.speed * (elite?.speedMult ?? 1) * (0.9 + this.w.rng.ai.next() * 0.2) * (opts.speedMult ?? params.speedMult),
      scale: elite?.scale ?? 1, facing: x < W / 2 ? 1 : -1, state: def.boss ? 'intro' : 'move', stateT: 0,
      timer: this.w.rng.ai.range(0.5, 2), timer2: this.w.rng.ai.range(2, 5), timer3: 0, attackCd: 0.5,
      tx: 0, ty: 0, burnDps: 0, burnT: 0, chill: 0, chillT: 0, frozenT: 0, flashT: 0, elite,
      reassembled: false, pile: false, required: opts.required ?? !def.summon, spawnT: 0.25, airborne: 0,
      invuln: false, phase: 1, animT: this.w.rng.ai.next(), jitter: this.w.rng.ai.range(-1, 1),
      ownerId: opts.ownerId ?? -1, inside: x > WX && x < W - WX && y > WT && y < H - WB,
      dmgMult: opts.dmgMult ?? params.damageMult, age: 0, count: 0, sx: x, sy: y,
      poisonDps: 0, poisonT: 0, hexT: 0, rootT: 0, rate: opts.rate ?? params.attackRate, champion: !!opts.champion,
      squad: -1, lastHitT: 99, faceA: 0, cloaked: false,
    } satisfies Partial<Enemy>);
    if (def.flying) e.inside = true;
    e.sprite.setTexture(def.sprite, 0).setVisible(true).setAlpha(1).setScale(e.scale).clearTint();
    e.sprite.setOrigin(0.5, 0.92);
    if (elite) e.sprite.setTint(elite.tint);
    const shadowScale = Math.max(0.6, (e.radius * 2) / 12);
    e.shadow.setVisible(true).setScale(shadowScale, shadowScale * 0.8).setAlpha(0.45);
    if (def.boss) {
      this.boss = e;
      e.invuln = true;
    }
    if (e.required) this.requiredAlive++;
    this.seen.add(id);
    this.activeCount++;
    return e;
  }

  private despawn(e: Enemy) {
    if (!e.active) return;
    e.active = false;
    e.sprite.setVisible(false);
    e.shadow.setVisible(false);
    if (e.required) this.requiredAlive--;
    if (this.boss === e) this.boss = null;
    this.activeCount--;
  }

  /** Remove summons/illusions (wave end, boss death). */
  clearSummons(poof = true): void {
    for (const e of this.list) {
      if (e.active && !e.required) {
        if (poof) this.w.fx.burst(e.x, e.y - 6, 0xb07aff, 8, 50);
        this.despawn(e);
      }
    }
  }

  clearAll(): void {
    for (const e of this.list) if (e.active) this.despawn(e);
    this.requiredAlive = 0;
    this.activeCount = 0;
    this.boss = null;
  }

  // ───────── queries ─────────
  /** Enemies whose bodies overlap the circle. Result array is reused — copy if you need to keep it. */
  inCircle(x: number, y: number, r: number, out: Enemy[] = []): Enemy[] {
    out.length = 0;
    const n = this.hash.query(x, y, r + MAX_ENEMY_RADIUS, this.scratch);
    for (let i = 0; i < n; i++) {
      const e = this.list[this.scratch[i]];
      if (!e.active || e.airborne > 0.5) continue;
      const rr = r + e.radius;
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy <= rr * rr) out.push(e);
    }
    return out;
  }

  nearest(x: number, y: number, maxR: number, exclude?: (e: Enemy) => boolean): Enemy | null {
    let best: Enemy | null = null;
    let bd = maxR * maxR;
    const n = this.hash.query(x, y, maxR, this.scratch2);
    for (let i = 0; i < n; i++) {
      const e = this.list[this.scratch2[i]];
      if (!e.active || e.pile || e.airborne > 0.5 || e.state === 'intro' || e.cloaked) continue;
      if (exclude && exclude(e)) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d = dx * dx + dy * dy;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  // ───────── damage & death ─────────
  /** Apply damage. Returns true if it killed the enemy. */
  damage(e: Enemy, amount: number, element: Element | null, kx = 0, ky = 0, fromX?: number, fromY?: number): boolean {
    if (!e.active || e.airborne > 0.5) return false;
    if (e.invuln) {
      if (e.def.boss) this.w.comic.badge('immune', e.x, e.y - e.radius * 2, 0.8, 1.5);
      return false;
    }
    // Shields block hits that arrive from the front (area spells pass no source and go round them).
    if (e.def.shield && fromX !== undefined && fromY !== undefined && !e.pile && e.state !== 'charge' && e.state !== 'stunned' && e.frozenT <= 0) {
      const a = Math.atan2(fromY - e.y, fromX - e.x);
      let d = a - e.faceA;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      if (Math.abs(d) < 1.15) {
        amount *= 1 - e.def.shield;
        if (Math.random() < 0.5) this.w.fx.burst(e.x + Math.cos(e.faceA) * e.radius, e.y - e.radius, 0xfff2b0, 3, 50, 0.2);
        this.w.sfx('block');
        this.w.comic.badge('blocked', e.x, e.y - e.radius * 2, 0.7, 1.2);
      }
    }
    if (e.hexT > 0) amount *= 1.25;
    if (e.rootT > 0) amount *= 1 + 0.15 * this.w.build.mod('overgrowth');
    if (e.state === 'stunned') amount *= 1.25;
    e.lastHitT = 0;
    if (e.cloaked) e.cloaked = false;
    if (e.pile) {
      // Any hit shatters a bone pile for good.
      this.w.fx.burst(e.x, e.y - 3, 0xece4cc, 10, 70, 0.4);
      this.w.sfx('bone');
      this.finishKill(e, element);
      return true;
    }
    const shatter = this.w.build.mod('shatter');
    if (e.frozenT > 0 && shatter) amount *= 1 + 0.25 * shatter;
    e.hp -= amount;
    e.flashT = 0.07;
    if (amount >= 5 || Math.random() < 0.15) {
      const p = this.w.player;
      this.w.gore.hit(e, kx || e.x - p.x, ky || e.y - p.y, amount);
    }
    const mass = e.def.mass;
    e.kx += kx / mass;
    e.ky += ky / mass;
    if (e.hp <= 0) {
      if (e.def.id === 'mad_king' && e.phase < 3) {
        // The King does not die in his armour: he drinks the forbidden magic.
        e.hp = 1;
        if (e.state !== 'transform') {
          e.state = 'transform';
          e.stateT = 0;
          e.invuln = true;
        }
        return false;
      }
      this.kill(e, element);
      return true;
    }
    return false;
  }

  private kill(e: Enemy, element: Element | null) {
    const def = e.def;
    if (def.behavior === 'skeleton' && !e.reassembled && element !== 'fire') {
      // Collapse into a bone pile that reassembles unless smashed (fire burns it away entirely).
      e.pile = true;
      e.reassembled = true;
      e.state = 'pile';
      e.stateT = def.params!.reassembleTime;
      e.burnT = 0;
      e.frozenT = 0;
      e.sprite.setTexture('bone_pile', 0);
      this.w.fx.burst(e.x, e.y - 6, 0xece4cc, 8, 60);
      this.w.sfx('bone');
      this.w.onEnemyKilled(e, element);
      return;
    }
    this.finishKill(e, element);
  }

  private finishKill(e: Enemy, element: Element | null) {
    const mods = this.w.build.mods();
    this.w.gore.kill(e, element, e.hp < -e.maxHp * 0.6);
    this.w.coopKill?.(e, element, e.hp < -e.maxHp * 0.6);
    if (!e.def.boss && !e.def.summon && !e.def.flying) {
      this.corpses.push({ x: e.x, y: e.y, t: this.clock });
      if (this.corpses.length > 40) this.corpses.shift();
    }
    // Deathmark: hexed enemies burst in dark fire.
    if (e.hexT > 0 && mods.deathmark) {
      this.w.fx.burst(e.x, e.y - 4, 0xb05aff, 14, 90);
      for (const o of this.inCircle(e.x, e.y, 40, [])) if (o !== e) this.damage(o, 30 * mods.deathmark * this.w.stats().spellPower, 'dark');
    }
    // Black Plague: poison spreads.
    if (e.poisonT > 0 && mods.plague) {
      for (const o of this.inCircle(e.x, e.y, 30 + 12 * mods.plague, [])) {
        if (o === e) continue;
        o.poisonDps = Math.max(o.poisonDps, e.poisonDps);
        o.poisonT = 4;
      }
      this.w.fx.burst(e.x, e.y - 4, 0x7ad040, 10, 60);
    }
    // Conflagration: burning enemies ignite neighbours.
    if (e.burnT > 0 && mods.conflagration) {
      for (const o of this.inCircle(e.x, e.y, 42, [])) {
        if (o === e) continue;
        o.burnDps = Math.max(o.burnDps, e.burnDps);
        o.burnT = 3;
      }
      this.w.fx.burst(e.x, e.y - 4, 0xff8a1c, 12, 80);
    }
    // Shatter: frozen kills burst into shards.
    if (e.frozenT > 0 && mods.shatter) {
      const n = 2 + 2 * mods.shatter;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        this.combat.playerShard(e.x, e.y - 4, a, 6 * this.w.stats().spellPower);
      }
      this.w.sfx('freeze');
    }
    // Splitting elites break into goblins.
    if (e.elite?.id === 'splitting' && e.def.id !== 'goblin') {
      for (let i = 0; i < 2; i++) this.spawn('goblin', e.x + (i ? 6 : -6), e.y, { required: false, hpScale: 1.2 });
    }
    const was = e.pile;
    e.pile = false;
    if (!was) this.w.onEnemyKilled(e, element);
    const col = e.def.id === 'skeleton' ? 0xece4cc : e.def.id === 'orc' || e.def.id.startsWith('goblin') ? 0x6cc040 : e.def.id === 'imp' ? 0xe03a3a : 0xb07aff;
    this.w.fx.burst(e.x, e.y - e.radius, col, e.def.boss ? 60 : 7 + Math.round(e.radius), e.def.boss ? 140 : 70, 0.5, e.def.boss ? 2 : 1);
    this.w.sfx(e.def.id === 'skeleton' ? 'bone' : 'enemy_die', e.def.boss ? 0.5 : 0.9 + Math.random() * 0.3);
    this.despawn(e);
  }

  /** Frost application (Chill stacks → freeze). */
  applyFrost(e: Enemy, stacks = 1): void {
    const r = this.w.build.mod('chill');
    e.chillT = 2.5;
    if (!r) {
      e.chill = Math.max(e.chill, 1);
      return;
    }
    e.chill = Math.min(5, e.chill + stacks);
    if (e.chill >= 5) this.freeze(e, 1.1);
  }

  freeze(e: Enemy, seconds: number): void {
    const dur = seconds * (1 + 0.3 * this.w.build.mod('wintersGrasp'));
    if (e.def.boss) {
      e.chill = 5;
      e.chillT = dur;
      return;
    }
    if (e.pile) return;
    e.frozenT = Math.max(e.frozenT, dur);
    e.chill = 0;
  }

  private slowFactor(e: Enemy): number {
    if (e.frozenT > 0) return 0;
    if (e.chillT <= 0 || e.chill <= 0) return e.hexT > 0 ? 0.7 : 1;
    const r = this.w.build.mod('chill');
    const slow = r ? Math.min(0.7, e.chill * (0.06 + 0.025 * r)) : 0.2;
    return (1 - slow) * (e.hexT > 0 ? 0.7 : 1);
  }

  // ───────── per-frame update ─────────
  update(dt: number): void {
    this.clock += dt;
    // Rebuild the broad phase first.
    this.hash.clear();
    for (const e of this.list) if (e.active) this.hash.insert(e.id, e.x, e.y);

    let surrounding = 0;
    const sr = PANIC.fill.surroundRadius;
    for (const e of this.list) {
      if (!e.active) continue;
      e.age += dt;
      e.animT += dt;
      if (e.spawnT > 0) e.spawnT -= dt;
      if (e.flashT > 0) e.flashT -= dt;
      if (e.attackCd > 0) e.attackCd -= dt;

      // Status effects.
      if (e.markT > 0) e.markT -= dt;
      if (e.fuseT > 0) e.fuseT -= dt;
      if (e.burnT > 0) {
        e.burnT -= dt;
        e.hp -= e.burnDps * dt;
        if (Math.random() < dt * 10) this.w.fx.spawn(e.x + (Math.random() - 0.5) * e.radius, e.y - e.radius, 0, -25, 0xff8a1c, 0.4);
        if (e.hp <= 0 && !e.pile) {
          this.kill(e, 'fire');
          continue;
        }
      }
      if (e.chillT > 0) {
        e.chillT -= dt;
        if (e.chillT <= 0) e.chill = 0;
      }
      if (e.frozenT > 0) e.frozenT -= dt;
      e.lastHitT += dt;
      if (e.poisonT > 0) {
        e.poisonT -= dt;
        e.hp -= e.poisonDps * dt;
        if (Math.random() < dt * 6) this.w.fx.spawn(e.x + (Math.random() - 0.5) * e.radius, e.y - e.radius, 0, -18, 0x7ad040, 0.4);
        if (e.hp <= 0 && !e.pile) {
          this.kill(e, 'nature');
          continue;
        }
      }
      if (e.hexT > 0) e.hexT -= dt;
      if (e.rootT > 0) e.rootT -= dt;
      // Troll regeneration (fire stops it).
      if (e.def.params?.regen && e.lastHitT > e.def.params.regenDelay && e.burnT <= 0 && e.hp < e.maxHp) {
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * e.def.params.regen * dt);
        if (Math.random() < dt * 8) this.w.fx.spawn(e.x + (Math.random() - 0.5) * e.radius, e.y - e.radius * 1.5, 0, -16, 0x7aff8a, 0.4);
      }

      // Co-op: each enemy hunts its nearest hero (w.player is that hero while this enemy updates).
      this.w.focus?.(e);
      const p = this.w.player;
      const dxp = p.x - e.x;
      const dyp = p.y - e.y;
      const dist = Math.hypot(dxp, dyp) || 0.001;
      if (dist < sr && !e.pile && e.def.id !== 'illusion') surrounding++;

      // Behaviour sets e.vx/e.vy (desired velocity) and handles attacks.
      e.faceA = Math.atan2(dyp, dxp);
      if (e.pile) this.updatePile(e, dt);
      else if (e.frozenT <= 0) this.behave(e, dt, dxp, dyp, dist);
      else {
        e.vx = 0;
        e.vy = 0;
      }
      if (e.rootT > 0 && !e.def.boss && !e.def.flying) {
        e.vx = 0;
        e.vy = 0;
      }
      if (!e.active) continue;

      const slow = this.slowFactor(e);
      let vx = e.vx * slow + e.kx;
      let vy = e.vy * slow + e.ky;
      e.kx *= Math.max(0, 1 - 10 * dt);
      e.ky *= Math.max(0, 1 - 10 * dt);

      // Separation from neighbours (cheap: only a few nearest via the hash).
      if (!e.pile && e.airborne <= 0 && !e.def.flying) {
        const n = this.hash.query(e.x, e.y, e.radius + 10, this.scratch);
        let sx = 0;
        let sy = 0;
        let cnt = 0;
        for (let i = 0; i < n && cnt < 8; i++) {
          const o = this.list[this.scratch[i]];
          if (o === e || !o.active || o.pile || o.airborne > 0) continue;
          const ox = e.x - o.x;
          const oy = e.y - o.y;
          const rr = e.radius + o.radius;
          const d2 = ox * ox + oy * oy;
          if (d2 < rr * rr && d2 > 0.0001) {
            const d = Math.sqrt(d2);
            const push = ((rr - d) / rr) * (o.def.mass / (o.def.mass + e.def.mass));
            sx += (ox / d) * push;
            sy += (oy / d) * push;
            cnt++;
          } else if (d2 <= 0.0001) {
            sx += Math.random() - 0.5;
            sy += Math.random() - 0.5;
          }
        }
        vx += sx * 90;
        vy += sy * 90;
      }

      e.x += vx * dt;
      e.y += vy * dt;

      // Walls: enemies walk in from outside, then stay inside.
      if (!e.inside) {
        if (e.x > WX + e.radius && e.x < W - WX - e.radius && e.y > WT + e.radius && e.y < H - WB - e.radius) e.inside = true;
      }
      if (e.def.flying) {
        e.x = Phaser.Math.Clamp(e.x, -30, W + 30);
        e.y = Phaser.Math.Clamp(e.y, 10, H + 10);
      } else if (e.inside && e.airborne <= 0) {
        e.x = Phaser.Math.Clamp(e.x, WX + e.radius, W - WX - e.radius);
        e.y = Phaser.Math.Clamp(e.y, WT + e.radius, H - WB - 2);
      }

      // Contact damage.
      if (!e.pile && e.frozenT <= 0 && e.airborne <= 0 && e.attackCd <= 0 && e.def.damage > 0 && e.state !== 'intro' && e.spawnT <= 0) {
        const rr = e.radius + p.radius;
        if (dxp * dxp + dyp * dyp < rr * rr) {
          if (this.w.damagePlayer(e.def.damage * e.dmgMult, e.x, e.y)) {
            e.attackCd = e.def.attackCooldown / e.rate;
            if (this.w.build.mod('iceArmor')) {
              this.applyFrost(e, 2);
              e.chillT = 2;
              if (!this.w.build.mod('chill')) e.chill = 1;
            }
          } else e.attackCd = 0.2;
        }
      }

      this.render(e);
    }

    this.w.focus?.(null);
    // Panic: surrounded.
    const extra = surrounding - PANIC.fill.surroundMinEnemies + 1;
    if (extra > 0) this.w.addPanic(Math.min(PANIC.fill.surroundMaxPerSec, extra * PANIC.fill.surroundPerEnemyPerSec) * dt);
  }

  private updatePile(e: Enemy, dt: number) {
    e.vx = 0;
    e.vy = 0;
    e.stateT -= dt;
    if (e.stateT < 0.6 && Math.random() < dt * 20) this.w.fx.spawn(e.x + (Math.random() - 0.5) * 10, e.y - 2, 0, -20, 0xece4cc, 0.3);
    if (e.stateT <= 0) {
      e.pile = false;
      e.hp = e.maxHp * e.def.params!.reassembleHp;
      e.state = 'move';
      e.sprite.setTexture(e.def.sprite, 0);
      e.spawnT = 0.3;
      this.w.fx.burst(e.x, e.y - 8, 0xb07aff, 10, 50);
      this.w.sfx('bone');
    }
  }

  private behave(e: Enemy, dt: number, dx: number, dy: number, dist: number) {
    const p = this.w.player;
    const dtc = dt * e.rate;
    if (behave2(this, this.w, e, dt, dtc, dx, dy, dist)) return;
    if (e.def.behavior === 'black_knight' || e.def.behavior === 'ancient_dragon' || e.def.behavior === 'mad_king') {
      e.stateT += dt;
      updateBoss2(this, this.w, e, dt, dx, dy, dist);
      return;
    }
    const nx = dx / dist;
    const ny = dy / dist;
    const P = e.def.params ?? {};
    e.stateT += dt;
    switch (e.def.behavior) {
      case 'swarm': {
        // Flank: approach from an offset angle when far, commit when close.
        const flank = dist > 70 ? e.jitter * 0.9 : 0;
        const c = Math.cos(flank);
        const s = Math.sin(flank);
        const wob = Math.sin(e.animT * 6 + e.id) * 0.25;
        e.vx = (nx * c - ny * s + -ny * wob) * e.speed;
        e.vy = (ny * c + nx * s + nx * wob) * e.speed;
        break;
      }
      case 'imp': {
        const wob = Math.sin(e.animT * 9 + e.id * 1.7) * 0.9;
        e.vx = (nx - ny * wob) * e.speed;
        e.vy = (ny + nx * wob) * e.speed;
        break;
      }
      case 'skeleton': {
        e.vx = nx * e.speed;
        e.vy = ny * e.speed;
        break;
      }
      case 'archer': {
        const range = P.range;
        if (e.state === 'draw') {
          e.vx = 0;
          e.vy = 0;
          // Track the player for the first 60% of the draw, then lock aim (dodge window).
          if (e.stateT < P.drawTime * 0.6) {
            e.tx = p.x;
            e.ty = p.y;
          }
          const g = this.w.telegraph();
          const a = Math.min(1, e.stateT / P.drawTime);
          g.lineStyle(1, 0xff3040, 0.25 + a * 0.6);
          const ang = Math.atan2(e.ty - e.y + 6, e.tx - e.x);
          const len = Math.min(220, Math.hypot(e.tx - e.x, e.ty - e.y) + 36);
          g.lineBetween(e.x, e.y - 6, e.x + Math.cos(ang) * len, e.y - 6 + Math.sin(ang) * len);
          if (e.stateT >= P.drawTime) {
            this.combat.enemyShot(e.x, e.y - 6, ang, P.arrowSpeed, P.arrowDamage * e.dmgMult, 'p_arrow');
            this.w.sfx('arrow');
            e.state = 'move';
            e.stateT = 0;
            e.timer = P.reload * (0.8 + this.w.rng.ai.next() * 0.4);
          }
          break;
        }
        let want = 0;
        if (dist < range * 0.65) want = -1;
        else if (dist > range) want = 1;
        e.timer2 -= dtc;
        if (e.timer2 <= 0) {
          e.jitter = -e.jitter || 1;
          e.timer2 = this.w.rng.ai.range(1.5, 3);
        }
        e.vx = (nx * want + -ny * e.jitter * 0.7) * e.speed;
        e.vy = (ny * want + nx * e.jitter * 0.7) * e.speed;
        e.timer -= dtc;
        if (e.timer <= 0 && e.inside && dist < range * 1.4) {
          e.state = 'draw';
          e.stateT = 0;
          e.tx = p.x;
          e.ty = p.y;
        }
        break;
      }
      case 'brute': {
        if (e.state === 'windup') {
          e.vx = 0;
          e.vy = 0;
          if (e.stateT >= P.windup) {
            e.state = 'recover';
            e.stateT = 0;
          }
          break;
        }
        if (e.state === 'recover') {
          e.vx = nx * e.speed * 0.3;
          e.vy = ny * e.speed * 0.3;
          if (e.stateT > 0.5) {
            e.state = 'move';
            e.stateT = 0;
          }
          break;
        }
        e.vx = nx * e.speed;
        e.vy = ny * e.speed;
        e.timer -= dtc;
        if (dist < P.smashRange && e.timer <= 0) {
          e.state = 'windup';
          e.stateT = 0;
          e.timer = P.cooldown;
          const zx = e.x + nx * 12;
          const zy = e.y + ny * 8;
          this.combat.addZone({ kind: 'smash', x: zx, y: zy, r: P.smashRadius * e.scale, dur: P.windup, dmg: P.smashDamage * e.dmgMult, owner: e.id });
          this.w.sfx('telegraph');
        }
        break;
      }
      case 'witch': {
        if (e.state === 'cast') {
          e.vx = 0;
          e.vy = 0;
          if (Math.random() < dt * 30) this.w.fx.spawn(e.x + e.facing * 8, e.y - 12, (Math.random() - 0.5) * 20, -15, 0xff5ad8, 0.35);
          if (e.stateT >= P.castTime) {
            const ang = Math.atan2(p.y - (e.y - 10), p.x - e.x);
            this.combat.enemyShot(e.x + e.facing * 6, e.y - 10, ang, P.orbSpeed, P.orbDamage * e.dmgMult, 'p_curse', { curse: true, homing: 0.9 });
            this.w.sfx('curse');
            e.state = 'move';
            e.stateT = 0;
          }
          break;
        }
        if (e.state === 'summon') {
          e.vx = 0;
          e.vy = 0;
          if (e.stateT >= 1) {
            e.state = 'move';
            e.stateT = 0;
          }
          break;
        }
        const range = P.range;
        let want = 0;
        if (dist < range * 0.7) want = -1;
        else if (dist > range * 1.15) want = 1;
        e.vx = (nx * want + -ny * e.jitter * 0.5) * e.speed;
        e.vy = (ny * want + nx * e.jitter * 0.5) * e.speed;
        e.timer -= dtc;
        e.timer2 -= dtc;
        e.timer3 -= dtc;
        if (dist < 55 && e.timer3 <= 0 && e.inside) {
          // Blink away.
          this.w.fx.burst(e.x, e.y - 10, 0xff5ad8, 14, 70);
          for (let tries = 0; tries < 8; tries++) {
            const tx = this.w.rng.ai.range(WX + 30, W - WX - 30);
            const ty = this.w.rng.ai.range(WT + 30, H - WB - 30);
            if (Math.hypot(tx - p.x, ty - p.y) > 140) {
              e.x = tx;
              e.y = ty;
              break;
            }
          }
          this.w.fx.burst(e.x, e.y - 10, 0xff5ad8, 14, 70);
          e.timer3 = P.blinkCooldown;
          this.w.sfx('summon', 1.4);
          break;
        }
        if (e.timer2 <= 0 && e.inside) {
          e.state = 'summon';
          e.stateT = 0;
          e.timer2 = P.summonCooldown;
          for (let i = 0; i < P.summonCount; i++) {
            const a = (i / P.summonCount) * Math.PI * 2 + this.w.rng.ai.next();
            this.combat.spawnZone('imp', e.x + Math.cos(a) * 24, e.y + Math.sin(a) * 18, 'portal', null, false, 1, 0.9);
          }
          this.w.sfx('summon');
        } else if (e.timer <= 0 && e.inside && dist < range * 1.6) {
          e.state = 'cast';
          e.stateT = 0;
          e.timer = P.curseCooldown;
        }
        break;
      }
      case 'illusion': {
        updateBoss(this, this.w, e, dt, dx, dy, dist);
        if (e.age > 10) {
          this.w.fx.burst(e.x, e.y - 12, 0xb07aff, 10, 60);
          this.despawn(e);
        }
        break;
      }
      case 'goblin_king':
      case 'grand_witch':
        updateBoss(this, this.w, e, dt, dx, dy, dist);
        // Keep bosses out from under the top HUD once they've entered.
        if (e.state !== 'intro' && e.airborne <= 0 && e.y < 58) e.vy = Math.max(e.vy, 40);
        break;
    }
  }

  /** Hi-res atlas for this enemy, if loaded: 8-way facing, poses for attacks and casts. */
  private renderHd(e: Enemy): { bob: number; scale: number } | null {
    const s = e.sprite;
    const skinned = e.skin && this.w.phaser.textures.exists(`hd_${e.skin}`) ? e.skin : '';
    const key = e.pile ? '' : skinned || (e.def.id === 'mad_king' && e.phase === 3 ? 'mad_king_corrupt' : e.def.sprite);
    const m = HD_META[key];
    if (!key) {
      if (s.texture.key.startsWith('hd_')) s.setOrigin(0.5, 0.92).setAngle(0);
      return null;
    }
    const pdx = this.w.player.x - e.x;
    const pdy = this.w.player.y - e.y;
    const moving = Math.abs(e.vx) + Math.abs(e.vy) > 5;
    const watch = e.def.behavior === 'archer' || e.def.behavior === 'witch' || !!e.def.boss || !ROAM.has(e.state);
    const dir = moving && !watch ? dir8(e.vx, e.vy) : dir8(pdx, pdy);
    const st = e.state;
    let pose = -1;
    if (st === 'windup' || st === 'charge_prep' || st === 'draw' || st.startsWith('sweep')) pose = e.stateT > 0.35 ? Pose.Attack2 : Pose.Attack1;
    else if (st === 'charge' || st === 'combo' || st === 'dash' || st === 'land') pose = Pose.Attack2;
    else if (st === 'cast' || st === 'summon' || st === 'raise') pose = Pose.Special1;
    else if (st.startsWith('cast') || st === 'beams' || st === 'rain' || st === 'shadow') pose = Pose.Special2;
    else if (st === 'breath' || st === 'transform' || st === 'enrage' || st === 'reveal') pose = Pose.Special3;
    // Melee monsters swing when they're on top of the wizard (most attack by contact, with no wind-up state).
    if (pose < 0 && e.def.behavior !== 'archer' && e.def.behavior !== 'witch' && !e.def.boss && Math.hypot(pdx, pdy) < e.radius + 14) {
      pose = Math.floor(e.animT * 4) % 2 ? Pose.Attack1 : Pose.Attack2;
    }
    e.nd = dir;
    e.np = pose;
    const res = applyHd(s, key, { dir, moving, t: e.animT, pose, west: e.facing < 0 }, 1, this.w.hdArt);
    return res ? { bob: res.bob, scale: m.scale } : null;
  }

  private render(e: Enemy) {
    const s = e.sprite;
    if (Math.abs(e.vx) > 4) e.facing = e.vx > 0 ? 1 : -1;
    if (e.def.behavior === 'archer' || e.def.behavior === 'witch' || e.def.boss || e.state === 'windup') {
      e.facing = this.w.player.x >= e.x ? 1 : -1;
    }
    const hd = this.renderHd(e);
    if (!hd) s.setFlipX(e.facing < 0);
    // Frame selection.
    let frame = 0;
    if (!e.pile) {
      const moving = Math.abs(e.vx) + Math.abs(e.vy) > 5;
      if (e.def.behavior === 'imp') frame = Math.floor(e.animT * 10) % 2;
      else if (moving) frame = Math.floor(e.animT * 7) % 2;
      if (e.state === 'windup' && e.def.id === 'orc') frame = 2;
      if (e.state === 'draw' && e.def.id === 'goblin_archer') frame = 2;
      if ((e.state === 'cast' || e.state === 'summon') && (e.def.id === 'witch' || e.def.id === 'grand_witch' || e.def.id === 'illusion')) frame = 2;
      if (e.def.boss && e.state.startsWith('cast')) frame = e.def.id === 'grand_witch' ? 2 : 0;
    }
    if (!hd && s.frame.name !== String(frame) && s.texture.frameTotal > frame + 1) s.setFrame(frame);
    if (e.def.flying && !e.pile) frame = Math.floor(e.animT * 6) % 2;
    if ((e.state === 'windup' || e.state === 'charge_prep') && (e.def.id === 'knight' || e.def.id === 'royal_guard' || e.def.id === 'king_captain' || e.def.id === 'troll')) frame = 2;
    if (e.state === 'draw' && e.def.id === 'royal_archer') frame = 2;
    if ((e.state === 'raise' || e.state === 'cast') && e.def.id === 'necromancer') frame = 2;
    if (e.def.id === 'black_knight' && e.state.startsWith('sweep')) frame = 2;
    if (!hd && s.frame.name !== String(frame) && s.texture.frameTotal > frame + 1) s.setFrame(frame);
    const lift = (hd?.bob ?? 0) + e.airborne > 0 ? e.airborne : e.def.flying ? 12 + Math.sin(e.animT * 3) * 3 : e.def.behavior === 'grand_witch' || e.def.behavior === 'illusion' || (e.def.id === 'mad_king' && e.phase === 3) ? 4 + Math.sin(e.animT * 2.5) * 2 : 0;
    const spawnScale = e.spawnT > 0 ? 1 - e.spawnT * 1.6 : 1;
    s.setPosition(Math.round(e.x), Math.round(e.y - lift));
    s.setScale(e.scale * Math.max(0.3, spawnScale) * (hd ? hd.scale : 1));
    s.setDepth(e.y + (e.airborne > 0 ? 400 : 0));
    e.shadow.setPosition(Math.round(e.x), Math.round(e.y));
    // Tints, in priority order.
    if (e.flashT > 0) s.setTintFill(0xffffff);
    else if (e.frozenT > 0) s.setTint(0x9fe8ff);
    else if (e.burnT > 0 && Math.floor(e.animT * 12) % 2 === 0) s.setTint(0xffa060);
    else if (e.chillT > 0 && e.chill > 0) s.setTint(0xc0f0ff);
    else if (e.rootT > 0) s.setTint(0xb0d080);
    else if (e.hexT > 0) s.setTint(0xd0a0ff);
    else if (e.poisonT > 0 && Math.floor(e.animT * 8) % 2 === 0) s.setTint(0xb0ff90);
    else if (e.elite) s.setTint(e.elite.tint);
    else if (e.invuln && e.def.boss) s.setTint(0xb0a0c0);
    else s.clearTint();
    if (e.def.id === 'illusion') s.setAlpha(0.78 + Math.sin(e.animT * 13) * 0.12);
    else if (e.cloaked) s.setAlpha(0.1 + Math.abs(Math.sin(e.animT * 9)) * 0.12);
    else if (e.spawnT <= 0) s.setAlpha(1);
    e.shadow.setAlpha(e.cloaked ? 0.12 : e.def.flying ? 0.3 : 0.45);
  }

  /** Lightweight AI helpers exposed to boss scripts. */
  spawnEnemy(id: EnemyId, x: number, y: number, opts?: SpawnOpts): Enemy {
    return this.spawn(id, x, y, opts);
  }

  remove(e: Enemy): void {
    this.despawn(e);
  }
}

