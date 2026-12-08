import { applyHd, dir8 } from '../art/hd';
/**
 * Summoned allies: raised skeletons and forest wolves. They hunt the nearest
 * enemy, bite on contact and crumble when their time runs out. Enemies ignore
 * them (allies are a damage tool, not tanks), which keeps the horde on you.
 */
import Phaser from 'phaser';
import { ARENA } from '../config/balance';
import type { Combat } from './combat';
import type { EnemySystem } from './enemies';
import type { World } from './world';

const MAX_ALLIES = 40;
const W = ARENA.width;
const H = ARENA.height;
const WX = ARENA.wallX;
const WT = ARENA.wallTop;
const WB = ARENA.wallBottom;

interface Ally {
  active: boolean;
  kind: 'skeleton' | 'wolf';
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  life: number;
  cd: number;
  anim: number;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
}

export class AllySystem {
  private list: Ally[] = [];

  constructor(private w: World, private enemies: EnemySystem, private combat: Combat) {
    for (let i = 0; i < MAX_ALLIES; i++) {
      const shadow = w.phaser.add.image(0, 0, 'shadow').setVisible(false).setAlpha(0.4).setDepth(1);
      const sprite = w.phaser.add.sprite(0, 0, 'skeleton', 0).setOrigin(0.5, 0.92).setVisible(false);
      this.list.push({ active: false, kind: 'skeleton', x: 0, y: 0, vx: 0, vy: 0, dmg: 0, life: 0, cd: 0, anim: 0, sprite, shadow });
    }
  }

  get count(): number {
    return this.list.filter((a) => a.active).length;
  }

  spawn(kind: Ally['kind'], x: number, y: number, n: number, dmg: number, life: number): void {
    this.w.sfx(kind === 'wolf' ? 'howl' : 'raise');
    for (let i = 0; i < n; i++) {
      let a = this.list.find((al) => !al.active);
      if (!a) a = this.list.reduce((m, al) => (al.life < m.life ? al : m));
      const ang = (i / Math.max(1, n)) * Math.PI * 2;
      Object.assign(a, { active: true, kind, x: Phaser.Math.Clamp(x + Math.cos(ang) * 16, WX + 6, W - WX - 6), y: Phaser.Math.Clamp(y + Math.sin(ang) * 12, WT + 10, H - WB - 2), vx: 0, vy: 0, dmg, life: life + Math.random(), cd: 0, anim: Math.random() });
      a.sprite.setTexture(kind === 'wolf' ? 'wolf' : 'skeleton', 0).setVisible(true).setTint(kind === 'wolf' ? 0xffffff : 0x9affc8).setAlpha(1);
      a.shadow.setVisible(true);
      this.w.fx.burst(a.x, a.y - 6, kind === 'wolf' ? 0x8ae050 : 0x7aff8a, 10, 50, 0.4);
    }
  }

  clear(): void {
    for (const a of this.list) {
      a.active = false;
      a.sprite.setVisible(false);
      a.shadow.setVisible(false);
    }
  }

  update(dt: number): void {
    const p = this.w.player;
    for (const a of this.list) {
      if (!a.active) continue;
      a.life -= dt;
      a.cd -= dt;
      a.anim += dt;
      if (a.life <= 0) {
        a.active = false;
        a.sprite.setVisible(false);
        a.shadow.setVisible(false);
        this.w.fx.burst(a.x, a.y - 6, a.kind === 'wolf' ? 0x8ae050 : 0xece4cc, 8, 40);
        continue;
      }
      const speed = a.kind === 'wolf' ? 115 : 70;
      const target = this.enemies.nearest(a.x, a.y, 180);
      let tx: number;
      let ty: number;
      if (target) {
        tx = target.x;
        ty = target.y;
        const d = Math.hypot(tx - a.x, ty - a.y);
        if (d < target.radius + 7 && a.cd <= 0) {
          a.cd = a.kind === 'wolf' ? 0.45 : 0.6;
          this.combat.hit(target, a.dmg, a.kind === 'wolf' ? 'nature' : 'dark', a.kind === 'wolf' ? 'summon_wolves' : 'raise_skeletons', (tx - a.x) * 2, (ty - a.y) * 2, false);
        }
      } else {
        // Heel: orbit the wizard.
        const ang = a.anim * 1.2 + this.list.indexOf(a);
        tx = p.x + Math.cos(ang) * 26;
        ty = p.y + Math.sin(ang) * 18;
      }
      const dx = tx - a.x;
      const dy = ty - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const sp = d < 6 ? 0 : speed;
      a.vx += ((dx / d) * sp - a.vx) * Math.min(1, dt * 10);
      a.vy += ((dy / d) * sp - a.vy) * Math.min(1, dt * 10);
      a.x = Phaser.Math.Clamp(a.x + a.vx * dt, WX + 6, W - WX - 6);
      a.y = Phaser.Math.Clamp(a.y + a.vy * dt, WT + 10, H - WB - 2);
      const moving = Math.abs(a.vx) + Math.abs(a.vy) > 8;
      const hd = applyHd(a.sprite, a.kind === 'wolf' ? 'wolf' : 'skeleton', { dir: moving ? dir8(a.vx, a.vy) : 4, moving, t: a.anim, pose: -1, west: a.vx < 0 }, 1, this.w.hdArt);
      if (!hd) a.sprite.setFrame(moving ? Math.floor(a.anim * 9) % 2 : 0).setFlipX(a.vx < 0).setScale(1);
      a.sprite
        .setPosition(Math.round(a.x), Math.round(a.y - (hd?.bob ?? 0)))
        .setDepth(a.y)
        .setAlpha(a.life < 1.5 && Math.floor(a.life * 10) % 2 === 0 ? 0.4 : 1);
      a.shadow.setPosition(Math.round(a.x), Math.round(a.y));
    }
  }
}
