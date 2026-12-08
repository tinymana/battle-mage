/**
 * Boss scripts. Each boss is a state machine with telegraphed attacks and a
 * second phase at 50% health. Every damaging attack is announced by a visible
 * telegraph (ground circle, aim line or glow) before it lands.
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

function setState(e: Enemy, s: string) {
  e.state = s;
  e.stateT = 0;
}

function enterPhase2(sys: EnemySystem, w: World, e: Enemy, line: string) {
  e.phase = 2;
  setState(e, 'enrage');
  e.invuln = true;
  w.callout(line, 'warn');
  w.voice(e.def.id === 'goblin_king' ? 'gk_enraged' : 'gw_enraged');
  w.sfx('boss_roar');
  w.fx.shake(6);
  w.fx.burst(e.x, e.y - 14, 0xff3040, 40, 140, 0.7, 2);
  void sys;
}

export function updateBoss(sys: EnemySystem, w: World, e: Enemy, dt: number, dx: number, dy: number, dist: number): void {
  if (e.def.id === 'goblin_king') goblinKing(sys, w, e, dt, dx, dy, dist);
  else if (e.def.id === 'grand_witch') grandWitch(sys, w, e, dt, dx, dy, dist);
  else if (e.def.id === 'illusion') illusion(sys, w, e, dt, dx, dy, dist);
}

// ───────────────────────── GOBLIN KING ─────────────────────────
function goblinKing(sys: EnemySystem, w: World, e: Enemy, dt: number, dx: number, dy: number, dist: number) {
  const P = e.def.params!;
  const p = w.player;
  const nx = dx / dist;
  const ny = dy / dist;
  const fast = e.phase === 2 ? 1.35 : 1;

  if (e.state === 'intro') {
    e.vx = (W / 2 - e.x) * 1.2;
    e.vy = 60;
    if (e.y > 70) {
      e.invuln = false;
      setState(e, 'chase');
      e.timer = 1.2;
    }
    return;
  }
  if (e.phase === 1 && e.hp < e.maxHp * 0.5) {
    enterPhase2(sys, w, e, 'THE GOBLIN KING IS ENRAGED!');
    return;
  }
  switch (e.state) {
    case 'enrage':
      e.vx = 0;
      e.vy = 0;
      if (e.stateT > 1.1) {
        e.invuln = false;
        setState(e, 'summon');
      }
      return;
    case 'chase': {
      e.vx = nx * e.speed * fast;
      e.vy = ny * e.speed * fast;
      e.timer -= dt;
      if (e.timer <= 0) {
        const r = w.rng.ai.next();
        const adds = sys.activeCount - 1;
        if (e.phase === 2 && r < 0.25) setState(e, 'spin_prep');
        else if (r < 0.72 || adds > 26) setState(e, 'leap_prep');
        else setState(e, 'summon');
        e.count = e.phase === 2 ? 2 : 1;
      }
      return;
    }
    case 'leap_prep': {
      e.vx = 0;
      e.vy = 0;
      if (Math.random() < dt * 40) w.fx.spawn(e.x + (Math.random() - 0.5) * 20, e.y, 0, -30, 0xc7851c, 0.3);
      if (e.stateT > 0.3) {
        e.sx = e.x;
        e.sy = e.y;
        e.tx = Math.max(WX + 24, Math.min(W - WX - 24, p.x));
        e.ty = Math.max(WT + 24, Math.min(H - WB - 8, p.y));
        sys.combat.addZone({ kind: 'leap', x: e.tx, y: e.ty, r: P.leapRadius, dur: P.leapWindup / fast, dmg: P.leapDamage, owner: e.id, a: e.phase === 2 ? 16 : P.shockwaveBullets });
        w.sfx('telegraph');
        setState(e, 'leap_air');
      }
      return;
    }
    case 'leap_air': {
      const dur = P.leapWindup / fast;
      const f = Math.min(1, e.stateT / dur);
      e.vx = 0;
      e.vy = 0;
      e.x = e.sx + (e.tx - e.sx) * f;
      e.y = e.sy + (e.ty - e.sy) * f;
      e.airborne = Math.sin(f * Math.PI) * 70;
      if (f >= 1) {
        e.airborne = 0;
        e.count--;
        setState(e, e.count > 0 ? 'leap_prep' : 'land');
      }
      return;
    }
    case 'land':
      e.vx = 0;
      e.vy = 0;
      if (e.stateT > 0.75 / fast) {
        setState(e, 'chase');
        e.timer = (e.phase === 2 ? 1.4 : 2.2) + w.rng.ai.next();
      }
      return;
    case 'summon': {
      e.vx = 0;
      e.vy = 0;
      if (Math.random() < dt * 40) w.fx.spawn(e.x + e.facing * 12, e.y - 30, (Math.random() - 0.5) * 30, -20, 0xffc83d, 0.4);
      if (e.stateT === dt || e.stateT < dt * 1.5) w.sfx('summon', 0.7);
      if (e.stateT > 0.8) {
        const n = P.summonCount + (e.phase === 2 ? 4 : 0);
        for (let i = 0; i < n; i++) {
          const x = w.rng.ai.range(WX + 30, W - WX - 30);
          const y = w.rng.ai.range(WT + 30, H - WB - 30);
          if (Math.hypot(x - p.x, y - p.y) < 60) continue;
          sys.combat.spawnZone('goblin', x, y, 'burrow', null, false, 1.1, 0.9);
        }
        if (e.phase === 2) {
          for (let i = 0; i < 2; i++) sys.combat.spawnZone('goblin_archer', w.rng.ai.range(60, W - 60), i ? WT + 30 : H - WB - 30, 'burrow', null, false, 1, 0.9);
        }
        w.callout('TO ME, MY HORDE!', 'warn');
        w.voice('gk_summon');
        setState(e, 'chase');
        e.timer = 1.6;
      }
      return;
    }
    case 'spin_prep': {
      e.vx = 0;
      e.vy = 0;
      if (e.stateT < 0.45) {
        e.tx = p.x;
        e.ty = p.y;
      }
      const g = w.telegraph();
      const ang = Math.atan2(e.ty - e.y, e.tx - e.x);
      g.lineStyle(10, 0xff3040, 0.15 + Math.min(1, e.stateT / 0.7) * 0.35);
      g.lineBetween(e.x, e.y, e.x + Math.cos(ang) * 240, e.y + Math.sin(ang) * 240);
      if (e.stateT > 0.7) {
        e.sx = Math.cos(ang) * 230;
        e.sy = Math.sin(ang) * 230;
        setState(e, 'spin');
        w.sfx('dash');
      }
      return;
    }
    case 'spin': {
      e.vx = e.sx;
      e.vy = e.sy;
      if (e.x < WX + e.radius + 2 || e.x > W - WX - e.radius - 2) e.sx *= -1;
      if (e.y < WT + e.radius + 2 || e.y > H - WB - 4) e.sy *= -1;
      e.attackCd = Math.min(e.attackCd, 0.2);
      if (Math.random() < dt * 30) w.fx.spawn(e.x, e.y - 8, (Math.random() - 0.5) * 50, -10, 0xc7851c, 0.3);
      if (e.stateT > 1.1) {
        setState(e, 'land');
      }
      return;
    }
  }
}

// ───────────────────────── GRAND WITCH ─────────────────────────
function grandWitch(sys: EnemySystem, w: World, e: Enemy, dt: number, dx: number, dy: number, dist: number) {
  const P = e.def.params!;
  const p = w.player;
  const nx = dx / dist;
  const ny = dy / dist;
  const p2 = e.phase === 2;

  if (e.state === 'intro') {
    e.vx = (W / 2 - e.x) * 1.2;
    e.vy = 45;
    if (e.y > 80) {
      e.invuln = false;
      setState(e, 'drift');
      e.timer = 1.5;
    }
    return;
  }
  if (e.phase === 1 && e.hp < e.maxHp * 0.5) {
    enterPhase2(sys, w, e, 'THE GRAND WITCH UNLEASHES HER FURY!');
    return;
  }
  switch (e.state) {
    case 'enrage':
      e.vx = 0;
      e.vy = 0;
      if (e.stateT > 1.1) {
        e.invuln = false;
        setState(e, 'cast_illusions');
      }
      return;
    case 'drift': {
      const want = dist < 120 ? -1 : dist > 180 ? 1 : 0;
      e.vx = (nx * want - ny * e.jitter * 0.8) * e.speed;
      e.vy = (ny * want + nx * e.jitter * 0.8) * e.speed;
      e.timer -= dt;
      if (e.stateT > 2.5) {
        e.jitter = -e.jitter || 1;
        e.stateT = 0;
      }
      if (e.timer <= 0) {
        const illusions = sys.list.some((o) => o.active && o.def.id === 'illusion');
        const options = ['cast_bolts', 'cast_zones', 'cast_summon', ...(illusions ? [] : ['cast_illusions']), ...(p2 ? ['cast_ring', 'cast_ring'] : [])];
        setState(e, w.rng.ai.pick(options));
        e.count = 0;
      }
      return;
    }
    case 'cast_bolts': {
      e.vx = 0;
      e.vy = 0;
      if (Math.random() < dt * 40) w.fx.spawn(e.x + e.facing * 12, e.y - 18, (Math.random() - 0.5) * 30, -20, 0xff5ad8, 0.35);
      const volleys = p2 ? 4 : 3;
      const firstAt = 0.5;
      const gap = 0.42;
      const due = firstAt + e.count * gap;
      if (e.stateT >= due && e.count < volleys) {
        fan(sys, w, e, p2 ? 7 : 5, 0.9, P.boltDamage, P.boltSpeed);
        e.count++;
      }
      if (e.count >= volleys && e.stateT > due + 0.3) toDrift(e, w);
      return;
    }
    case 'cast_zones': {
      e.vx = 0;
      e.vy = 0;
      if (e.stateT > 0.35 && e.count === 0) {
        const n = p2 ? 7 : 5;
        for (let i = 0; i < n; i++) {
          const ox = i === 0 ? 0 : w.rng.ai.range(-80, 80);
          const oy = i === 0 ? 0 : w.rng.ai.range(-55, 55);
          const x = Math.max(WX + 20, Math.min(W - WX - 20, p.x + ox));
          const y = Math.max(WT + 20, Math.min(H - WB - 10, p.y + oy));
          sys.combat.addZone({ kind: 'curse_zone', x, y, r: 26, dur: 1.15 + i * 0.06, dmg: P.zoneDamage, owner: e.id });
        }
        w.sfx('curse');
        e.count = 1;
      }
      if (e.stateT > 1.4) toDrift(e, w);
      return;
    }
    case 'cast_summon': {
      e.vx = 0;
      e.vy = 0;
      if (e.stateT > 0.6 && e.count === 0) {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          sys.combat.spawnZone('imp', e.x + Math.cos(a) * 34, e.y + Math.sin(a) * 26, 'portal', null, false, 1.3, 0.8);
        }
        if (p2) {
          sys.combat.spawnZone('skeleton', w.rng.ai.range(80, W - 80), w.rng.ai.range(60, H - 60), 'burrow', null, false, 1.2, 0.9);
          sys.combat.spawnZone('skeleton', w.rng.ai.range(80, W - 80), w.rng.ai.range(60, H - 60), 'burrow', null, false, 1.2, 0.9);
        }
        w.sfx('summon');
        w.callout('RISE, MY CREATURES!', 'warn');
        w.voice('gw_summon');
        e.count = 1;
      }
      if (e.stateT > 1.2) toDrift(e, w);
      return;
    }
    case 'cast_illusions': {
      e.vx = 0;
      e.vy = 0;
      if (e.stateT > 0.5 && e.count === 0) {
        const spots: [number, number][] = [];
        for (let i = 0; i < (p2 ? 4 : 3); i++) {
          let x = 0;
          let y = 0;
          for (let t = 0; t < 10; t++) {
            x = w.rng.ai.range(WX + 40, W - WX - 40);
            y = w.rng.ai.range(WT + 50, H - WB - 30);
            if (Math.hypot(x - p.x, y - p.y) > 110 && spots.every(([sx, sy]) => Math.hypot(sx - x, sy - y) > 70)) break;
          }
          spots.push([x, y]);
        }
        w.fx.burst(e.x, e.y - 14, 0xb07aff, 30, 90);
        const [rx, ry] = spots.shift()!;
        e.x = rx;
        e.y = ry;
        for (const [x, y] of spots) {
          const ill = sys.spawnEnemy('illusion', x, y, { required: false, ownerId: e.id });
          ill.inside = true;
          ill.state = 'drift';
          ill.timer = 1 + w.rng.ai.next();
          w.fx.burst(x, y - 14, 0xb07aff, 20, 80);
        }
        w.sfx('summon', 1.2);
        w.callout('WHICH ONE IS REAL?', 'warn');
        w.voice('gw_illusions');
        e.count = 1;
      }
      if (e.stateT > 1) toDrift(e, w);
      return;
    }
    case 'cast_ring': {
      e.vx = 0;
      e.vy = 0;
      if (e.stateT > 0.5) {
        e.timer2 -= dt;
        if (e.timer2 <= 0) {
          e.timer2 = 0.085;
          e.sx += 0.33;
          for (let k = 0; k < 3; k++) {
            sys.combat.enemyShot(e.x, e.y - 16, e.sx + (k * Math.PI * 2) / 3, 82, P.boltDamage * 0.8, 'p_bullet');
          }
        }
      } else if (Math.random() < dt * 50) w.fx.spawn(e.x + (Math.random() - 0.5) * 30, e.y - 16 + (Math.random() - 0.5) * 30, 0, 0, 0xff3040, 0.3);
      if (e.stateT > 2.1) toDrift(e, w);
      return;
    }
  }
}

function toDrift(e: Enemy, w: World) {
  setState(e, 'drift');
  e.timer = (e.phase === 2 ? 1.1 : 1.7) + w.rng.ai.next() * 0.8;
}

function fan(sys: EnemySystem, w: World, e: Enemy, n: number, spread: number, dmg: number, speed: number) {
  const p = w.player;
  const base = Math.atan2(p.y - (e.y - 16), p.x - e.x);
  for (let i = 0; i < n; i++) {
    const a = base + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread);
    sys.combat.enemyShot(e.x + e.facing * 8, e.y - 16, a, speed, dmg, 'p_curse', { curse: false, style: 'void_big' });
  }
  w.sfx('curse');
}

// ───────────────────────── ILLUSION ─────────────────────────
function illusion(sys: EnemySystem, w: World, e: Enemy, dt: number, dx: number, dy: number, dist: number) {
  const nx = dx / dist;
  const ny = dy / dist;
  if (e.state === 'cast') {
    e.vx = 0;
    e.vy = 0;
    if (e.stateT > 0.45) {
      fan(sys, w, e, 3, 0.6, 6, 95);
      e.state = 'drift';
      e.stateT = 0;
      e.timer = 2.4 + w.rng.ai.next();
    }
    return;
  }
  const want = dist < 120 ? -1 : dist > 190 ? 1 : 0;
  e.vx = (nx * want - ny * e.jitter * 0.6) * 30;
  e.vy = (ny * want + nx * e.jitter * 0.6) * 30;
  e.timer -= dt;
  if (e.timer <= 0) {
    e.state = 'cast';
    e.stateT = 0;
  }
}
