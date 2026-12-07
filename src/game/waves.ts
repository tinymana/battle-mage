/**
 * Wave director: schedules spawn bursts for the current wave, decides when the
 * wave is complete and runs the recovery period between waves.
 */
import { ARENA, ENTRANCES, WAVES } from '../config/balance';
import { ELITE_MODS, ENEMIES, type EliteMod } from '../config/enemies';
import type { EntryKind } from '../config/types';
import { getWave, type SpawnGroup, type WaveDef } from '../config/waves';
import type { Combat } from './combat';
import type { EnemySystem } from './enemies';
import type { World } from './world';

const W = ARENA.width;
const H = ARENA.height;
const WALL = ARENA.wall;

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
  onCleared: (wave: number) => void = () => {};
  onStarted: (def: WaveDef) => void = () => {};

  constructor(private w: World, private enemies: EnemySystem, private combat: Combat) {}

  start(wave: number): void {
    this.wave = wave;
    const def = getWave(wave, this.w.rng.spawn.fork(`wave-${wave}`));
    this.def = def;
    this.phase = 'active';
    this.t = 0;
    this.tracks = def.groups.map((g) => ({ group: g, remaining: g.count, nextT: g.delay + (wave === 1 ? WAVES.firstWaveDelay : 0.6) }));
    this.bossSpawned = !def.boss;
    this.bossDelay = 2.6;
    this.onStarted(def);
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
        const boss = this.enemies.spawn(def.boss!, W / 2, -24, { required: true, hpScale: def.hpScale });
        boss.inside = false;
        this.bossSpawned = true;
      }
    }

    for (const tr of this.tracks) {
      if (tr.remaining <= 0 || this.t < tr.nextT) continue;
      if (this.enemies.activeCount >= WAVES.maxAlive) {
        tr.nextT = this.t + 0.5;
        continue;
      }
      const n = Math.min(tr.remaining, tr.group.burst);
      this.burst(tr.group, n, def.hpScale);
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

  private burst(group: SpawnGroup, n: number, hpScale: number) {
    const rng = this.w.rng.spawn;
    const p = this.w.player;
    const dmgMult = 1 + Math.max(0, this.wave - 10) * 0.05;
    const entry: EntryKind = group.entry;
    // Bursts from the same side arrive as a pack.
    const side = rng.int(0, 3);
    const gate = ENTRANCES.gates[rng.int(0, ENTRANCES.gates.length - 1)];
    for (let i = 0; i < n; i++) {
      const elite = this.rollElite(group.eliteChance ?? 0);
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
          // Never spawn a pack right on top of the player.
          const along = rng.range(0.08, 0.92);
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
        this.enemies.spawn(group.enemy, x, y, { elite, required: true, hpScale, dmgMult });
      } else {
        const minD = entry === 'portal' ? ENTRANCES.minPortalDistanceFromPlayer : 70;
        let x = W / 2;
        let y = H / 2;
        for (let tries = 0; tries < 12; tries++) {
          x = rng.range(WALL + 24, W - WALL - 24);
          y = rng.range(WALL + 24, H - WALL - 16);
          if (Math.hypot(x - p.x, y - p.y) >= minD) break;
        }
        this.combat.spawnZone(group.enemy, x, y, entry, elite, true, hpScale, WAVES.telegraphTime + rng.range(0, 0.3));
      }
    }
  }
}
