/**
 * Leaderboards. Personal records always live in the local save. The global
 * boards (TOP WIZ = farthest wave, HIGH SCORES, DAILY) live in Supabase and
 * are reached only through two SECURITY DEFINER functions:
 *   battlemage_submit(...)  – validates + stores a run (plausibility checks server-side)
 *   battlemage_top(...)     – best run per wizard, ordered by wave or score
 * The table itself has RLS on and no policies, so the publishable key below
 * can do nothing except call those two functions.
 */
const DEFAULT_URL = 'https://epvpekylasvxoipxyvku.supabase.co';
const DEFAULT_KEY = 'sb_publishable_TLoH_YF1GCoDR4ts-hPLnQ_N12xZ-YT';

export type Board = 'standard' | 'daily' | 'coop';
export type Order = 'wave' | 'score';

export interface GlobalRow {
  rank: number;
  name: string;
  wave: number;
  score: number;
  seconds: number;
  class_id: string;
  created_at: string;
  crew?: string | null;
  players?: number;
}

export interface RunSubmission {
  runId: string;
  name: string;
  wave: number;
  score: number;
  seconds: number;
  classId: string;
  board: Board;
  day?: string;
  kingSeconds?: number | null;
  crew?: string;
  players?: number;
}

export function cleanName(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
}

export class GlobalLeaderboard {
  constructor(private url: string, private key: string) {}

  private async rpc<T>(fn: string, body: Record<string, unknown>): Promise<T> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`${this.url}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: this.key, Authorization: `Bearer ${this.key}` },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`${fn}: HTTP ${res.status}`);
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  async submit(r: RunSubmission): Promise<boolean> {
    try {
      return await this.rpc<boolean>('battlemage_submit', {
        p_run_id: r.runId,
        p_name: cleanName(r.name),
        p_wave: r.wave,
        p_score: Math.floor(r.score),
        p_seconds: Math.floor(r.seconds),
        p_class_id: r.classId,
        p_board: r.board,
        p_day: r.board === 'daily' ? r.day ?? null : null,
        p_king_seconds: r.kingSeconds ?? null,
        p_version: __APP_VERSION__,
        p_crew: r.board === 'coop' ? r.crew ?? null : null,
        p_players: r.board === 'coop' ? r.players ?? 2 : 1,
      });
    } catch {
      return false;
    }
  }

  async top(board: Board, order: Order, limit = 50, day?: string): Promise<GlobalRow[] | null> {
    try {
      return await this.rpc<GlobalRow[]>('battlemage_top', { p_board: board, p_order: order, p_limit: limit, p_day: board === 'daily' ? day ?? null : null });
    } catch {
      return null;
    }
  }
}

export function globalLeaderboard(): GlobalLeaderboard | null {
  const env = import.meta.env as Record<string, string | undefined>;
  if (env.VITE_LEADERBOARD_DISABLED === '1') return null;
  return new GlobalLeaderboard(env.VITE_LEADERBOARD_URL || DEFAULT_URL, env.VITE_LEADERBOARD_KEY || DEFAULT_KEY);
}
