import { describe, expect, it, beforeEach } from 'vitest';
import { Rng, dailyKey, hashSeed } from '../../src/core/rng';
import { SpatialHash } from '../../src/core/spatialHash';
import { applyRun, defaultSave, emptyRecords, migrate, SAVE_VERSION, loadSave, writeSave, _clearCache } from '../../src/core/save';
import { xpToNext, PANIC, ARENA } from '../../src/config/balance';

describe('Rng', () => {
  it('is deterministic for a seed', () => {
    const a = new Rng('daily-2026-12-07');
    const b = new Rng('daily-2026-12-07');
    const xs = Array.from({ length: 20 }, () => a.next());
    const ys = Array.from({ length: 20 }, () => b.next());
    expect(xs).toEqual(ys);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
  });
  it('differs between seeds and forks', () => {
    expect(new Rng(1).next()).not.toEqual(new Rng(2).next());
    const r = new Rng('x');
    expect(r.fork('a').next()).not.toEqual(r.fork('b').next());
  });
  it('int stays in range and weighted honours zero weights', () => {
    const r = new Rng(42);
    for (let i = 0; i < 500; i++) {
      const v = r.int(3, 7);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(7);
      expect(r.weighted(['a', 'b'], [0, 1])).toBe('b');
    }
  });
  it('daily key is a UTC date', () => {
    expect(dailyKey(new Date('2026-12-07T23:30:00Z'))).toBe('2026-12-07');
    expect(hashSeed('abc')).toBe(hashSeed('abc'));
  });
});

describe('SpatialHash', () => {
  it('finds every entity within the query square', () => {
    const hash = new SpatialHash(-50, -50, 600, 400, 24, 8);
    const pts: [number, number][] = [];
    const r = new Rng(7);
    for (let i = 0; i < 300; i++) pts.push([r.range(-40, 540), r.range(-40, 340)]);
    pts.forEach(([x, y], i) => hash.insert(i, x, y));
    expect(hash.size).toBe(300);
    const out: number[] = [];
    const qx = 200;
    const qy = 150;
    const rad = 40;
    const n = hash.query(qx, qy, rad, out);
    const got = new Set(out.slice(0, n));
    pts.forEach(([x, y], i) => {
      if (Math.abs(x - qx) <= rad && Math.abs(y - qy) <= rad) expect(got.has(i)).toBe(true);
    });
  });
  it('clears between frames', () => {
    const hash = new SpatialHash(0, 0, 100, 100, 10, 4);
    hash.insert(0, 5, 5);
    hash.clear();
    expect(hash.query(5, 5, 10, [])).toBe(0);
  });
});

describe('Save system', () => {
  beforeEach(() => {
    localStorage.clear();
    _clearCache();
  });
  it('migrates unversioned and partial saves and fills defaults', () => {
    const m = migrate({ settings: { music: 0.1 }, records: { standard: { bestScore: 900 } } });
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.settings.music).toBe(0.1);
    expect(m.settings.sfx).toBe(defaultSave().settings.sfx);
    expect(m.records.standard.bestScore).toBe(900);
    expect(m.records.daily.byDay).toEqual({});
  });
  it('rejects garbage and future versions safely', () => {
    expect(migrate(null).version).toBe(SAVE_VERSION);
    expect(migrate({ version: 999, career: { runs: 5 } }).career.runs).toBe(0);
  });
  it('persists to localStorage and reloads', () => {
    const s = loadSave();
    s.career.runs = 3;
    writeSave(s);
    _clearCache();
    expect(loadSave().career.runs).toBe(3);
  });
  it('applyRun tracks personal bests and a top-10 table', () => {
    const rec = emptyRecords();
    const run = { score: 1000, wave: 4, time: 120, kills: 80, bosses: 0, bestStreak: 30, classId: 'battle_mage', difficulty: 'normal', date: '' };
    expect(applyRun(rec, run)).toContain('Score');
    expect(applyRun(rec, { ...run, score: 500 })).not.toContain('Score');
    expect(rec.bestScore).toBe(1000);
    for (let i = 0; i < 15; i++) applyRun(rec, { ...run, score: i });
    expect(rec.top.length).toBe(10);
    expect(rec.top[0].score).toBe(1000);
    expect(rec.byClass.battle_mage).toBe(1000);
  });
});

describe('Balance config', () => {
  it('xp curve grows monotonically', () => {
    for (let l = 1; l < 60; l++) expect(xpToNext(l + 1)).toBeGreaterThan(xpToNext(l));
  });
  it('panic defaults match the design brief', () => {
    expect(PANIC.duration).toBe(8);
    expect(PANIC.damageMult).toBe(2);
    expect(PANIC.cooldownRecoveryMult).toBe(3);
    expect(PANIC.removeManaCosts).toBe(true);
    expect(PANIC.moveSpeedMult).toBeGreaterThan(1);
  });
  it('arena is landscape', () => {
    expect(ARENA.width).toBeGreaterThan(ARENA.height);
  });
});
