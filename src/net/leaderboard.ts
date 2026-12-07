/**
 * Leaderboard adapters. The game always records personal bests locally.
 * A remote adapter is prepared for global boards but stays disabled until a
 * backend is configured (no paid services required for release).
 *
 * To enable: set VITE_LEADERBOARD_URL (and optionally VITE_LEADERBOARD_KEY)
 * at build time, pointing at an endpoint that implements:
 *   POST {url}/scores        body: ScoreEntry           -> 200
 *   GET  {url}/scores?board=standard|daily&day=YYYY-MM-DD&limit=50 -> ScoreEntry[]
 * (A Supabase table + RLS insert policy, Cloudflare Worker or similar fits.)
 */
import { loadSave } from '../core/save';

export interface ScoreEntry {
  name: string;
  score: number;
  wave: number;
  time: number;
  classId: string;
  board: 'standard' | 'daily';
  day?: string;
  version: string;
}

export interface LeaderboardAdapter {
  readonly name: string;
  readonly global: boolean;
  submit(entry: ScoreEntry): Promise<boolean>;
  top(board: 'standard' | 'daily', limit: number, day?: string): Promise<ScoreEntry[]>;
}

export class LocalLeaderboard implements LeaderboardAdapter {
  readonly name = 'Personal';
  readonly global = false;

  async submit(): Promise<boolean> {
    return true; // GameScene writes local records directly via the save system.
  }

  async top(board: 'standard' | 'daily', limit: number): Promise<ScoreEntry[]> {
    const rec = board === 'daily' ? loadSave().records.daily : loadSave().records.standard;
    return rec.top.slice(0, limit).map((r) => ({
      name: 'YOU', score: r.score, wave: r.wave, time: r.time, classId: r.classId, board, day: r.seed, version: __APP_VERSION__,
    }));
  }
}

export class RemoteLeaderboard implements LeaderboardAdapter {
  readonly name = 'Global';
  readonly global = true;

  constructor(private url: string, private key?: string) {}

  private headers(): HeadersInit {
    return { 'Content-Type': 'application/json', ...(this.key ? { apikey: this.key, Authorization: `Bearer ${this.key}` } : {}) };
  }

  async submit(entry: ScoreEntry): Promise<boolean> {
    try {
      const res = await fetch(`${this.url}/scores`, { method: 'POST', headers: this.headers(), body: JSON.stringify(entry) });
      return res.ok;
    } catch {
      return false;
    }
  }

  async top(board: 'standard' | 'daily', limit: number, day?: string): Promise<ScoreEntry[]> {
    try {
      const q = new URLSearchParams({ board, limit: String(limit), ...(day ? { day } : {}) });
      const res = await fetch(`${this.url}/scores?${q}`, { headers: this.headers() });
      return res.ok ? ((await res.json()) as ScoreEntry[]) : [];
    } catch {
      return [];
    }
  }
}

export function remoteLeaderboard(): RemoteLeaderboard | null {
  const url = import.meta.env.VITE_LEADERBOARD_URL as string | undefined;
  return url ? new RemoteLeaderboard(url, import.meta.env.VITE_LEADERBOARD_KEY as string | undefined) : null;
}
