/**
 * The host side of co-op: the other heroes live inside the host's real game.
 *  - Guest heroes move where their owners say (clamped), fire their class bolts, and get hunted, shot and hurt.
 *  - Lives are shared: anyone who drops spends a team life; with none left they're DOWN until a teammate stands
 *    over them for 2 seconds. Everyone down = game over for the whole crew.
 *  - ~12 times a second the whole arena is packed into a snapshot for the guests.
 */
import Phaser from 'phaser';
import { applyHd, dir8, POSE_DODGE, POSE_HIT } from '../art/hd';
import { ui } from '../ui/bus';
import { audio } from '../audio/audio';
import type { Enemy } from '../game/types';
import type { Element } from '../config/types';
import type { PlayerState } from '../game/world';
import type { GameScene } from '../scenes/GameScene';
import {
  ENEMY_IDS, EV_UI, HERO_IDS, HEROES, PLAYER_COLORS, PLAYER_CSS, SKIN_KEYS, SNAP_HZ, SPECIALS, TEX_KEYS,
  type CoopEvent, type CoopSession, type HeroKit, type HeroRow, type Peer,
} from './coop';
import type { NetMsg } from './room';

const W = 480;
const H = 240;
const REVIVE_RADIUS = 22;
const REVIVE_TIME = 2;

interface RemoteHero {
  peer: Peer;
  kit: HeroKit;
  st: PlayerState;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  ring: Phaser.GameObjects.Graphics;
  tx: number;
  ty: number;
  aimX: number;
  aimY: number;
  firing: boolean;
  dashing: boolean;
  /** Special move: last press count seen, and when it's ready again (ms). */
  spSeen: number;
  spReady: number;
  fireT: number;
  down: boolean;
  reviveT: number;
  dir: number;
  heard: number;
  moving: boolean;
}

export class CoopHost {
  heroes: RemoteHero[] = [];
  private snapN = 0;
  hostDown = false;
  private hostReviveT = 0;
  readonly hostSt: PlayerState;
  private snapT = 0;
  private events: CoopEvent[] = [];
  private unsub: (() => void)[] = [];
  private targets = new Map<number, { st: PlayerState; t: number }>();
  private sfxThisSnap = new Set<string>();
  private hostRing: Phaser.GameObjects.Graphics;

  constructor(private s: GameScene, readonly session: CoopSession) {
    this.hostSt = s.player;
    this.hostRing = s.add.graphics().setDepth(2);
    for (const p of session.players) if (p.id !== session.id) this.addHero(p);
    session.on('in', (m) => this.onInput(m));
    for (const n of EV_UI) this.unsub.push(ui.on(n as 'banner', (d) => this.events.push({ k: 'ui', n, d })));
    this.unsub.push(ui.on('victory', (d) => this.events.push({ k: 'ui', n: 'victory', d })));
  }

  // ───────── heroes ─────────
  private addHero(peer: Peer) {
    const kit = HEROES[peer.hero] ?? HEROES.wizard;
    const s = this.s;
    const spawnX = W / 2 + (this.heroes.length - 1) * 22 + 18;
    const st: PlayerState = {
      ...this.hostSt, x: spawnX, y: H / 2 + 14, vx: 0, vy: 0, hp: kit.maxHp, mana: 100, invulnT: 2, dashT: 0, dashCd: 0,
      dashVx: 0, dashVy: 0, aimX: 1, aimY: 0, facing: 1, cursedT: 0, castAnimT: 0, castPose: 0, alive: true,
      cooldowns: {}, boltTimers: { primary: 0, secondary: 0 }, damageTakenThisWave: 0,
    };
    const shadow = s.add.image(st.x, st.y, 'shadow').setDepth(1).setAlpha(0.5);
    const sprite = s.add.sprite(st.x, st.y, 'wizard', 0).setOrigin(0.5, 0.92);
    const slot = Math.max(1, this.session.players.findIndex((p) => p.id === peer.id));
    const label = s.add.text(st.x, st.y - 30, peer.name, { fontFamily: '"Press Start 2P"', fontSize: '16px', color: PLAYER_CSS[slot % 4], stroke: '#1a0e30', strokeThickness: 4 })
      .setOrigin(0.5, 1).setScale(0.25).setDepth(9500);
    const ring = s.add.graphics().setDepth(2);
    this.heroes.push({ peer, kit, st, sprite, shadow, label, ring, tx: st.x, ty: st.y, aimX: 1, aimY: 0, firing: false, dashing: false, fireT: 0, down: false, reviveT: 0, dir: 4, heard: Date.now(), moving: false, spSeen: 0, spReady: 0 });
  }

  private removeHero(h: RemoteHero) {
    h.sprite.destroy();
    h.shadow.destroy();
    h.label.destroy();
    h.ring.destroy();
    this.heroes = this.heroes.filter((x) => x !== h);
    this.s.callout(`${h.peer.name} DISCONNECTED`, 'warn');
  }

  private onInput(m: NetMsg) {
    const h = this.heroes.find((x) => x.peer.id === m.f);
    if (!h) return;
    h.heard = Date.now();
    const x = Number(m.x);
    const y = Number(m.y);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      h.tx = Phaser.Math.Clamp(x, 28, W - 28);
      h.ty = Phaser.Math.Clamp(y, 40, H - 26);
    }
    const ax = Number(m.ax);
    const ay = Number(m.ay);
    const l = Math.hypot(ax, ay);
    if (l > 0.1) {
      h.aimX = ax / l;
      h.aimY = ay / l;
    }
    h.firing = !!m.fi;
    h.dashing = !!m.da;
    // Special: the guest counts presses; a higher count than last seen is a new press.
    const sp = Number(m.sp) || 0;
    if (sp > h.spSeen) {
      h.spSeen = sp;
      if (!h.down && h.st.alive && Date.now() >= h.spReady) this.special(h);
    }
  }

  /** A guest hero's special move, run on the host. */
  private special(h: RemoteHero) {
    const s = this.s;
    const st = h.st;
    const def = SPECIALS[h.kit.id];
    if (!def) return;
    h.spReady = Date.now() + def.cd * 1000 - 150;
    const power = s.stats().spellPower * (1 + 0.06 * (s.build.level - 1));
    const blast = (r: number, dmg: number, el: Element, push: number, color: number) => {
      s.fx.ring(st.x, st.y - 4, r, color, 0.35);
      s.fx.burst(st.x, st.y - 6, color, 26, 120, 0.5, 2);
      for (const e of s.enemies.inCircle(st.x, st.y, r, []).slice()) {
        const d = Math.hypot(e.x - st.x, e.y - st.y) || 1;
        s.combat.hit(e, dmg * power, el, null, ((e.x - st.x) / d) * push, ((e.y - st.y) / d) * push);
      }
    };
    switch (h.kit.id) {
      case 'wizard':
        blast(54, 38, 'arcane', 260, 0xb98bff);
        s.sfx('nova');
        break;
      case 'knight':
        blast(46, 30, 'physical', 520, 0xffe08a);
        for (const e of s.enemies.inCircle(st.x, st.y, 46, []).slice()) if (!e.def.boss) s.enemies.freeze(e, 0.6);
        s.fx.shake(4);
        s.sfx('smash');
        break;
      case 'ranger': {
        const b = h.kit.bolt;
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2;
          s.combat.firePlayer('magic_missile', st.x, st.y - 9, ang, { speed: b.speed, dmg: b.dmg * 1.4 * power, r: b.r, life: b.life, pierce: 2, homing: 0, texture: 'p_missile', element: b.element, hd: [b.row, b.scale] });
        }
        s.sfx('volley');
        break;
      }
      case 'necro':
        s.summon('skeleton', st.x, st.y, 3, 12 * power, 12);
        s.sfx('raise');
        break;
    }
    s.fx.text(st.x, st.y - 30, def.name, PLAYER_CSS[Math.max(1, this.session.players.findIndex((p) => p.id === h.peer.id)) % 4], true);
  }

  /** Every hero still standing, host included. */
  private standing(): PlayerState[] {
    const out: PlayerState[] = [];
    if (!this.hostDown && this.hostSt.alive) out.push(this.hostSt);
    for (const h of this.heroes) if (!h.down) out.push(h.st);
    return out;
  }

  others(): PlayerState[] {
    return this.heroes.filter((h) => !h.down).map((h) => h.st);
  }

  /** Point the scene's `player` at the hero this enemy hunts (nearest standing hero, re-picked every ~0.6 s). */
  focus(e: Enemy | null): void {
    if (!e) {
      this.s.player = this.hostSt;
      return;
    }
    let pick = this.targets.get(e.id);
    const now = this.s.runTime;
    if (!pick || now > pick.t || !pick.st.alive || this.isDown(pick.st)) {
      const options = this.standing();
      let best = this.hostSt;
      let bd = Infinity;
      for (const st of options) {
        const d = (st.x - e.x) ** 2 + (st.y - e.y) ** 2;
        if (d < bd) {
          bd = d;
          best = st;
        }
      }
      pick = { st: best, t: now + 0.5 + Math.random() * 0.3 };
      this.targets.set(e.id, pick);
    }
    this.s.player = pick.st;
  }

  private isDown(st: PlayerState): boolean {
    if (st === this.hostSt) return this.hostDown;
    return !!this.heroes.find((h) => h.st === st)?.down;
  }

  /** A remote hero takes a hit. Returns true if it landed. */
  hurt(st: PlayerState, amount: number, fromX: number, fromY: number): boolean {
    const h = this.heroes.find((x) => x.st === st);
    if (!h || h.down || st.invulnT > 0 || h.dashing) return false;
    st.hp -= amount;
    st.invulnT = 0.7;
    st.hitT = 0.28;
    this.s.gore.playerHit(st.x, st.y, fromX, fromY, amount);
    if (st.hp <= 0) this.drop(h);
    return true;
  }

  private drop(h: RemoteHero) {
    const s = this.s;
    if (s.lives > 0) {
      s.lives--;
      h.st.hp = h.kit.maxHp;
      h.st.invulnT = 3;
      s.fx.burst(h.st.x, h.st.y - 10, 0xffffff, 50, 180, 0.6, 2);
      s.callout(s.lives > 0 ? `${h.peer.name} LOST A LIFE · ${s.lives} LEFT` : `${h.peer.name} USED THE LAST LIFE!`, 'warn');
      s.sfx('nova');
      return;
    }
    h.down = true;
    h.st.hp = 0;
    h.st.alive = false;
    h.reviveT = 0;
    s.fx.burst(h.st.x, h.st.y - 10, 0x9b5cff, 40, 140, 0.8, 2);
    s.callout(`${h.peer.name} IS DOWN! STAND OVER THEM TO REVIVE`, 'warn');
    s.sfx('death');
    this.checkWipe();
  }

  /** The host hit 0 with no lives left. If a teammate still stands, the host is merely down. */
  downHost(): boolean {
    if (!this.heroes.some((h) => !h.down)) return false;
    this.hostDown = true;
    this.hostReviveT = 0;
    this.hostSt.hp = 0;
    this.s.callout('YOU ARE DOWN! A TEAMMATE CAN REVIVE YOU', 'warn');
    this.s.sfx('death');
    return true;
  }

  private checkWipe() {
    if (this.hostDown && !this.heroes.some((h) => !h.down)) {
      this.hostDown = false;
      this.s.wipeOut();
    }
  }

  healHero(st: PlayerState, frac: number): void {
    const h = this.heroes.find((x) => x.st === st);
    if (h && !h.down) st.hp = Math.min(h.kit.maxHp, st.hp + h.kit.maxHp * frac);
  }

  /** All standing heroes (host first), for pickups. */
  all(): PlayerState[] {
    return this.standing();
  }

  // ───────── per frame ─────────
  update(dt: number): void {
    const s = this.s;
    const now = Date.now();
    // Guests who left the room.
    for (const h of this.heroes.slice()) {
      const inRoom = this.session.players.some((p) => p.id === h.peer.id);
      if (!inRoom || now - h.heard > 15000) this.removeHero(h);
    }
    const dmgScale = s.stats().spellPower * (1 + 0.06 * (s.build.level - 1));
    for (const h of this.heroes) {
      const st = h.st;
      st.invulnT -= dt;
      const ox = st.x;
      const oy = st.y;
      st.x += (h.tx - st.x) * Math.min(1, dt * 14);
      st.y += (h.ty - st.y) * Math.min(1, dt * 14);
      h.moving = Math.hypot(st.x - ox, st.y - oy) > dt * 10;
      if (h.down) {
        // Revive: any standing hero over them for 2 s.
        const helper = this.standing().some((o) => Math.hypot(o.x - st.x, o.y - st.y) < REVIVE_RADIUS);
        h.reviveT = helper ? h.reviveT + dt : Math.max(0, h.reviveT - dt);
        if (h.reviveT >= REVIVE_TIME) {
          h.down = false;
          st.alive = true;
          st.hp = h.kit.maxHp * 0.4;
          st.invulnT = 2;
          s.callout(`${h.peer.name} IS BACK!`, 'big');
          s.sfx('heal');
        }
      } else if (h.firing && st.alive) {
        h.fireT -= dt;
        if (h.fireT <= 0) {
          const b = h.kit.bolt;
          h.fireT = 1 / b.rate;
          const ang = Math.atan2(h.aimY, h.aimX);
          s.combat.firePlayer('magic_missile', st.x + h.aimX * 6, st.y - 9 + h.aimY * 6, ang, {
            speed: b.speed, dmg: b.dmg * dmgScale, r: b.r, life: b.life, pierce: b.pierce, homing: b.homing,
            texture: 'p_missile', element: b.element, hd: [b.row, b.scale],
          });
        }
      }
      // Draw on the host's screen too.
      if (h.firing || !h.moving) h.dir = dir8(h.aimX, h.aimY);
      else h.dir = dir8(st.x - ox, st.y - oy);
      this.drawHero(h, s.runTime);
    }
    // The host can be revived by a teammate too.
    this.hostRing.clear();
    this.hostRing.lineStyle(1, PLAYER_COLORS[0], 0.85);
    this.hostRing.strokeEllipse(Math.round(this.hostSt.x), Math.round(this.hostSt.y), 16, 8);
    if (this.hostDown) {
      const p = this.hostSt;
      const helper = this.heroes.some((h) => !h.down && Math.hypot(h.st.x - p.x, h.st.y - p.y) < REVIVE_RADIUS);
      this.hostReviveT = helper ? this.hostReviveT + dt : Math.max(0, this.hostReviveT - dt);
      this.drawRevive(this.hostRing, p.x, p.y, this.hostReviveT);
      if (this.hostReviveT >= REVIVE_TIME) {
        this.hostDown = false;
        p.hp = s.stats().maxHealth * 0.4;
        p.invulnT = 2;
        s.callout('BACK ON YOUR FEET!', 'big');
        s.sfx('heal');
      }
    }
    this.checkWipe();
    this.snapT -= dt;
    if (this.snapT <= 0) {
      this.snapT = 1 / SNAP_HZ;
      this.sendSnapshot();
    }
  }

  private drawRevive(g: Phaser.GameObjects.Graphics, x: number, y: number, t: number) {
    g.lineStyle(1, 0xffe08a, 0.5);
    g.strokeEllipse(x, y, REVIVE_RADIUS * 2, REVIVE_RADIUS * 1.2);
    if (t > 0) {
      g.lineStyle(2, 0x7dff9a, 0.9);
      g.beginPath();
      g.arc(x, y - 30, 6, -Math.PI / 2, -Math.PI / 2 + (t / REVIVE_TIME) * Math.PI * 2);
      g.strokePath();
    }
  }

  private drawHero(h: RemoteHero, t: number) {
    const st = h.st;
    if (st.hitT) st.hitT = Math.max(0, st.hitT - this.s.game.loop.delta / 1000);
    const res = applyHd(h.sprite, h.kit.atlas, { dir: h.dir, moving: h.moving, t, pose: heroPose(h.dashing, st.hitT ?? 0, h.firing), west: h.aimX < 0 }, 1, this.s.hdArt || true);
    h.sprite.setPosition(Math.round(st.x), Math.round(st.y - (res?.bob ?? 0))).setDepth(st.y);
    h.sprite.setAlpha(st.invulnT > 0 && Math.floor(st.invulnT * 20) % 2 === 0 ? 0.4 : 1).setAngle(h.down ? 90 : h.sprite.angle);
    if (h.down) h.sprite.setTint(0x777788);
    else h.sprite.clearTint();
    h.shadow.setPosition(Math.round(st.x), Math.round(st.y));
    h.label.setPosition(Math.round(st.x), Math.round(st.y - 26));
    h.ring.clear();
    const slot = Math.max(1, this.session.players.findIndex((p) => p.id === h.peer.id));
    h.ring.lineStyle(1, PLAYER_COLORS[slot % 4], 0.85);
    h.ring.strokeEllipse(Math.round(st.x), Math.round(st.y), 16, 8);
    if (h.down) this.drawRevive(h.ring, st.x, st.y, h.reviveT);
  }

  // ───────── events for the guests ─────────
  sfx(name: string): void {
    this.sfxThisSnap.add(name);
  }

  say(key: string): void {
    this.events.push({ k: 'say', n: key });
  }

  kill(e: Enemy, element: string | null, overkill: boolean): void {
    if (this.events.length > 120) return;
    this.events.push({ k: 'kill', x: Math.round(e.x), y: Math.round(e.y), d: ENEMY_IDS.indexOf(e.def.id), s: e.skin ? SKIN_KEYS.indexOf(e.skin) : -1, el: element, o: overkill });
  }

  // ───────── snapshot ─────────
  private sendSnapshot() {
    const s = this.s;
    const e: number[] = [];
    for (const en of s.enemies.list) {
      if (!en.active) continue;
      const spr = en.sprite;
      const flags = (en.flashT > 0 ? 1 : 0) | (en.frozenT > 0 ? 2 : 0) | (en.burnT > 0 ? 4 : 0) | (en.pile ? 8 : 0) | (en.elite ? 16 : 0) | (spr.alpha < 0.6 ? 32 : 0) | (spr.flipX ? 64 : 0);
      const spawnScale = en.spawnT > 0 ? Math.max(0.3, 1 - en.spawnT * 1.6) : 1;
      e.push(en.id, ENEMY_IDS.indexOf(en.def.id), en.skin ? SKIN_KEYS.indexOf(en.skin) : -1, Math.round(en.x), Math.round(en.y), Math.round(en.y - spr.y),
        en.nd ?? 4, en.np ?? -1, flags, Math.round(en.scale * spawnScale * 10));
    }
    const p: number[] = [];
    for (const pr of s.combat.projs) {
      if (!pr.active || !pr.sprite.visible) continue;
      const ti = TEX_KEYS.indexOf(pr.sprite.texture.key);
      if (ti < 0) continue;
      p.push(Math.round(pr.sprite.x), Math.round(pr.sprite.y), Math.round(pr.sprite.rotation * 100), ti, (Number(pr.sprite.frame.name) || 0) + (pr.sprite.flipY ? 1000 : 0), Math.round(pr.sprite.scaleX * 100));
    }
    const k: number[] = [];
    for (const pk of s.pickups) {
      if (!pk.active) continue;
      let f = pk.sprite.texture.key === 'hdpickups' ? Number(pk.sprite.frame.name) : -1;
      if (f < 0) f = pk.kind === 'heart' ? 0 : pk.kind === 'gold' ? 1 : pk.kind === 'item' ? 5 : pk.value >= 10 ? 4 : pk.value >= 5 ? 3 : 2;
      k.push(Math.round(pk.x), Math.round(pk.sprite.y), f);
      if (k.length > 600) break;
    }
    const a: number[] = [];
    for (const an of s.livestock.list) if (an.active) a.push(Math.round(an.x), Math.round(an.y), (an.kind === 'cow' ? 0 : 1) + 2 * (an.dir ?? 4) + 16 * Math.max(0, Math.min(10, Math.ceil((an.hp / an.maxHp) * 10))));
    const host = this.hostSt;
    const hh = this.session.players[0];
    const h: HeroRow[] = [[this.session.id, Math.round(host.x), Math.round(host.y), Math.round(host.hp), Math.round(s.stats().maxHealth), this.hostDown ? 1 : 0, s.playerDir, poseCode(host.dashT > 0, host.hitT ?? 0, !!s.lastFrame?.firing), 0, hh?.name ?? 'HOST']];
    for (const r of this.heroes) h.push([r.peer.id, Math.round(r.st.x), Math.round(r.st.y), Math.round(r.st.hp), r.kit.maxHp, r.down ? 1 : 0, r.dir, poseCode(r.dashing, r.st.hitT ?? 0, r.firing), HERO_IDS.indexOf(r.kit.id), r.peer.name]);
    const hud = { ...(s.lastHud ?? {}), slots: undefined, mu: audio.musicState().track } as Record<string, unknown>;
    for (const n of this.sfxThisSnap) this.events.push({ k: 'sfx', n });
    this.sfxThisSnap.clear();
    // Props and barrels barely change: refresh them a few times a second. Trap states go every time.
    this.snapN = (this.snapN + 1) % 3;
    const z = this.snapN === 0 ? s.hazards.mirror() : undefined;
    const r = s.hazards.runeStates();
    this.session.send('snap', { s: { ts: Date.now(), wave: s.wave, arena: s.arenaKey, hud, e, p, k, a, h, ev: this.events, z, r: r.length ? r : undefined } });
    this.events = [];
  }

  end(data: Record<string, unknown>): void {
    this.sendSnapshot();
    this.session.send('end', { d: data });
  }

  destroy(): void {
    for (const u of this.unsub) u();
    for (const h of this.heroes.slice()) {
      h.sprite.destroy();
      h.shadow.destroy();
      h.label.destroy();
      h.ring.destroy();
    }
    this.heroes = [];
    this.hostRing.destroy();
    this.s.player = this.hostSt;
  }
}

/** Snapshot pose code: 0 idle/walk, 1 firing, 2 dodging, 3 hit. */
function poseCode(dashing: boolean, hitT: number, firing: boolean): number {
  return dashing ? 2 : hitT > 0 ? 3 : firing ? 1 : 0;
}

function heroPose(dashing: boolean, hitT: number, firing: boolean): number {
  return dashing ? POSE_DODGE : hitT > 0 ? POSE_HIT : firing ? 0 : -1;
}
