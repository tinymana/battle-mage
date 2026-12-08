/**
 * Phase 2 enemy behaviours: the Royal Army, trolls, assassins, necromancers
 * and dragons. Every attack is telegraphed (aim lines, cones, circles, glows).
 * `dtc` is dt scaled by the wave's attack-rate parameter (cooldowns only;
 * telegraph wind-ups stay readable).
 */
import { ARENA } from '../config/balance';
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

/** Point-in-cone test for telegraphed cone attacks. */
export function inCone(px: number, py: number, ox: number, oy: number, ang: number, half: number, range: number): boolean {
  const dx = px - ox;
  const dy = py - oy;
  if (dx * dx + dy * dy > range * range) return false;
  let d = Math.atan2(dy, dx) - ang;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d) <= half;
}

export function drawCone(g: Phaser.GameObjects.Graphics, ox: number, oy: number, ang: number, half: number, range: number, color: number, alpha: number) {
  g.fillStyle(color, alpha);
  g.beginPath();
  g.moveTo(ox, oy);
  for (let i = 0; i <= 10; i++) {
    const a = ang - half + (i / 10) * half * 2;
    g.lineTo(ox + Math.cos(a) * range, oy + Math.sin(a) * range);
  }
  g.closePath();
  g.fillPath();
  g.lineStyle(1, color, Math.min(1, alpha * 3));
  g.strokePath();
}

/** Returns true if this enemy's behaviour was handled here. */
export function behave2(sys: EnemySystem, w: World, e: Enemy, dt: number, dtc: number, dx: number, dy: number, dist: number): boolean {
  const p = w.player;
  const nx = dx / dist;
  const ny = dy / dist;
  const P = e.def.params ?? {};
  switch (e.def.behavior) {
    case 'knight': {
      e.stateT += dt;
      if (e.state === 'charge_prep') {
        e.vx = 0;
        e.vy = 0;
        if (e.stateT < P.windup * 0.6) {
          e.tx = p.x;
          e.ty = p.y;
        }
        const ang = Math.atan2(e.ty - e.y, e.tx - e.x);
        const g = w.telegraph();
        g.lineStyle(8, 0xff3040, 0.12 + Math.min(1, e.stateT / P.windup) * 0.3);
        g.lineBetween(e.x, e.y - 4, e.x + Math.cos(ang) * P.chargeSpeed * P.chargeTime, e.y - 4 + Math.sin(ang) * P.chargeSpeed * P.chargeTime);
        if (e.stateT >= P.windup) {
          e.sx = Math.cos(ang);
          e.sy = Math.sin(ang);
          set(e, 'charge');
          w.sfx('dash');
        }
        return true;
      }
      if (e.state === 'charge') {
        e.vx = e.sx * P.chargeSpeed;
        e.vy = e.sy * P.chargeSpeed;
        if (Math.random() < dt * 30) w.fx.spawn(e.x, e.y, -e.sx * 30, -10, 0xc8c8d8, 0.25);
        if (Math.hypot(p.x - e.x, p.y - e.y) < e.radius + p.radius + 4 && e.attackCd <= 0) {
          if (w.damagePlayer(P.chargeDamage * e.dmgMult, e.x, e.y)) e.attackCd = 1;
        }
        const hitWall = e.x <= WX + e.radius + 1 || e.x >= W - WX - e.radius - 1 || e.y <= WT + e.radius + 1 || e.y >= H - WB - 3;
        if (e.stateT > P.chargeTime || hitWall) {
          set(e, hitWall ? 'stunned' : 'recover');
          if (hitWall) {
            w.fx.burst(e.x, e.y - 6, 0xfff2b0, 10, 60);
            w.sfx('smash');
          }
        }
        return true;
      }
      if (e.state === 'stunned' || e.state === 'recover') {
        e.vx = 0;
        e.vy = 0;
        if (e.state === 'stunned' && Math.random() < dt * 10) w.fx.spawn(e.x + (Math.random() - 0.5) * 8, e.y - 20, 0, -10, 0xffe066, 0.3);
        if (e.stateT > (e.state === 'stunned' ? 1.3 : 0.6)) set(e, 'move');
        return true;
      }
      e.vx = nx * e.speed;
      e.vy = ny * e.speed;
      e.timer -= dtc;
      if (e.timer <= 0 && dist < P.chargeRange && e.inside) {
        e.timer = P.cooldown;
        set(e, 'charge_prep');
        w.sfx('telegraph');
      }
      return true;
    }

    case 'royal_archer': {
      e.stateT += dt;
      if (e.state === 'draw') {
        e.vx = 0;
        e.vy = 0;
        if (e.stateT < P.drawTime * 0.65) {
          // Leads the target: aims where you're heading.
          e.tx = p.x + p.vx * 0.35;
          e.ty = p.y + p.vy * 0.35;
        }
        const ang = Math.atan2(e.ty - e.y + 6, e.tx - e.x);
        const g = w.telegraph();
        const a = Math.min(1, e.stateT / P.drawTime);
        g.lineStyle(1, 0xffa040, 0.3 + a * 0.6);
        for (const off of [-0.12, 0, 0.12]) {
          const len = Math.min(220, Math.hypot(e.tx - e.x, e.ty - e.y) + 30);
          g.lineBetween(e.x, e.y - 6, e.x + Math.cos(ang + off) * len, e.y - 6 + Math.sin(ang + off) * len);
        }
        if (e.stateT >= P.drawTime) {
          for (const off of [-0.12, 0, 0.12]) sys.combat.enemyShot(e.x, e.y - 6, ang + off, P.arrowSpeed, P.arrowDamage * e.dmgMult, 'p_arrow');
          w.sfx('arrow');
          set(e, 'move');
          e.timer = P.reload;
        }
        return true;
      }
      const want = dist < P.range * 0.65 ? -1 : dist > P.range ? 1 : 0;
      e.timer2 -= dtc;
      if (e.timer2 <= 0) {
        e.jitter = -e.jitter || 1;
        e.timer2 = w.rng.ai.range(1.4, 2.8);
      }
      e.vx = (nx * want - ny * e.jitter * 0.7) * e.speed;
      e.vy = (ny * want + nx * e.jitter * 0.7) * e.speed;
      e.timer -= dtc;
      if (e.timer <= 0 && e.inside && dist < P.range * 1.4) {
        set(e, 'draw');
        e.tx = p.x;
        e.ty = p.y;
      }
      return true;
    }

    case 'royal_guard': {
      e.stateT += dt;
      if (e.state === 'windup') {
        e.vx = 0;
        e.vy = 0;
        const ang = Math.atan2(e.ty - e.y, e.tx - e.x);
        const g = w.telegraph();
        g.lineStyle(4, 0xff3040, 0.2 + Math.min(1, e.stateT / P.windup) * 0.5);
        g.lineBetween(e.x, e.y - 6, e.x + Math.cos(ang) * (P.thrustRange + 10), e.y - 6 + Math.sin(ang) * (P.thrustRange + 10));
        if (e.stateT >= P.windup) {
          // Spear thrust: hits a narrow line in front.
          const px = p.x - e.x;
          const py = p.y - 6 - (e.y - 6);
          const along = px * Math.cos(ang) + py * Math.sin(ang);
          const across = Math.abs(-px * Math.sin(ang) + py * Math.cos(ang));
          if (along > 0 && along < P.thrustRange + 12 && across < 8) w.damagePlayer(P.thrustDamage * e.dmgMult, e.x, e.y);
          else if (along > 0 && along < P.thrustRange + 20 && across < 16) w.addPanic(6);
          w.sfx('arrow');
          set(e, 'move');
          e.timer = P.cooldown;
        }
        return true;
      }
      // Formation: followers hold their slot around the squad leader.
      const leader = e.squad >= 0 ? sys.list[e.squad] : null;
      if (leader && leader !== e && leader.active && leader.squad === e.squad) {
        const la = Math.atan2(p.y - leader.y, p.x - leader.x);
        const ca = Math.cos(la);
        const sa = Math.sin(la);
        const tx = leader.x + e.sx * ca - e.sy * sa;
        const ty = leader.y + e.sx * sa + e.sy * ca;
        const fx = tx - e.x;
        const fy = ty - e.y;
        const fl = Math.hypot(fx, fy) || 1;
        const sp = Math.min(e.speed * 1.4, fl * 4);
        e.vx = (fx / fl) * sp;
        e.vy = (fy / fl) * sp;
      } else {
        if (leader && !leader.active) e.squad = -1;
        e.vx = nx * e.speed;
        e.vy = ny * e.speed;
      }
      e.timer -= dtc;
      if (e.timer <= 0 && dist < P.thrustRange + 6) {
        set(e, 'windup');
        e.tx = p.x;
        e.ty = p.y;
      }
      return true;
    }

    case 'troll': {
      e.stateT += dt;
      if (e.state === 'windup') {
        e.vx = 0;
        e.vy = 0;
        if (e.stateT >= P.windup) set(e, 'recover');
        return true;
      }
      if (e.state === 'recover') {
        e.vx = nx * e.speed * 0.3;
        e.vy = ny * e.speed * 0.3;
        if (e.stateT > 0.7) set(e, 'move');
        return true;
      }
      e.vx = nx * e.speed;
      e.vy = ny * e.speed;
      e.timer -= dtc;
      if (dist < P.smashRange && e.timer <= 0) {
        set(e, 'windup');
        e.timer = P.cooldown;
        sys.combat.addZone({ kind: 'smash', x: e.x + nx * 14, y: e.y + ny * 10, r: P.smashRadius * e.scale, dur: P.windup, dmg: P.smashDamage * e.dmgMult, owner: e.id });
        w.sfx('telegraph');
      }
      return true;
    }

    case 'assassin': {
      e.stateT += dt;
      if (e.state === 'move' || e.state === 'stalk') {
        if (e.state === 'move') {
          set(e, 'stalk');
          e.cloaked = true;
        }
        e.vx = (nx - ny * Math.sin(e.animT * 3 + e.id) * 0.6) * e.speed;
        e.vy = (ny + nx * Math.sin(e.animT * 3 + e.id) * 0.6) * e.speed;
        if ((dist < 70 && e.stateT > 0.8) || e.stateT > P.cloak * 1.6) {
          e.cloaked = false;
          set(e, 'reveal');
          e.tx = p.x;
          e.ty = p.y;
          w.fx.burst(e.x, e.y - 6, 0x6a2fb8, 8, 40);
        }
        return true;
      }
      if (e.state === 'reveal') {
        e.vx = 0;
        e.vy = 0;
        if (e.stateT < P.windup * 0.6) {
          e.tx = p.x;
          e.ty = p.y;
        }
        const ang = Math.atan2(e.ty - e.y, e.tx - e.x);
        const g = w.telegraph();
        g.lineStyle(3, 0xff3040, 0.3 + Math.min(1, e.stateT / P.windup) * 0.6);
        const len = P.dashSpeed * P.dashTime;
        g.lineBetween(e.x, e.y - 4, e.x + Math.cos(ang) * len, e.y - 4 + Math.sin(ang) * len);
        if (e.stateT >= P.windup) {
          e.sx = Math.cos(ang);
          e.sy = Math.sin(ang);
          set(e, 'dash');
          w.sfx('dash');
        }
        return true;
      }
      if (e.state === 'dash') {
        e.vx = e.sx * P.dashSpeed;
        e.vy = e.sy * P.dashSpeed;
        if (Math.random() < dt * 40) w.fx.spawn(e.x, e.y - 6, 0, 0, 0x3d1a78, 0.3, 2, 0);
        if (Math.hypot(p.x - e.x, p.y - e.y) < e.radius + p.radius + 3 && e.attackCd <= 0) {
          if (w.damagePlayer(P.dashDamage * e.dmgMult, e.x, e.y)) e.attackCd = 1;
        }
        if (e.stateT > P.dashTime) set(e, 'recover');
        return true;
      }
      if (e.state === 'recover') {
        e.vx = 0;
        e.vy = 0;
        if (e.stateT > 0.8) set(e, 'move');
        return true;
      }
      set(e, 'move');
      return true;
    }

    case 'necromancer': {
      e.stateT += dt;
      if (e.state === 'raise') {
        e.vx = 0;
        e.vy = 0;
        if (Math.random() < dt * 30) w.fx.spawn(e.x + 10 * e.facing, e.y - 18, (Math.random() - 0.5) * 20, -15, 0x7aff8a, 0.4);
        if (e.stateT > 1.1) set(e, 'move');
        return true;
      }
      if (e.state === 'cast') {
        e.vx = 0;
        e.vy = 0;
        if (e.stateT > 0.5) {
          const ang = Math.atan2(p.y - (e.y - 12), p.x - e.x);
          sys.combat.enemyShot(e.x, e.y - 12, ang, P.boltSpeed, P.boltDamage * e.dmgMult, 'p_curse', { homing: 0.6, style: 'skull' });
          w.sfx('curse');
          set(e, 'move');
        }
        return true;
      }
      const want = dist < P.range * 0.7 ? -1 : dist > P.range * 1.15 ? 1 : 0;
      e.vx = (nx * want - ny * e.jitter * 0.5) * e.speed;
      e.vy = (ny * want + nx * e.jitter * 0.5) * e.speed;
      e.timer -= dtc;
      e.timer2 -= dtc;
      if (e.timer2 <= 0 && e.inside) {
        // Raise the dead: green circles on fresh corpses, then skeletons climb out.
        const near = sys.corpses.filter((c) => sys.clock - c.t < 25 && Math.hypot(c.x - e.x, c.y - e.y) < 160).slice(-P.raiseCount);
        e.timer2 = P.raiseCooldown;
        if (near.length) {
          for (const c of near) sys.combat.spawnZone('skeleton', c.x, c.y, 'burrow', null, false, 0.8, 1.2, true);
          sys.corpses = sys.corpses.filter((c) => !near.includes(c));
          set(e, 'raise');
          w.sfx('summon', 0.8);
          return true;
        }
      }
      if (e.timer <= 0 && e.inside && dist < P.range * 1.6) {
        e.timer = P.boltCooldown;
        set(e, 'cast');
      }
      return true;
    }

    case 'dragon': {
      e.stateT += dt;
      if (e.state === 'windup' || e.state === 'breath') {
        e.vx *= 0.9;
        e.vy *= 0.9;
        if (e.state === 'windup' && e.stateT < P.windup * 0.6) e.tx = Math.atan2(p.y - e.y, p.x - e.x);
        const ang = e.tx;
        const mx = e.x + Math.cos(ang) * 10;
        const my = e.y - 14;
        const g = w.telegraph();
        if (e.state === 'windup') {
          drawCone(g, mx, my + 14, ang, 0.42, P.range, 0xff8a1c, 0.08 + Math.min(1, e.stateT / P.windup) * 0.18);
          if (e.stateT >= P.windup) {
            set(e, 'breath');
            w.sfx('breath');
            e.tx = ang;
            w.sfx('cast_fire');
          }
        } else {
          drawCone(g, mx, my + 14, ang, 0.42, P.range, 0xff5a10, 0.18);
          w.fx.cone(mx, my, ang, 0.8, Math.random() < 0.4 ? 0xffd060 : 0xff6a1c, 5, P.range * 2.2, 0.4, 1.5);
          e.timer3 -= dt;
          if (e.timer3 <= 0) {
            e.timer3 = 0.2;
            if (inCone(p.x, p.y, mx, my + 14, ang, 0.42, P.range)) w.damagePlayer(P.breathDps * 0.2 * e.dmgMult * 2.5, e.x, e.y);
          }
          if (e.stateT > P.breath) {
            set(e, 'move');
            e.timer = P.cooldown;
          }
        }
        return true;
      }
      // Circle the wizard at a distance.
      const orbit = P.orbit;
      const radial = dist > orbit + 20 ? 1 : dist < orbit - 20 ? -1 : 0;
      e.vx = (nx * radial - ny * 0.9) * e.speed;
      e.vy = (ny * radial + nx * 0.9) * e.speed;
      e.timer -= dtc;
      if (e.timer <= 0 && dist < P.range + 40 && e.x > 20 && e.x < W - 20 && e.y > 30 && e.y < H - 10) {
        set(e, 'windup');
        e.tx = Math.atan2(p.y - e.y, p.x - e.x);
        e.timer3 = 0;
        w.sfx('telegraph');
      }
      return true;
    }
  }
  return false;
}
