/**
 * Versioned local save. Bump SAVE_VERSION and add a step to MIGRATIONS
 * whenever the shape changes; old saves are upgraded in place on load.
 */
export const SAVE_VERSION = 1;
const SAVE_KEY = 'battle-mage.save';

export interface Settings {
  music: number;
  sfx: number;
  announcer: number;
  controlSize: number;
  controlOpacity: number;
  crt: boolean;
  screenShake: boolean;
  damageNumbers: boolean;
  /** Ring, outline and crowd arrow on your hero. */
  playerMarker: boolean;
  /** Smash TV-style blood, gibs and floor stains. */
  gore: boolean;
  /** Hi-res painted characters and arenas (off = the original pixel art). */
  hdArt: boolean;
  /** Hit-stop, shockwave distortion, flashes, blood on the screen. */
  screenFx: boolean;
  /** Performance readout in the corner (for device testing). */
  showFps: boolean;
  /** Render detail: auto (adapts to the device), high 4x, balanced 3x, performance 2x. */
  graphics: 'auto' | 'high' | 'balanced' | 'performance';
}

export interface RunSummary {
  score: number;
  wave: number;
  time: number;
  kills: number;
  bosses: number;
  bestStreak: number;
  classId: string;
  difficulty: string;
  date: string;
  seed?: string;
}

export interface Records {
  bestScore: number;
  bestWave: number;
  longestTime: number;
  mostKills: number;
  mostBosses: number;
  bestStreak: number;
  /** Seconds; null until the King is defeated (Phase 2). */
  fastestKing: number | null;
  byClass: Record<string, number>;
  byDifficulty: Record<string, number>;
  top: RunSummary[];
}

export interface SaveData {
  version: number;
  settings: Settings;
  records: {
    standard: Records;
    daily: Records & { byDay: Record<string, number> };
  };
  career: {
    runs: number;
    kills: number;
    bosses: number;
    timePlayed: number;
    essence: number;
    totalEssence: number;
    /** Animals rescued over all runs. */
    rescues: number;
    coopRuns: number;
    dailyRuns: number;
    bestLevel: number;
  };
  bestiary: Record<string, { seen: number; killed: number }>;
  spellbook: { fusions: string[]; spellsLearned: string[] };
  collection: string[];
  /** Name shown on the global Top Wiz board. Empty until the player picks one. */
  wizardName: string;
  /** Story cutscenes already watched (auto-play once; rewatch from STORY). */
  story: string[];
  /** Heroes unlocked for solo play (the Battle Mage is always free). */
  heroes: string[];
  /** Wizard Tower upgrade ranks. */
  perks: Record<string, number>;
  /** Achievement ids earned. */
  achievements: string[];
  /** Hero picked for the next solo run. */
  hero: string;
}

export const DEFAULT_SETTINGS: Settings = {
  music: 0.55,
  sfx: 0.8,
  announcer: 0.9,
  controlSize: 1,
  controlOpacity: 0.6,
  crt: false,
  screenShake: true,
  damageNumbers: true,
  playerMarker: true,
  gore: true,
  hdArt: true,
  screenFx: true,
  showFps: false,
  graphics: 'auto',
};

export function emptyRecords(): Records {
  return {
    bestScore: 0, bestWave: 0, longestTime: 0, mostKills: 0, mostBosses: 0, bestStreak: 0,
    fastestKing: null, byClass: {}, byDifficulty: {}, top: [],
  };
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    settings: { ...DEFAULT_SETTINGS },
    records: { standard: emptyRecords(), daily: { ...emptyRecords(), byDay: {} } },
    career: { runs: 0, kills: 0, bosses: 0, timePlayed: 0, essence: 0, totalEssence: 0, rescues: 0, coopRuns: 0, dailyRuns: 0, bestLevel: 0 },
    bestiary: {},
    spellbook: { fusions: [], spellsLearned: [] },
    collection: [],
    wizardName: '',
    story: [],
    heroes: [],
    perks: {},
    achievements: [],
    hero: 'battle_mage',
  };
}

type Migration = (data: Record<string, unknown>) => Record<string, unknown>;

/** MIGRATIONS[n] upgrades a version-n save to version n+1. */
const MIGRATIONS: Record<number, Migration> = {
  // 0: legacy/unversioned -> 1
  0: (d) => ({ ...d, version: 1 }),
};

export function migrate(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') return defaultSave();
  let data = raw as Record<string, unknown>;
  let v = typeof data.version === 'number' ? data.version : 0;
  if (v > SAVE_VERSION) return defaultSave(); // from the future: don't guess
  while (v < SAVE_VERSION) {
    const step = MIGRATIONS[v];
    data = step ? step(data) : { ...data, version: v + 1 };
    v = data.version as number;
  }
  // Deep-merge with defaults so newly added fields always exist.
  const base = defaultSave();
  const d = data as Partial<SaveData>;
  return {
    version: SAVE_VERSION,
    settings: { ...base.settings, ...(d.settings ?? {}) },
    records: {
      standard: { ...base.records.standard, ...(d.records?.standard ?? {}) },
      daily: { ...base.records.daily, ...(d.records?.daily ?? {}) },
    },
    career: { ...base.career, ...(d.career ?? {}) },
    bestiary: { ...(d.bestiary ?? {}) },
    spellbook: { ...base.spellbook, ...(d.spellbook ?? {}) },
    collection: Array.isArray(d.collection) ? d.collection : [],
    wizardName: typeof d.wizardName === 'string' ? d.wizardName : '',
    story: Array.isArray(d.story) ? d.story : [],
    heroes: Array.isArray(d.heroes) ? d.heroes : [],
    perks: d.perks && typeof d.perks === 'object' ? { ...d.perks } : {},
    achievements: Array.isArray(d.achievements) ? d.achievements : [],
    hero: typeof d.hero === 'string' ? d.hero : 'battle_mage',
  };
}

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

let cache: SaveData | null = null;

export function loadSave(): SaveData {
  if (cache) return cache;
  const s = storage();
  try {
    const raw = s?.getItem(SAVE_KEY);
    cache = raw ? migrate(JSON.parse(raw)) : defaultSave();
  } catch {
    cache = defaultSave();
  }
  return cache;
}

export function writeSave(data: SaveData = loadSave()): void {
  cache = data;
  try {
    storage()?.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* storage full or blocked (private mode) — keep in memory */
  }
}

export function resetSave(): SaveData {
  cache = defaultSave();
  writeSave(cache);
  return cache;
}

/** For tests. */
export function _clearCache(): void {
  cache = null;
}

/** Merge a finished run into a records table; returns the list of new personal bests. */
export function applyRun(rec: Records, run: RunSummary): string[] {
  const bests: string[] = [];
  const bump = (key: 'bestScore' | 'bestWave' | 'longestTime' | 'mostKills' | 'mostBosses' | 'bestStreak', value: number, label: string) => {
    if (value > rec[key]) {
      rec[key] = value;
      bests.push(label);
    }
  };
  bump('bestScore', run.score, 'Score');
  bump('bestWave', run.wave, 'Wave');
  bump('longestTime', Math.floor(run.time), 'Survival time');
  bump('mostKills', run.kills, 'Kills');
  bump('mostBosses', run.bosses, 'Bosses');
  bump('bestStreak', run.bestStreak, 'Kill streak');
  rec.byClass[run.classId] = Math.max(rec.byClass[run.classId] ?? 0, run.score);
  rec.byDifficulty[run.difficulty] = Math.max(rec.byDifficulty[run.difficulty] ?? 0, run.score);
  rec.top = [...rec.top, run].sort((a, b) => b.score - a.score).slice(0, 10);
  return bests;
}
