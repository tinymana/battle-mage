/**
 * Wave director: turns a WaveDef (roster table + parameter table) into play.
 *  - Opening placement: part of the roster materialises at random spots with
 *    a short warp telegraph, never inside the safe ring round the player.
 *  - The rest streams in from edges, gates, portals and burrows in bursts.
 *  - Royal guards arrive as shield formations; champions are marked elites.
 *  - The wave ends when every required enemy (not summons) is defeated, then a
 *    recovery period runs before the next wave.
 */
import { ARENA, ENTRANCES, WAVES } from '../config/balance';
import { ELITE_MODS, ENEMIES, type EliteMod } from '../config/enemies';
import type { EnemyId, EntryKind } from '../config/types';
import { getWave, type SpawnGroup, type WaveDef } from '../config/waves';
import type { Combat } from './combat';
import type { EnemySystem } from './enemies';
import type { Enemy } from './types';
import type { World } from './world';

const W = ARENA.width;
const H = ARENA.height;
const WX = ARENA.wallX;
const WT = ARENA.wallTop;
const WB = ARENA.wallBottom;
/**
 * Walkable floor relative to the original 14px-wall arena the wave table was tuned on. Bursts and the
 * crowd cap shrink by this, so the same wave totals trickle in and on-screen density stays the same.
 */
const FLOOR = ((W - 2 * WX) * (H - WT - WB)) / ((W - 28) * (H - 28));
/** Robotron-style safe zone: nothing materialises this close to the player. */
const SAFE_RADIUS = 90;

interface Track {
  group: SpawnGroup;
  remaining: number;
  nextT: number;
}

export type WavePhase = 'intro' | 'active' | 'recovery';

export class WaveDirector {
  wave = 0;
  def: WaveDef | null = null;
  phase: WavePhase = 'intro';
  t = 0;
  recoveryT = 0;
  recoveryHold = false;
  private tracks: Track[] = [];
  private bossSpawned = false;
  private bossDelay = 0;
  private championsLeft = new Map<EnemyId, number>();
  onCleared: (wave: number) => void = () => {};
  onStarted: (def: WaveDef) => void = () => {};

  constructor(private w: World, private enemies: EnemySystem, private combat: Combat) {}

  start(wave: number): void {
    this.wave = wave;
    const def = getWave(wave, this.w.rng.spawn.fork(`wave-${wave}`), this.w.crewSize?.() ?? 1);
    this.def = def;
    this.phase = 'active';
    this.t = 0;
    this.championsLeft = new Map(def.champions.map((c) => [c, c === def.boss ? 0 : 1 + Math.floor(wave / 40)]));
    this.tracks = def.groups.map((g) => ({ group: g, remaining: g.count, nextT: g.delay + (wave === 1 ? WAVES.firstWaveDelay : 1.2) }));
    this.bossSpawned = !def.boss;
    this.bossDelay = def.boss === 'mad_king' ? 1.5 : 2.6;
    this.onStarted(def);
    // Opening placement (like Robotron's random starting positions).
    const rng = this.w.rng.spawn;
    const p = this.w.player;
    for (const o of def.opening) {
      for (let i = 0; i < o.count; i++) {
        let x = W / 2;
        let y = H / 2;
        for (let tries = 0; tries < 16; tries++) {
          x = rng.range(WX + 18, W - WX - 18);
          y = rng.range(WT + 20, H - WB - 12);
          if (Math.hypot(x - p.x, (y - p.y) * 1.2) >= SAFE_RADIUS) break;
        }
        this.combat.spawnZone(o.enemy, x, y, 'warp', this.rollElite(def.params.eliteChance), true, 1, 0.55 + rng.next() * 0.5, false, this.takeChampion(o.enemy));
      }
    }
  }

  private takeChampion(id: EnemyId): boolean {
    const n = this.championsLeft.get(id) ?? 0;
    if (n <= 0) return false;
    this.championsLeft.set(id, n - 1);
    return true;
  }

  /** Total required enemies still to come (not yet spawned) + alive. */
  remaining(): number {
    let n = this.enemies.requiredAlive + this.combat.pendingRequiredSpawns();
    for (const t of this.tracks) n += t.remaining;
    if (this.def?.boss && !this.bossSpawned) n += 1;
    return n;
  }

  update(dt: number): void {
    if (this.phase === 'recovery') {
      if (!this.recoveryHold) this.recoveryT -= dt;
      if (this.recoveryT <= 0) this.start(this.wave + 1);
      return;
    }
    if (this.phase !== 'active' || !this.def) return;
    this.t += dt;
    const def = this.def;

    if (!this.bossSpawned) {
      this.bossDelay -= dt;
      if (this.bossDelay <= 0) {
        const id = def.boss!;
        const flying = ENEMIES[id].flying;
        const boss = this.enemies.spawn(id, W / 2, flying ? -30 : -24, { required: true, hpScale: def.bossHp / def.params.hpMult });
        boss.inside = !!flying;
        if (id === 'mad_king') {
          boss.x = W / 2;
          boss.y = 30;
          boss.inside = true;
        }
        this.bossSpawned = true;
      }
    }

    for (const tr of this.tracks) {
      if (tr.remaining <= 0 || this.t < tr.nextT) continue;
      if (this.enemies.activeCount >= WAVES.maxAlive * FLOOR) {
        tr.nextT = this.t + 0.5;
        continue;
      }
      const n = Math.min(tr.remaining, Math.max(1, Math.round(tr.group.burst * FLOOR)));
      this.burst(tr.group, n);
      tr.remaining -= n;
      tr.nextT = this.t + tr.group.interval;
    }

    if (this.t > 1 && this.remaining() <= 0) {
      this.phase = 'recovery';
      this.recoveryT = def.boss ? WAVES.bossRecoverySeconds : WAVES.recoverySeconds;
      this.enemies.clearSummons();
      this.combat.clearEnemyProjectiles();
      this.onCleared(this.wave);
    }
  }

  private rollElite(chance: number): EliteMod | null {
    if (!chance || !this.w.rng.spawn.chance(chance)) return null;
    return this.w.rng.spawn.pick(ELITE_MODS);
  }

  private burst(group: SpawnGroup, n: number) {
    const rng = this.w.rng.spawn;
    const p = this.w.player;
    const entry: EntryKind = group.entry;
    const side = rng.int(0, 3);
    const gate = ENTRANCES.gates[rng.int(0, ENTRANCES.gates.length - 1)];
    const squad: Enemy[] = [];
    for (let i = 0; i < n; i++) {
      const elite = this.rollElite(group.eliteChance ?? 0);
      const champion = this.takeChampion(group.enemy);
      const r = ENEMIES[group.enemy].radius;
      if (entry === 'edge' || entry === 'gate') {
        let x: number;
        let y: number;
        if (entry === 'gate') {
          x = gate[0] * W + (gate[1] === 0.5 ? (gate[0] === 0 ? -14 : 14) : rng.range(-16, 16));
          y = gate[1] * H + (gate[0] === 0.5 ? (gate[1] === 0 ? -14 : 14) : rng.range(-16, 16));
          x += rng.range(-4, 4) * (i % 3);
          y += rng.range(-4, 4) * (i % 3);
        } else {
          let s = side;
          // Through that wall's door (Smash TV), fanned out so a burst comes in as a crowd, not a queue.
          const along = 0.5 + rng.range(-1, 1) * (s === 0 || s === 2 ? 0.07 : 0.12);
          x = s === 0 || s === 2 ? along * W : s === 1 ? W + 10 + r : -10 - r;
          y = s === 1 || s === 3 ? along * H : s === 2 ? H + 10 + r : -10 - r;
          if (Math.hypot(x - p.x, y - p.y) < 70) {
            s = (s + 2) % 4;
            x = s === 0 || s === 2 ? along * W : s === 1 ? W + 10 + r : -10 - r;
            y = s === 1 || s === 3 ? along * H : s === 2 ? H + 10 + r : -10 - r;
          }
          x += rng.range(-10, 10);
          y += rng.range(-10, 10);
        }
        const e = this.enemies.spawn(group.enemy, x, y, { elite, required: true, champion });
        if (group.enemy === 'royal_guard') squad.push(e);
      } else {
        const minD = entry === 'portal' ? ENTRANCES.minPortalDistanceFromPlayer : entry === 'warp' ? SAFE_RADIUS : 70;
        let x = W / 2;
        let y = H / 2;
        for (let tries = 0; tries < 12; tries++) {
          x = rng.range(WX + 24, W - WX - 24);
          y = rng.range(WT + 24, H - WB - 16);
          if (Math.hypot(x - p.x, y - p.y) >= minD) break;
        }
        this.combat.spawnZone(group.enemy, x, y, entry, elite, true, 1, WAVES.telegraphTime + rng.range(0, 0.3), false, champion);
      }
    }
    // Royal guards march as a shield wall: first is the leader, the rest hold slots beside and behind.
    if (squad.length > 1) {
      const leader = squad[0];
      leader.squad = leader.id;
      const SLOTS: [number, number][] = [[0, 16], [0, -16], [-16, 8], [-16, -8], [-16, 24], [-16, -24], [-32, 0], [-32, 16]];
      squad.slice(1).forEach((m, i) => {
        m.squad = leader.id;
        [m.sx, m.sy] = SLOTS[i % SLOTS.length];
      });
    }
  }
}
