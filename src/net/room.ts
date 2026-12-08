/**
 * A co-op room: a broadcast channel everyone in the room shares, named by its 4-digit PIN.
 *
 *  - Online: Supabase Realtime broadcast on the leaderboard project (no game server to host, no cold starts).
 *  - Local:  BroadcastChannel between tabs of one browser (`?net=local`), used by the automated co-op tests.
 *
 * Messages are small JSON objects { t: type, f: senderId, ... }. Delivery is best-effort and unordered across
 * senders, which is all the co-op protocol needs (inputs and snapshots are newest-wins).
 */
import { RealtimeClient, type RealtimeChannel } from '@supabase/realtime-js';

const SUPABASE_URL = 'https://epvpekylasvxoipxyvku.supabase.co';
const SUPABASE_KEY = 'sb_publishable_TLoH_YF1GCoDR4ts-hPLnQ_N12xZ-YT';

export interface NetMsg {
  t: string;
  f: string;
  [k: string]: unknown;
}

export interface Room {
  readonly pin: string;
  send(msg: NetMsg): void;
  onMessage(cb: (msg: NetMsg) => void): void;
  /** Resolves once the channel is live (or rejects after a timeout). */
  ready: Promise<void>;
  close(): void;
}

function useLocal(): boolean {
  try {
    return new URLSearchParams(location.search).get('net') === 'local';
  } catch {
    return false;
  }
}

class LocalRoom implements Room {
  private ch: BroadcastChannel;
  private cbs: ((m: NetMsg) => void)[] = [];
  ready = Promise.resolve();
  constructor(readonly pin: string) {
    this.ch = new BroadcastChannel(`battlemage-coop-${pin}`);
    this.ch.onmessage = (e) => this.cbs.forEach((cb) => cb(e.data as NetMsg));
  }
  send(msg: NetMsg) {
    this.ch.postMessage(msg);
  }
  onMessage(cb: (m: NetMsg) => void) {
    this.cbs.push(cb);
  }
  close() {
    this.ch.close();
    this.cbs = [];
  }
}

let client: RealtimeClient | null = null;
function realtime(): RealtimeClient {
  if (!client) {
    client = new RealtimeClient(`${SUPABASE_URL.replace('https', 'wss')}/realtime/v1`, {
      params: { apikey: SUPABASE_KEY, eventsPerSecond: 40 },
    });
  }
  return client;
}

class SupabaseRoom implements Room {
  private ch: RealtimeChannel;
  private cbs: ((m: NetMsg) => void)[] = [];
  ready: Promise<void>;
  constructor(readonly pin: string) {
    this.ch = realtime().channel(`battlemage-coop-${pin}`, { config: { broadcast: { self: false, ack: false } } });
    this.ch.on('broadcast', { event: 'm' }, ({ payload }) => this.cbs.forEach((cb) => cb(payload as NetMsg)));
    this.ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), 10000);
      this.ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timer);
          resolve();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          clearTimeout(timer);
          reject(new Error(status));
        }
      });
    });
  }
  send(msg: NetMsg) {
    void this.ch.send({ type: 'broadcast', event: 'm', payload: msg });
  }
  onMessage(cb: (m: NetMsg) => void) {
    this.cbs.push(cb);
  }
  close() {
    this.cbs = [];
    void this.ch.unsubscribe();
    realtime().removeChannel(this.ch);
  }
}

export function openRoom(pin: string): Room {
  return useLocal() ? new LocalRoom(pin) : new SupabaseRoom(pin);
}

export function randomPin(): string {
  return String(1000 + Math.floor(Math.random() * 9000));
}

/** A stable anonymous id for this device (survives reloads so a dropped player can rejoin as themselves). */
export function deviceId(): string {
  try {
    let id = sessionStorage.getItem('bm-coop-id');
    if (!id) {
      id = Math.random().toString(36).slice(2, 10);
      sessionStorage.setItem('bm-coop-id', id);
    }
    return id;
  } catch {
    return Math.random().toString(36).slice(2, 10);
  }
}
