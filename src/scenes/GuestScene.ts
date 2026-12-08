import Phaser from 'phaser';
import { HeroMarker, MARKER_COLORS } from '../game/marker';
import { applyHd, dir8, POSE_DODGE, POSE_HIT } from '../art/hd';
import { drawAnimalBar } from '../game/livestock';
import { HAZARD_TEX } from '../game/hazards';
import { audio, type AnnouncerKey, type MusicTrack, type SfxName } from '../audio/audio';
import { ARENA } from '../config/balance';
import { renderScale } from '../core/quality';
import { ENEMIES } from '../config/enemies';
import type { Element } from '../config/types';
import { ComicFx } from '../game/bursts';
import { Fx } from '../game/fx';
import { GoreSystem } from '../game/gore';
import type { InputManager } from '../game/input';
import type { Enemy } from '../game/types';
import type { PlayerState, World } from '../game/world';
import { loadSave, writeSave } from '../core/save';
import { grantAchievements } from '../core/progress';
import { ESSENCE } from '../config/balance';
import { CLASSES } from '../config/classes';
import {
  ENEMY_IDS, HERO_IDS, HEROES, INPUT_HZ, PLAYER_COLORS, PLAYER_CSS, SKIN_KEYS, SPECIALS, TEX_KEYS,
  type CoopEvent, type CoopSession, type HeroKit, type Snapshot,
} from '../net/coop';
import type { NetMsg } from '../net/room';
import { commands, ui, type HudState } from '../ui/bus';

const W = ARENA.width;
const H = ARENA.height;
const WX = ARENA.wallX;
const WT = ARENA.wallTop;
const WB = ARENA.wallBottom;
/** Draw others this far in the past so there are always two snapshots to blend between. */
const DELAY = 130;
const ADD_TEX = new Set(['p_missile', 'p_bolt', 'p_fireball', 'p_ice', 'p_shard', 'p_dark', 'p_thorn', 'p_ball']);
const PICKUP_SCALE = [0.17, 0.13, 0.11, 0.13, 0.15, 0.24, 0.24, 0.24, 0.24, 0.24];
const PICKUP_PIXEL = ['heart', 'coin', 'crystal_blue', 'crystal_purple', 'crystal_gold', 'i_staff', 'i_staff', 'i_staff', 'i_staff', 'i_staff'];
const KIT_SPELL: Record<string, string> = { wizard: 'arcane_barrage', knight: 'holy_wave', ranger: 'hunter_arrow', necro: 'soul_skull' };

export interface GuestStartData {
  session: CoopSession;
}

interface Lerp {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  label?: Phaser.GameObjects.Text;
  seen: number;
}

/**
 * A co-op guest's game: draws the host's arena from snapshots and runs only this player's own hero locally.
 */
export class GuestScene extends Phaser.Scene {
  private session!: CoopSession;
  private kit!: HeroKit;
  private input2!: InputManager;
  private snaps: Snapshot[] = [];
  private bg!: Phaser.GameObjects.Image;
  private arena = '';
  private enemies = new Map<number, Lerp>();
  private marker!: HeroMarker;
  private heroes = new Map<string, Lerp>();
  private projs: Phaser.GameObjects.Image[] = [];
  private picks: Phaser.GameObjects.Image[] = [];
  private animals: Phaser.GameObjects.Sprite[] = [];
  private animalBars!: Phaser.GameObjects.Graphics;
  private statics: Phaser.GameObjects.Image[] = [];
  private hostPaused = false;
  /** Special move presses (sent to the host) and the local cooldown for the HUD. */
  private spSeq = 0;
  private spCd = 0;
  private notice: HTMLElement | null = null;
  private runeGfx!: Phaser.GameObjects.Graphics;

  /** Barrels, breakable props and trap plates mirrored from the host. */
  private drawStatics(z: number[]) {
    let n = 0;
    for (let i = 0; i + 6 < z.length; i += 7, n++) {
      const key = HAZARD_TEX[z[i]];
      if (!key || !this.textures.exists(key)) continue;
      let img = this.statics[n];
      if (!img) {
        img = this.add.image(0, 0, key);
        this.statics.push(img);
      }
      const frame = z[i + 1] % 1000;
      const trap = key === 'hdtraps';
      img.setTexture(key, frame).setFlipX(z[i + 1] >= 1000).setPosition(z[i + 2], z[i + 3]).setScale(z[i + 4] / 1000)
        .setAlpha(z[i + 5] / 100).setOrigin(0.5, z[i + 6] / 100).setDepth(trap ? -88 : z[i + 3]).setVisible(true);
    }
    for (; n < this.statics.length; n++) this.statics[n].setVisible(false);
  }

  /** Trap warnings: a pulsing red ring while a plate arms, so friends can get off it. */
  private drawRunes(r: number[]) {
    const g = this.runeGfx;
    g.clear();
    for (let i = 0; i + 2 < r.length; i += 3) {
      const st = r[i + 2];
      if (st <= 0 || st > 100) continue;
      const f = st / 100;
      g.lineStyle(1, 0xff3a5a, 0.4 + f * 0.6);
      g.strokeEllipse(r[i], r[i + 1], 46 - f * 6, 28 - f * 4);
      g.fillStyle(0xff3a5a, 0.12 + f * 0.25);
      g.fillEllipse(r[i], r[i + 1], 46 * f, 28 * f);
    }
  }
  private fx!: Fx;
  private comic!: ComicFx;
  private gore!: GoreSystem;
  private meHitT = 0;
  private me = { x: W / 2 + 20, y: H / 2 + 14, vx: 0, vy: 0, aimX: 1, aimY: 0, dashT: 0, dashCd: 0, dir: 4, hp: 100, maxHp: 100, down: false, firing: false, moving: false };
  private meSprite!: Phaser.GameObjects.Sprite;
  private meShadow!: Phaser.GameObjects.Image;
  private reticle!: Phaser.GameObjects.Image;
  private rings!: Phaser.GameObjects.Graphics;
  private sendT = 0;
  private music: MusicTrack | '' = '';
  private t = 0;
  private ended = false;
  private hdArt = true;
  private lastSnapAt = 0;

  constructor() {
    super('guest');
  }

  init(data: GuestStartData): void {
    this.session = data.session;
    this.kit = HEROES[this.session.hero] ?? HEROES.wizard;
    this.me.hp = this.me.maxHp = this.kit.maxHp;
    this.snaps = [];
    this.enemies = new Map();
    this.heroes = new Map();
    this.projs = [];
    this.picks = [];
    this.animals = [];
    this.animalBars = this.add.graphics().setDepth(4000);
    this.statics = [];
    this.runeGfx = this.add.graphics().setDepth(-87);
    this.ended = false;
    this.music = '';
    this.arena = '';
  }

  create(): void {
    this.hdArt = loadSave().settings.hdArt;
    this.cameras.main.setOrigin(0, 0).setZoom(renderScale()).setScroll(0, 0);
    this.bg = this.add.image(0, 0, 'arena_goblin_forest').setOrigin(0).setDepth(-100);
    this.fx = new Fx(this);
    this.comic = new ComicFx(this);
    const self = this;
    const shim = {
      phaser: this, fx: this.fx, comic: this.comic, hdArt: this.hdArt,
      get player() {
        return { x: self.me.x, y: self.me.y } as PlayerState;
      },
      sfx: (n: SfxName, p?: number) => audio.sfx(n, p),
    } as unknown as World;
    this.gore = new GoreSystem(shim);
    this.gore.enabled = loadSave().settings.gore;
    this.meShadow = this.add.image(this.me.x, this.me.y, 'shadow').setDepth(1).setAlpha(0.5);
    this.meSprite = this.add.sprite(this.me.x, this.me.y, 'wizard', 0).setOrigin(0.5, 0.92);
    this.marker = new HeroMarker(this, this.meSprite, MARKER_COLORS.me, true);
    this.marker.setEnabled(loadSave().settings.playerMarker !== false);
    this.reticle = this.add.image(0, 0, 'reticle').setDepth(9000).setAlpha(0.6);
    this.rings = this.add.graphics().setDepth(2);

    this.input2 = this.registry.get('input') as InputManager;
    this.input2.screenToWorld = (cx, cy) => {
      const rect = this.game.canvas.getBoundingClientRect();
      return { x: ((cx - rect.left) / rect.width) * W, y: ((cy - rect.top) / rect.height) * H };
    };
    this.input2.playerPos = () => ({ x: this.me.x, y: this.me.y - 9 });
    this.input2.reset();
    this.input2.enabled = true;

    this.session.on('snap', (m: NetMsg) => this.onSnap(m.s as Snapshot));
    this.session.on('end', (m: NetMsg) => this.onEnd(m.d as Record<string, unknown>));
    this.session.on('paused', (m: NetMsg) => {
      this.hostPaused = !!m.p;
    });
    this.session.onError = (why) => {
      if (why === 'host-left' && !this.ended) {
        this.ended = true;
        ui.emit('callout', { text: 'THE HOST LEFT THE GAME', kind: 'warn' });
        window.setTimeout(() => commands.emit('quit', undefined), 2200);
      }
    };
    ui.emit('started', { mode: 'standard' });
    const offPause = commands.on('pause', (p) => ui.emit('pause', p));
    this.events.once('shutdown', () => {
      offPause();
      this.notice?.remove();
      this.notice = null;
      this.session.leave();
    });
    (window as unknown as { __BMG: unknown }).__BMG = {
      state: () => ({ x: this.me.x, y: this.me.y, hp: this.me.hp, down: this.me.down, snaps: this.snaps.length, enemies: this.enemies.size, heroes: [...this.heroes.keys()], wave: this.snaps[this.snaps.length - 1]?.wave ?? 0, arena: this.arena, hero: this.kit.id, statics: this.statics.filter((i) => i.visible).length, spSeq: this.spSeq }),
    };
  }

  // ───────── network ─────────
  private onSnap(s: Snapshot) {
    if (!s || this.ended) return;
    this.lastSnapAt = performance.now();
    (s as Snapshot & { at: number }).at = this.lastSnapAt;
    this.snaps.push(s);

    if (this.snaps.length > 4) this.snaps.shift();
    if (s.z) this.drawStatics(s.z);
    this.drawRunes(s.r ?? []);
    for (const ev of s.ev) this.playEvent(ev);
    const mine = s.h.find((h) => h[0] === this.session.id);
    if (mine) {
      if (mine[3] < this.me.hp - 0.5 && !this.me.down) this.meHitT = 0.28;
      this.me.hp = mine[3];
      this.me.maxHp = mine[4];
      const wasDown = this.me.down;
      this.me.down = mine[5] === 1;
      if (wasDown !== this.me.down && !this.me.down) this.cameras.main.flash(300, 120, 255, 160);
    }
    const mu = s.hud.mu as MusicTrack | undefined;
    if (mu && mu !== this.music) {
      this.music = mu;
      audio.playMusic(mu);
    }
    if (s.arena !== this.arena) {
      this.arena = s.arena;
      this.syncArena();
    }
    this.emitHud(s);
  }

  private playEvent(ev: CoopEvent) {
    switch (ev.k) {
      case 'ui':
        ui.emit(ev.n as 'banner', ev.d as never);
        break;
      case 'sfx':
        audio.sfx(ev.n as SfxName);
        break;
      case 'say':
        audio.announce(ev.n as AnnouncerKey);
        break;
      case 'kill': {
        const def = ENEMIES[ENEMY_IDS[ev.d] as keyof typeof ENEMIES];
        if (!def) break;
        const fake = { def, x: ev.x, y: ev.y, radius: def.radius, skin: ev.s >= 0 ? SKIN_KEYS[ev.s] : '', burnT: 0, frozenT: 0, elite: null, champion: false, phase: 1 } as unknown as Enemy;
        this.gore.kill(fake, ev.el as Element | null, ev.o);
        break;
      }
      case 'music':
        audio.playMusic(ev.n as MusicTrack);
        break;
    }
  }

  private onEnd(d: Record<string, unknown>) {
    if (this.ended) return;
    this.ended = true;
    this.input2.enabled = false;
    // Guests earn essence and the co-op achievements too (the host keeps the records).
    const wave = Number(d.wave) || 1;
    const essence = Math.floor((Number(d.score) || 0) * ESSENCE.perScore + wave * ESSENCE.perWave + (Number(d.bosses) || 0) * ESSENCE.perBoss);
    const save = loadSave();
    save.career.coopRuns++;
    save.career.essence += essence;
    save.career.totalEssence += essence;
    const flags = new Set<string>(this.session.players.length >= 4 && wave >= 20 ? ['full_house'] : []);
    const got = grantAchievements(save, { wave: 0, score: 0, combo: 0, kills: 0, rescues: 0, level: 0, bosses: new Set(), flags });
    writeSave(save);
    for (const g of got) ui.emit('achievement', { id: g.achievement.id, name: g.achievement.name, desc: g.achievement.desc, tier: g.achievement.tier, essence: g.achievement.essence, hero: g.hero ? CLASSES.find((c) => c.id === g.hero)?.name : undefined });
    window.setTimeout(() => {
      ui.emit('gameover', {
        score: Number(d.score) || 0, wave: Number(d.wave) || 1, time: Number(d.time) || 0, kills: Number(d.kills) || 0, bosses: Number(d.bosses) || 0,
        bestStreak: 0, level: Number(this.snaps[this.snaps.length - 1]?.hud.level) || 1, gold: 0, essence, damageBySpell: [], build: [], discovered: [], newBests: [],
        mode: 'standard', seed: '', cheated: false, runId: '', kingTime: null, gear: [], achievements: got.map((g) => g.achievement.name),
        coop: { crew: String(d.crew ?? ''), players: this.session.players.length }, coopGuest: true,
      });
    }, 1800);
  }

  private emitHud(s: Snapshot) {
    const h = s.hud as unknown as HudState;
    if (typeof h.score !== 'number') return;
    const hud: HudState = {
      ...h,
      hp: Math.max(0, this.me.hp), maxHp: this.me.maxHp, mana: 100, maxMana: 100,
      dashCd: Math.max(0, this.me.dashCd), dashMax: 1.2, cursed: false, px: this.me.x / W, py: this.me.y / H, souls: 0, bag: 0,
      slots: [
        { slot: 'primary', spell: (KIT_SPELL[this.kit.id] ?? 'magic_missile') as never, cd: 0, cdMax: 1, affordable: true },
        ...(SPECIALS[this.kit.id] ? [{ slot: 'q' as const, spell: SPECIALS[this.kit.id].icon as never, cd: this.spCd, cdMax: SPECIALS[this.kit.id].cd, affordable: this.spCd <= 0 }] : []),
      ],
    };
    ui.emit('hud', hud);
  }

  private syncArena() {
    const hd = `arenahd_${this.arena}`;
    const painted = this.hdArt && this.textures.exists(hd);
    this.bg.setTexture(painted ? hd : `arena_${this.arena}`).setScale(painted ? 0.25 : 1);
  }

  // ───────── frame ─────────
  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    this.t += dt;
    if (this.arena && !this.bg.texture.key.startsWith('arenahd_') && this.hdArt && this.textures.exists(`arenahd_${this.arena}`)) this.syncArena();
    this.updateMe(dt);
    this.drawWorld();
    // Host paused, or snapshots stopped coming: say so instead of just freezing.
    const stalled = this.lastSnapAt > 0 && performance.now() - this.lastSnapAt > 2500;
    const msg = this.hostPaused ? 'HOST PAUSED' : stalled ? 'WAITING FOR HOST...' : '';
    if (msg && !this.notice) {
      this.notice = document.createElement('div');
      this.notice.id = 'coop-notice';
      document.body.append(this.notice);
    }
    if (this.notice) {
      if (!msg) {
        this.notice.remove();
        this.notice = null;
      } else if (this.notice.textContent !== msg) this.notice.textContent = msg;
    }
    this.fx.update(dt);
    this.gore.update(dt);
    this.comic.update(dt);
    this.sendT -= dt;
    if (this.sendT <= 0 && !this.ended) {
      this.sendT = 1 / INPUT_HZ;
      this.session.send('in', { x: Math.round(this.me.x * 10) / 10, y: Math.round(this.me.y * 10) / 10, ax: Math.round(this.me.aimX * 100) / 100, ay: Math.round(this.me.aimY * 100) / 100, fi: this.me.firing ? 1 : 0, da: this.me.dashT > 0 ? 1 : 0, sp: this.spSeq });
    }
  }

  private updateMe(dt: number) {
    const f = this.input2.poll();
    if (f.pressed.has('pause')) commands.emit('pause', true);
    if (this.input2.enabled === false) return;
    const m = this.me;
    // Hero special (Q / X / touch Q): counted here, run by the host.
    this.spCd = Math.max(0, this.spCd - dt);
    const sp = SPECIALS[this.kit.id];
    if (sp && f.pressed.has('q') && this.spCd <= 0 && !m.down && !this.ended) {
      this.spSeq++;
      this.spCd = sp.cd;
      this.sendT = 0;
    }
    m.dashCd -= dt;
    m.dashT -= dt;
    if (f.hasAim) {
      m.aimX = f.aimX;
      m.aimY = f.aimY;
    }
    m.firing = !m.down && !this.ended && (f.firing || f.hasAim);
    if (m.down || this.ended) {
      m.vx = m.vy = 0;
    } else {
      if (f.pressed.has('dash') && m.dashCd <= 0) {
        const l = Math.hypot(f.moveX, f.moveY);
        const dx = l > 0.1 ? f.moveX / l : m.aimX;
        const dy = l > 0.1 ? f.moveY / l : m.aimY;
        m.dashT = 0.16;
        m.dashCd = 1.2;
        m.vx = dx * 300;
        m.vy = dy * 300;
        audio.sfx('dash');
      }
      if (m.dashT <= 0) {
        m.vx = f.moveX * this.kit.speed;
        m.vy = f.moveY * this.kit.speed;
      }
    }
    m.x = Phaser.Math.Clamp(m.x + m.vx * dt, WX + 5, W - WX - 5);
    m.y = Phaser.Math.Clamp(m.y + m.vy * dt, WT + 14, H - WB - 2);
    m.moving = Math.hypot(m.vx, m.vy) > 12;
    m.dir = m.firing || !m.moving ? dir8(m.aimX, m.aimY) : dir8(m.vx, m.vy);
    this.meHitT = Math.max(0, this.meHitT - dt);
    const res = applyHd(this.meSprite, this.kit.atlas, { dir: m.dir, moving: m.moving, t: this.t, pose: m.dashT > 0 ? POSE_DODGE : this.meHitT > 0 ? POSE_HIT : m.firing ? 0 : -1, west: m.aimX < 0 }, 1, true);
    this.meSprite.setPosition(Math.round(m.x), Math.round(m.y - (res?.bob ?? 0))).setDepth(m.y).setAlpha(m.dashT > 0 ? 0.6 : 1);
    if (m.down) this.meSprite.setAngle(90).setTint(0x777788);
    else this.meSprite.clearTint();
    this.meShadow.setPosition(Math.round(m.x), Math.round(m.y));
    let crowd = 0;
    for (const L of this.enemies.values()) if (L.sprite.visible && Math.abs(L.sprite.x - m.x) < 34 && Math.abs(L.sprite.y - m.y) < 34) crowd++;
    this.marker.update(m.x, m.y, this.t, crowd, !m.down);
    this.reticle.setVisible(!m.down).setPosition(m.x + m.aimX * 22, m.y - 9 + m.aimY * 22).setRotation(Math.atan2(m.aimY, m.aimX));
  }

  /** Blend the two snapshots around (now - DELAY) for smooth motion. */
  private frames(): { a: Snapshot; b: Snapshot; k: number } | null {
    const n = this.snaps.length;
    if (!n) return null;
    const target = performance.now() - DELAY;
    for (let i = n - 1; i > 0; i--) {
      const b = this.snaps[i] as Snapshot & { at: number };
      const a = this.snaps[i - 1] as Snapshot & { at: number };
      if (a.at <= target) return { a, b, k: Phaser.Math.Clamp((target - a.at) / Math.max(1, b.at - a.at), 0, 1) };
    }
    return { a: this.snaps[0], b: this.snaps[Math.min(1, n - 1)], k: 0 };
  }

  private slotOf(id: string): number {
    const i = this.session.players.findIndex((p) => p.id === id);
    return i < 0 ? 1 : i % 4;
  }

  private drawWorld() {
    this.rings.clear();
    this.rings.lineStyle(1, PLAYER_COLORS[this.slotOf(this.session.id)], 0.9);
    this.rings.strokeEllipse(Math.round(this.me.x), Math.round(this.me.y), 16, 8);
    const fr = this.frames();
    if (!fr) return;
    const { a, b, k } = fr;
    const now = this.t;
    // Enemies: index the older snapshot by id for blending.
    const prev = new Map<number, number>();
    for (let i = 0; i < a.e.length; i += 10) prev.set(a.e[i], i);
    const seen = new Set<number>();
    for (let i = 0; i < b.e.length; i += 10) {
      const id = b.e[i];
      seen.add(id);
      let L = this.enemies.get(id);
      if (!L) {
        L = { sprite: this.add.sprite(0, 0, 'goblin', 0).setOrigin(0.5, 0.92), shadow: this.add.image(0, 0, 'shadow').setDepth(1).setAlpha(0.45), seen: now };
        this.enemies.set(id, L);
      }
      const j = prev.get(id);
      const x0 = j !== undefined ? a.e[j + 3] : b.e[i + 3];
      const y0 = j !== undefined ? a.e[j + 4] : b.e[i + 4];
      const x = x0 + (b.e[i + 3] - x0) * k;
      const y = y0 + (b.e[i + 4] - y0) * k;
      const def = ENEMIES[ENEMY_IDS[b.e[i + 1]] as keyof typeof ENEMIES];
      const skin = b.e[i + 2] >= 0 ? SKIN_KEYS[b.e[i + 2]] : '';
      const flags = b.e[i + 8];
      const scale = b.e[i + 9] / 10;
      const s = L.sprite;
      let bob = 0;
      if (flags & 8) {
        if (s.texture.key !== 'bone_pile') s.setTexture('bone_pile', 0).setOrigin(0.5, 0.92).setAngle(0).setScale(1);
      } else {
        const moving = Math.abs(b.e[i + 3] - x0) + Math.abs(b.e[i + 4] - y0) > 0.5;
        const res = applyHd(s, skin || def?.sprite || 'goblin', { dir: b.e[i + 6], moving, t: now + id, pose: b.e[i + 7], west: !!(flags & 64) }, scale, this.hdArt);
        if (!res) {
          if (s.texture.key !== def?.sprite) s.setTexture(def?.sprite ?? 'goblin', 0);
          s.setFlipX(!!(flags & 64)).setScale(scale);
        } else bob = res.bob;
      }
      s.setVisible(true).setPosition(Math.round(x), Math.round(y - b.e[i + 5] - bob)).setDepth(y).setAlpha(flags & 32 ? 0.3 : 1);
      if (flags & 1) s.setTintFill(0xffffff);
      else if (flags & 2) s.setTint(0x9fe8ff);
      else if (flags & 4 && Math.floor(now * 12) % 2 === 0) s.setTint(0xffa060);
      else if (flags & 16) s.setTint(0xffd060);
      else s.clearTint();
      L.shadow.setVisible(true).setPosition(Math.round(x), Math.round(y)).setScale(Math.max(0.6, (def?.radius ?? 6) / 7) * scale);
    }
    for (const [id, L] of this.enemies) {
      if (!seen.has(id)) {
        L.sprite.destroy();
        L.shadow.destroy();
        this.enemies.delete(id);
      }
    }

    // Other heroes (host + other guests).
    const prevH = new Map(a.h.map((r) => [r[0], r]));
    const seenH = new Set<string>();
    for (const r of b.h) {
      if (r[0] === this.session.id) continue;
      seenH.add(r[0]);
      let L = this.heroes.get(r[0]);
      const kit = HEROES[HERO_IDS[r[8]]] ?? HEROES.mage;
      if (!L) {
        L = {
          sprite: this.add.sprite(0, 0, 'wizard', 0).setOrigin(0.5, 0.92), shadow: this.add.image(0, 0, 'shadow').setDepth(1).setAlpha(0.5),
          label: this.add.text(0, 0, r[9], { fontFamily: '"Press Start 2P"', fontSize: '16px', color: PLAYER_CSS[this.slotOf(r[0])], stroke: '#1a0e30', strokeThickness: 4 }).setOrigin(0.5, 1).setScale(0.25).setDepth(9500),
          seen: now,
        };
        this.heroes.set(r[0], L);
      }
      const p0 = prevH.get(r[0]) ?? r;
      const x = p0[1] + (r[1] - p0[1]) * k;
      const y = p0[2] + (r[2] - p0[2]) * k;
      const moving = Math.abs(r[1] - p0[1]) + Math.abs(r[2] - p0[2]) > 0.5;
      const res = applyHd(L.sprite, kit.atlas, { dir: r[6], moving, t: now, pose: r[7] === 2 ? POSE_DODGE : r[7] === 3 ? POSE_HIT : r[7] ? 0 : -1, west: r[6] >= 5 && r[6] <= 7 }, 1, true);
      L.sprite.setPosition(Math.round(x), Math.round(y - (res?.bob ?? 0))).setDepth(y).setAngle(r[5] ? 90 : L.sprite.angle);
      if (r[5]) L.sprite.setTint(0x777788);
      else L.sprite.clearTint();
      L.shadow.setPosition(Math.round(x), Math.round(y));
      L.label?.setPosition(Math.round(x), Math.round(y - 26));
      this.rings.lineStyle(1, PLAYER_COLORS[this.slotOf(r[0])], 0.85);
      this.rings.strokeEllipse(Math.round(x), Math.round(y), 16, 8);
    }
    for (const [id, L] of this.heroes) {
      if (!seenH.has(id)) {
        L.sprite.destroy();
        L.shadow.destroy();
        L.label?.destroy();
        this.heroes.delete(id);
      }
    }

    // Projectiles: newest positions (they're quick; blending by index would smear them).
    let pi = 0;
    for (let i = 0; i < b.p.length; i += 6, pi++) {
      let img = this.projs[pi];
      if (!img) {
        img = this.add.image(0, 0, 'p_missile').setDepth(4000);
        this.projs.push(img);
      }
      const tex = TEX_KEYS[b.p[i + 3]];
      const fr2 = b.p[i + 4] % 1000;
      if (!this.textures.exists(tex)) {
        img.setVisible(false);
        continue;
      }
      img.setTexture(tex, this.textures.get(tex).has(String(fr2)) ? fr2 : undefined).setVisible(true)
        .setPosition(b.p[i], b.p[i + 1]).setRotation(b.p[i + 2] / 100).setScale(b.p[i + 5] / 100).setFlipY(b.p[i + 4] >= 1000)
        .setBlendMode(ADD_TEX.has(tex) ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    }
    for (; pi < this.projs.length; pi++) this.projs[pi].setVisible(false);

    // Pickups.
    let ki = 0;
    const hdPick = this.hdArt && this.textures.exists('hdpickups');
    for (let i = 0; i < b.k.length; i += 3, ki++) {
      let img = this.picks[ki];
      if (!img) {
        img = this.add.image(0, 0, 'coin');
        this.picks.push(img);
      }
      const f = b.k[i + 2];
      if (hdPick) img.setTexture('hdpickups', f).setScale(PICKUP_SCALE[f] ?? 0.13);
      else img.setTexture(PICKUP_PIXEL[f] ?? 'coin').setScale(1);
      img.setVisible(true).setPosition(b.k[i], b.k[i + 1]).setDepth(b.k[i + 1] - 1);
    }
    for (; ki < this.picks.length; ki++) this.picks[ki].setVisible(false);

    // Cows and chickens.
    this.animalBars.clear();
    let ai = 0;
    for (let i = 0; i < b.a.length; i += 3, ai++) {
      let sp = this.animals[ai];
      if (!sp) {
        sp = this.add.sprite(0, 0, 'cow', 0).setOrigin(0.5, 1);
        this.animals.push(sp);
      }
      // kind + 2 * dir + 16 * health (tenths)
      const code = b.a[i + 2];
      const kind = code % 2 === 0 ? 'cow' : 'chicken';
      const dir = Math.floor((code % 16) / 2);
      const hp = code >= 16 ? Math.floor(code / 16) / 10 : 1;
      drawAnimalBar(this.animalBars, kind, b.a[i], b.a[i + 1], hp);
      const res = applyHd(sp, kind, { dir, moving: true, t: now, pose: -1, west: dir >= 5 }, 1, this.hdArt);
      if (!res) sp.setTexture(kind, 0).setScale(1);
      sp.setVisible(true).setPosition(b.a[i], b.a[i + 1]).setDepth(b.a[i + 1]);
    }
    for (; ai < this.animals.length; ai++) this.animals[ai].setVisible(false);
  }
}
