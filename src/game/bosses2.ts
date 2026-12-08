/**
 * Phase 2 bosses: the Black Knight, the Ancient Dragon and the Mad King.
 * The King is a three-phase fight:
 *   1. On his throne behind a golden barrier, commanding his army — fell his
 *      four captains to break it.
 *   2. In enchanted armour — charges, three-hit sword combos, shockwave slams.
 *   3. Corrupted by forbidden magic — spirals, void beams, rifts and novas.
 */
import { ARENA } from '../config/balance';
import { drawCone, inCone } from './behaviors2';
import type { EnemySystem } from './enemies';
import type { Enemy } from './types';
import type { World } from './world';

const W = ARENA.width;
const H = ARENA.height;
const WX = ARENA.wallX;
const WT = ARENA.wallTop;
const WB = ARENA.wallBottom;

function set(e: Enemy, s: string) {
  e.state = s;
  e.stateT = 0;
}

function phase2(w: World, e: Enemy, line: string) {
  e.phase = 2;
  set(e, 'enrage');
  e.invuln = true;
  w.callout(line, 'warn');
  w.sfx('boss_roar');
  w.fx.shake(6);
  w.fx.burst(e.x, e.y - 14, 0xff3040, 40, 140, 0.7, 2);
}

function arc(g: Phaser.GameObjects.Graphics, x: number, y: number, ang: number, half: number, r: number, f: number) {
  drawCone(g, x, y, ang, half, r, 0xff3040, 0.1 + f * 0.25);
}

function ring(sys: EnemySystem, x: number, y: number, n: number, speed: number, dmg: number, tex = 'p_bullet', offset = 0) {
  for (let k = 0; k < n; k++) sys.combat.enemyShot(x, y, offset + (k / n) * Math.PI * 2, speed, dmg, tex);
}

export function updateBoss2(sys: EnemySystem, w: World, e: Enemy, dt: number, dx: number, dy: number, dist: number): void {
  if (e.def.id === 'black_knight') blackKnight(sys, w, e, dt, dx, dy, dist);
  else if (e.def.id === 'ancient_dragon') ancientDragon(sys, w, e, dt, dx, dy, dist);
  else if (e.def.id === 'mad_king') madKing(sys, w, e, dt, dx, dy, dist);
}

// ───────────────────────── BLACK KNIGHT ─────────────────────────
function blackKnight(sys: EnemySystem, w: World, e: Enemy, dt: number, dx: number, dy: number, dist: number) {
  const P = e.def.params!;
  const p = w.player;
  const nx = dx / dist;
  const ny = dy / dist;
  const p2 = e.phase === 2;
  if (e.state === 'intro') {
    e.vx = (W / 2 - e.x) * 1.2;
    e.vy = 50;
    if (e.y > 64) {
      e.invuln = false;
      set(e, 'advance');
      e.timer = 1.4;
    }
    return;
  }
  if (e.phase === 1 && e.hp < e.maxHp * 0.5) {
    phase2(w, e, 'THE BLACK KNIGHT DRAWS HIS SECOND BLADE!');
    return;
  }
  switch (e.state) {
    case 'enrage':
      e.vx = 0;
      e.vy = 0;
      if (e.stateT > 1.1) {
        e.invuln = false;
        for (let i = 0; i < 4; i++) sys.combat.spawnZone('knight', i < 2 ? WX + 30 : W - WX - 30, i % 2 ? H - 40 : 50, 'warp', null, false, 0.8, 0.9);
        w.callout('TO ARMS!', 'warn');
        set(e, 'advance');
        e.timer = 1;
      }
      return;
    case 'advance': {
      e.vx = nx * e.speed * (p2 ? 1.25 : 1);
      e.vy = ny * e.speed * (p2 ? 1.25 : 1);
      e.timer -= dt;
      if (dist < 70 && e.timer < 1.2) {
        set(e, 'sweep_prep');
        e.tx = Math.atan2(dy, dx);
        e.count = p2 ? 2 : 1;
      } else if (e.timer <= 0) {
        set(e, 'charge_prep');
        e.count = p2 ? 3 : 1;
      }
      return;
    }
    case 'sweep_prep': {
      e.vx = 0;
      e.vy = 0;
      const g = w.telegraph();
      arc(g, e.x, e.y - 4, e.tx, 1.25, 72, Math.min(1, e.stateT / 0.6));
      if (e.stateT > 0.6) {
        if (inCone(p.x, p.y, e.x, e.y - 4, e.tx, 1.25, 72)) w.damagePlayer(P.sweepDamage * e.dmgMult, e.x, e.y);
        else if (inCone(p.x, p.y, e.x, e.y - 4, e.tx, 1.5, 90)) w.addPanic(8);
        w.fx.cone(e.x, e.y - 8, e.tx, 2.4, 0xd8d8f0, 20, 160, 0.25);
        w.sfx('smash');
        w.fx.shake(3);
        e.count--;
        if (e.count > 0) {
          set(e, 'sweep_prep');
          e.tx = Math.atan2(p.y - e.y, p.x - e.x);
        } else {
          set(e, 'advance');
          e.timer = p2 ? 1.6 : 2.6;
        }
      }
      return;
    }
    case 'charge_prep': {
      e.vx = 0;
      e.vy = 0;
      if (e.stateT < 0.5) {
        e.tx = p.x;
        e.ty = p.y;
      }
      const ang = Math.atan2(e.ty - e.y, e.tx - e.x);
      const g = w.telegraph();
      g.lineStyle(14, 0xff3040, 0.12 + Math.min(1, e.stateT / 0.8) * 0.3);
      g.lineBetween(e.x, e.y - 4, e.x + Math.cos(ang) * 400, e.y - 4 + Math.sin(ang) * 400);
      if (e.stateT > 0.8) {
        e.sx = Math.cos(ang);
        e.sy = Math.sin(ang);
        set(e, 'charge');
        w.sfx('dash');
      }
      return;
    }
    case 'charge': {
      e.vx = e.sx * P.chargeSpeed;
      e.vy = e.sy * P.chargeSpeed;
      if (Math.random() < dt * 40) w.fx.spawn(e.x, e.y, -e.sx * 40, -10, 0x5a6070, 0.3, 2);
      if (Math.hypot(p.x - e.x, p.y - e.y) < e.radius + p.radius + 4 && e.attackCd <= 0) {
        if (w.damagePlayer(P.chargeDamage * e.dmgMult, e.x, e.y)) e.attackCd = 1;
      }
      const wall = e.x <= WX + e.radius + 1 || e.x >= W - WX - e.radius - 1 || e.y <= WT + e.radius + 1 || e.y >= H - WB - 3;
      if (wall || e.stateT > 1.4) {
        e.count--;
        w.fx.shake(wall ? 5 : 2);
        if (wall) {
          w.sfx('smash');
          w.fx.burst(e.x, e.y - 8, 0xfff2b0, 16, 80);
        }
        if (e.count > 0) set(e, 'charge_prep');
        else set(e, wall ? 'stunned' : 'advance');
        e.timer = 2.4;
      }
      return;
    }
    case 'stunned':
      // Shield down — the window to punish him.
      e.vx = 0;
      e.vy = 0;
      if (Math.random() < dt * 12) w.fx.spawn(e.x + (Math.random() - 0.5) * 14, e.y - 30, 0, -10, 0xffe066, 0.3);
      if (e.stateT > (p2 ? 1.2 : 1.8)) {
        set(e, 'advance');
        e.timer = 2;
      }
      return;
  }
}

// ───────────────────────── ANCIENT DRAGON ─────────────────────────
function ancientDragon(sys: EnemySystem, w: World, e: Enemy, dt: number, dx: number, dy: number, dist: number) {
  const P = e.def.params!;
  const p = w.player;
  const nx = dx / dist;
  const ny = dy / dist;
  const p2 = e.phase === 2;
  if (e.state === 'intro') {
    e.vx = (W / 2 - e.x) * 1.2;
    e.vy = 40;
    if (e.y > 60) {
      e.invuln = false;
      set(e, 'circle');
      e.timer = 1.5;
    }
    return;
  }
  if (e.phase === 1 && e.hp < e.maxHp * 0.5 && e.airborne <= 0) {
    phase2(w, e, 'THE ANCIENT DRAGON IS ENRAGED!');
    return;
  }
  switch (e.state) {
    case 'enrage':
      e.vx = 0;
      e.vy = 0;
      if (e.stateT > 1.1) {
        e.invuln = false;
        set(e, 'rain');
        e.count = 0;
      }
      return;
    case 'circle': {
      const radial = dist > 150 ? 1 : dist < 110 ? -1 : 0;
      e.vx = (nx * radial - ny * 0.8) * e.speed;
      e.vy = (ny * radial + nx * 0.8) * e.speed * 0.7;
      if (e.y < 50) e.vy = Math.abs(e.vy) + 20;
      e.timer -= dt;
      if (e.timer <= 0) {
        const r = w.rng.ai.next();
        set(e, r < 0.45 ? 'breath_prep' : r < 0.75 ? 'ascend' : 'rain');
        e.count = 0;
        e.tx = Math.atan2(dy, dx) - (p2 ? 1.6 : 0.9);
        e.sx = e.x;
        e.sy = e.y;
      }
      return;
    }
    case 'breath_prep': {
      e.vx = 0;
      e.vy = 0;
      const g = w.telegraph();
      const sweep = p2 ? 3.2 : 1.8;
      drawCone(g, e.x, e.y, e.tx + sweep / 2, sweep / 2 + 0.35, 170, 0xff8a1c, 0.05 + Math.min(1, e.stateT / 0.9) * 0.12);
      if (Math.random() < dt * 40) w.fx.spawn(e.x + Math.cos(e.tx) * 16, e.y - 20, 0, -20, 0xffd060, 0.3);
      if (e.stateT > 0.9) {
        set(e, 'breath');
        w.sfx('breath');
        w.sfx('cast_fire');
        e.timer3 = 0;
      }
      return;
    }
    case 'breath': {
      e.vx = 0;
      e.vy = 0;
      const sweep = p2 ? 3.2 : 1.8;
      const dur = 2;
      const ang = e.tx + (e.stateT / dur) * sweep;
      const g = w.telegraph();
      drawCone(g, e.x, e.y, ang, 0.35, 170, 0xff5a10, 0.2);
      w.fx.cone(e.x + Math.cos(ang) * 16, e.y - 14, ang, 0.7, Math.random() < 0.4 ? 0xffd060 : 0xff6a1c, 8, 340, 0.45, 2);
      e.timer3 -= dt;
      if (e.timer3 <= 0) {
        e.timer3 = 0.2;
        if (inCone(p.x, p.y, e.x, e.y, ang, 0.35, 170)) w.damagePlayer(P.breathDps * 0.5 * e.dmgMult, e.x, e.y);
        // Burning ground trails behind the sweep.
        const r = 70 + w.rng.ai.next() * 80;
        const gx = e.x + Math.cos(ang - 0.25) * r;
        const gy = e.y + Math.sin(ang - 0.25) * r;
        if (gx > WX && gx < W - WX && gy > WT && gy < H - WB) sys.combat.addZone({ kind: 'fire_ground', x: gx, y: gy, r: 18, dur: 5, dmg: 10 * e.dmgMult });
      }
      if (e.stateT > dur) {
        set(e, 'circle');
        e.timer = p2 ? 1.6 : 2.4;
      }
      return;
    }
    case 'ascend':
      e.vx = 0;
      e.vy = 0;
      e.airborne = Math.min(220, e.stateT * 280);
      if (e.stateT > 0.8) {
        set(e, 'shadow');
        e.sx = p.x;
        e.sy = p.y;
        w.callout('LOOK UP!', 'warn');
      }
      return;
    case 'shadow': {
      // A shadow tracks you, then locks — move!
      if (e.stateT < 1.3) {
        e.sx += (p.x - e.sx) * Math.min(1, dt * 3);
        e.sy += (p.y - e.sy) * Math.min(1, dt * 3);
      }
      e.x = e.sx;
      e.y = e.sy;
      e.airborne = 220;
      const g = w.telegraph();
      const f = Math.min(1, e.stateT / 1.8);
      g.fillStyle(0x000000, 0.2 + f * 0.35);
      g.fillEllipse(e.sx, e.sy, 104 * f + 20, 80 * f + 16);
      g.lineStyle(2, 0xff3040, 0.4 + f * 0.6);
      g.strokeEllipse(e.sx, e.sy, 104, 80);
      if (e.stateT > 1.8) {
        e.airborne = 0;
        const ddx = (p.x - e.sx) / 52;
        const ddy = (p.y - e.sy) / 40;
        if (ddx * ddx + ddy * ddy <= 1) w.damagePlayer(P.diveDamage * e.dmgMult, e.sx, e.sy);
        else if (ddx * ddx + ddy * ddy <= 1.8) w.addPanic(10);
        w.fx.burst(e.x, e.y, 0xff8a1c, 50, 200, 0.6, 2);
        w.fx.shake(8);
        w.sfx('explosion');
        ring(sys, e.x, e.y - 8, p2 ? 18 : 12, 90, 14 * e.dmgMult);
        set(e, 'land');
      }
      return;
    }
    case 'land':
      e.vx = 0;
      e.vy = 0;
      if (e.stateT > 1.1) {
        set(e, 'circle');
        e.timer = 1.8;
      }
      return;
    case 'rain': {
      e.vx = -ny * e.speed * 0.6;
      e.vy = nx * e.speed * 0.4;
      e.timer2 -= dt;
      const n = p2 ? 16 : 10;
      if (e.timer2 <= 0 && e.count < n) {
        e.timer2 = 0.22;
        e.count++;
        const x = Math.max(WX + 16, Math.min(W - WX - 16, p.x + (w.rng.ai.next() - 0.5) * 160));
        const y = Math.max(WT + 16, Math.min(H - WB - 8, p.y + (w.rng.ai.next() - 0.5) * 110));
        sys.combat.addZone({ kind: 'smash', x, y, r: 20, dur: 1, dmg: 18 * e.dmgMult, owner: -1 });
      }
      if (e.count >= n && e.stateT > n * 0.22 + 1) {
        set(e, 'circle');
        e.timer = 2;
      }
      return;
    }
  }
}

// ───────────────────────── THE MAD KING ─────────────────────────
function madKing(sys: EnemySystem, w: World, e: Enemy, dt: number, dx: number, dy: number, dist: number) {
  const p = w.player;
  const nx = dx / dist;
  const ny = dy / dist;
  const g = w.telegraph();

  if (e.state === 'intro') {
    // Takes the throne at the top of the hall; the barrier rises; the captains take the field.
    e.invuln = true;
    e.vx = (W / 2 - e.x) * 2;
    e.vy = (54 - e.y) * 2;
    if (e.stateT > 1.6) {
      e.phase = 1;
      set(e, 'throne');
      const spots: [number, number][] = [[70, 70], [W - 70, 70], [70, H - 50], [W - 70, H - 50]];
      for (const [x, y] of spots) {
        const c = sys.spawnEnemy('king_captain', x, y, { required: true, champion: false });
        c.inside = true;
        c.ownerId = e.id;
        w.fx.burst(x, y - 8, 0xffc83d, 20, 80);
      }
      w.callout('BREAK THE BARRIER: SLAY THE FOUR CAPTAINS!', 'warn');
      e.timer = 4;
      e.timer2 = 8;
    }
    return;
  }

  // Phase 1 — the throne.
  if (e.state === 'throne') {
    e.vx = (W / 2 - e.x) * 2;
    e.vy = (54 - e.y) * 2;
    e.invuln = true;
    const pulse = 0.5 + Math.sin(e.age * 4) * 0.2;
    g.lineStyle(2, 0xffc83d, pulse);
    g.strokeEllipse(e.x, e.y - 12, 54, 58);
    g.fillStyle(0xffc83d, 0.08);
    g.fillEllipse(e.x, e.y - 12, 54, 58);
    const captains = sys.list.filter((o) => o.active && o.def.id === 'king_captain');
    for (const c of captains) {
      g.lineStyle(1, 0xffc83d, 0.35);
      g.lineBetween(e.x, e.y - 12, c.x, c.y - 10);
    }
    e.timer -= dt;
    e.timer2 -= dt;
    if (e.timer <= 0) {
      // Royal decree: a fan of golden bolts.
      e.timer = 4.2;
      const base = Math.atan2(p.y - e.y + 12, p.x - e.x);
      for (let i = 0; i < 7; i++) sys.combat.enemyShot(e.x, e.y - 14, base + (i - 3) * 0.16, 110, 12 * e.dmgMult, 'p_bullet', { style: 'fire_big' });
      w.sfx('curse');
    }
    if (e.timer2 <= 0) {
      e.timer2 = 10;
      w.callout('GUARDS! SEIZE HIM!', 'warn');
      const gate = w.rng.ai.next() < 0.5 ? WX + 10 : W - WX - 10;
      const leader = sys.spawnEnemy('royal_guard', gate, H / 2, {});
      leader.squad = leader.id;
      for (let i = 1; i < 4; i++) {
        const m = sys.spawnEnemy('royal_guard', gate, H / 2 + i * 10, { required: false });
        m.squad = leader.id;
        m.sx = -16 * Math.ceil(i / 2);
        m.sy = (i % 2 ? -1 : 1) * 14;
      }
    }
    if (!captains.length) {
      w.callout('THE BARRIER FALLS!', 'big');
      w.fx.flash(0xffc83d, 0.6, 300);
      w.fx.burst(e.x, e.y - 12, 0xffc83d, 60, 200, 0.8, 2);
      w.sfx('boss_roar');
      w.fx.shake(6);
      e.phase = 2;
      e.invuln = false;
      set(e, 'step_down');
    }
    return;
  }

  // Phase 2 — enchanted armour.
  if (e.phase === 2) {
    const sp = e.speed;
    switch (e.state) {
      case 'step_down':
        e.vx = 0;
        e.vy = 40;
        if (e.stateT > 1) {
          set(e, 'stalk');
          e.timer = 1.5;
        }
        return;
      case 'stalk':
        e.vx = nx * sp;
        e.vy = ny * sp;
        e.timer -= dt;
        if (dist < 64 && e.timer < 1) {
          set(e, 'combo');
          e.count = 3;
          e.tx = Math.atan2(dy, dx);
        } else if (e.timer <= 0) {
          set(e, w.rng.ai.next() < 0.5 ? 'charge_prep' : 'slam');
        }
        return;
      case 'combo': {
        e.vx = nx * sp * 0.4;
        e.vy = ny * sp * 0.4;
        const tele = 0.5;
        arc(g, e.x, e.y - 4, e.tx, 1.1, 70, Math.min(1, e.stateT / tele));
        if (e.stateT > tele) {
          if (inCone(p.x, p.y, e.x, e.y - 4, e.tx, 1.1, 70)) w.damagePlayer(24 * e.dmgMult, e.x, e.y);
          w.fx.cone(e.x, e.y - 8, e.tx, 2.2, 0xffe08a, 18, 150, 0.25);
          w.sfx('smash');
          e.count--;
          if (e.count > 0) {
            set(e, 'combo');
            e.tx = Math.atan2(p.y - e.y, p.x - e.x) + (e.count % 2 ? 0.3 : -0.3);
          } else {
            set(e, 'stalk');
            e.timer = 2;
          }
        }
        return;
      }
      case 'charge_prep': {
        e.vx = 0;
        e.vy = 0;
        if (e.stateT < 0.5) {
          e.sx = p.x;
          e.sy = p.y;
        }
        const ang = Math.atan2(e.sy - e.y, e.sx - e.x);
        g.lineStyle(14, 0xff3040, 0.12 + Math.min(1, e.stateT / 0.8) * 0.3);
        g.lineBetween(e.x, e.y - 4, e.x + Math.cos(ang) * 400, e.y - 4 + Math.sin(ang) * 400);
        if (e.stateT > 0.8) {
          e.tx = ang;
          set(e, 'charge');
          w.sfx('dash');
        }
        return;
      }
      case 'charge': {
        e.vx = Math.cos(e.tx) * 270;
        e.vy = Math.sin(e.tx) * 270;
        if (Math.hypot(p.x - e.x, p.y - e.y) < e.radius + p.radius + 4 && e.attackCd <= 0) {
          if (w.damagePlayer(30 * e.dmgMult, e.x, e.y)) e.attackCd = 1;
        }
        const wall = e.x <= WX + e.radius + 1 || e.x >= W - WX - e.radius - 1 || e.y <= WT + e.radius + 1 || e.y >= H - WB - 3;
        if (wall || e.stateT > 1.3) {
          w.fx.shake(5);
          ring(sys, e.x, e.y - 8, 12, 80, 12 * e.dmgMult);
          set(e, 'stalk');
          e.timer = 2;
        }
        return;
      }
      case 'slam': {
        e.vx = 0;
        e.vy = 0;
        if (e.stateT < dt * 1.5) {
          e.count = 0;
          sys.combat.addZone({ kind: 'smash', x: e.x, y: e.y, r: 64, dur: 0.85, dmg: 30 * e.dmgMult, owner: e.id });
        }
        if (e.stateT > 0.85 && e.count === 0) {
          ring(sys, e.x, e.y - 8, 16, 85, 12 * e.dmgMult);
          e.count = 1;
        }
        if (e.stateT > 1.25 && e.count === 1) {
          ring(sys, e.x, e.y - 8, 16, 85, 12 * e.dmgMult, 'p_bullet', Math.PI / 16);
          set(e, 'stalk');
          e.timer = 2.2;
        }
        return;
      }
      case 'transform':
        break;
    }
  }

  // The transformation into the Corrupted King.
  if (e.state === 'transform') {
    e.vx = 0;
    e.vy = 0;
    e.invuln = true;
    if (e.stateT < dt * 1.5) {
      w.callout('HE DRINKS THE FORBIDDEN MAGIC!', 'big');
      sys.combat.clearEnemyProjectiles();
      w.sfx('boss_roar');
    }
    if (Math.random() < dt * 60) w.fx.spawn(e.x + (Math.random() - 0.5) * 40, e.y - 10 + (Math.random() - 0.5) * 40, (e.x - (e.x + (Math.random() - 0.5) * 40)) * 2, 0, 0xb05aff, 0.5, 2);
    w.fx.shake(2);
    if (e.stateT > 2.6) {
      e.phase = 3;
      const hp = (e.def.params!.corruptHp / e.def.hp) * e.maxHp;
      e.maxHp = hp;
      e.hp = hp;
      e.invuln = false;
      e.sprite.setTexture('mad_king_corrupt', 0);
      w.fx.flash(0xb05aff, 0.6, 400);
      w.fx.burst(e.x, e.y - 14, 0xb05aff, 80, 220, 0.9, 2);
      w.fx.shake(8);
      w.callout('THE CORRUPTED KING', 'warn');
      set(e, 'float');
      e.timer = 1.5;
    }
    return;
  }

  // Phase 3 — the Corrupted King.
  if (e.phase === 3) {
    switch (e.state) {
      case 'float': {
        const want = dist < 110 ? -1 : dist > 170 ? 1 : 0;
        e.vx = (nx * want - ny * 0.6) * 46;
        e.vy = (ny * want + nx * 0.6) * 46;
        if (e.y < 60) e.vy = Math.abs(e.vy) + 20;
        e.timer -= dt;
        if (e.timer <= 0) {
          set(e, w.rng.ai.pick(['spiral', 'beams', 'rifts', 'nova', 'teleport']));
          e.count = 0;
          e.sx = 0;
        }
        return;
      }
      case 'spiral':
        e.vx = 0;
        e.vy = 0;
        e.timer2 -= dt;
        if (e.stateT > 0.5 && e.timer2 <= 0) {
          e.timer2 = 0.07;
          e.sx += 0.27;
          for (let k = 0; k < 4; k++) sys.combat.enemyShot(e.x, e.y - 16, e.sx + (k * Math.PI) / 2, 86, 11 * e.dmgMult, 'p_curse', { style: 'eye_big' });
        } else if (e.stateT <= 0.5 && Math.random() < dt * 50) w.fx.spawn(e.x + (Math.random() - 0.5) * 30, e.y - 16, 0, 0, 0xb05aff, 0.3);
        if (e.stateT > 2.8) {
          set(e, 'float');
          e.timer = 1.4;
        }
        return;
      case 'beams': {
        e.vx = 0;
        e.vy = 0;
        if (e.stateT < dt * 1.5) {
          const base = Math.atan2(p.y - e.y, p.x - e.x);
          for (let k = -1; k <= 1; k++) sys.combat.addZone({ kind: 'beam', x: e.x, y: e.y - 14, r: 7, dur: 1.4, dmg: 26 * e.dmgMult, angle: base + k * 0.55, owner: e.id });
          w.sfx('telegraph');
        }
        if (e.stateT > 1.8) {
          set(e, 'float');
          e.timer = 1.2;
        }
        return;
      }
      case 'rifts':
        e.vx = 0;
        e.vy = 0;
        if (e.stateT < dt * 1.5) {
          for (let k = 0; k < 4; k++) {
            const x = w.rng.ai.range(WX + 40, W - WX - 40);
            const y = w.rng.ai.range(WT + 40, H - WB - 30);
            sys.combat.spawnZone(k % 2 ? 'assassin' : 'imp', x, y, 'portal', null, false, 1, 1);
          }
          w.callout('THE VOID OPENS!', 'warn');
          w.sfx('summon');
        }
        if (e.stateT > 1.2) {
          set(e, 'float');
          e.timer = 1.6;
        }
        return;
      case 'nova':
        e.vx = 0;
        e.vy = 0;
        if (e.stateT < 0.6 && Math.random() < dt * 60) w.fx.spawn(e.x + (Math.random() - 0.5) * 50, e.y - 16 + (Math.random() - 0.5) * 50, 0, 0, 0xff5ad8, 0.3);
        if (e.stateT > 0.6 && e.count === 0) {
          ring(sys, e.x, e.y - 14, 24, 80, 12 * e.dmgMult, 'p_curse');
          e.count = 1;
        }
        if (e.stateT > 1.0 && e.count === 1) {
          ring(sys, e.x, e.y - 14, 24, 80, 12 * e.dmgMult, 'p_curse', Math.PI / 24);
          e.count = 2;
        }
        if (e.stateT > 1.4 && e.count === 2) {
          ring(sys, e.x, e.y - 14, 24, 95, 12 * e.dmgMult, 'p_curse');
          e.count = 3;
        }
        if (e.stateT > 2) {
          set(e, 'float');
          e.timer = 1.2;
        }
        return;
      case 'teleport':
        e.vx = 0;
        e.vy = 0;
        if (e.stateT > 0.4 && e.count === 0) {
          w.fx.burst(e.x, e.y - 14, 0xb05aff, 30, 100);
          for (let t = 0; t < 10; t++) {
            const x = w.rng.ai.range(WX + 40, W - WX - 40);
            const y = w.rng.ai.range(60, H - WB - 30);
            if (Math.hypot(x - p.x, y - p.y) > 120) {
              e.x = x;
              e.y = y;
              break;
            }
          }
          w.fx.burst(e.x, e.y - 14, 0xb05aff, 30, 100);
          e.count = 1;
        }
        if (e.stateT > 0.9) {
          set(e, 'beams');
        }
        return;
    }
  }
  void sys;
}
