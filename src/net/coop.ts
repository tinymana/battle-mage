/**
 * Online co-op: 2–4 heroes in one arena, joined with a 4-digit PIN.
 *
 * Host-authoritative. The host's browser runs the real game (waves, enemies, damage, loot, score) and streams a
 * compact snapshot ~12 times a second. Guests run only their own hero's movement locally (so it feels instant),
 * send position + aim + fire ~12 times a second, and draw everything else from the snapshots.
 */
import HD_JSON from '../../public/assets/hd/hd.json';
import { ENEMIES } from '../config/enemies';
import { deviceId, openRoom, randomPin, type NetMsg, type Room } from './room';

export const COOP_VERSION = 1;
export const MAX_PLAYERS = 4;
export const SNAP_HZ = 12;
export const INPUT_HZ = 12;

export type HeroId = 'mage' | 'wizard' | 'knight' | 'ranger' | 'necro';

export interface HeroKit {
  id: HeroId;
  name: string;
  /** Hi-res atlas key. */
  atlas: string;
  maxHp: number;
  speed: number;
  blurb: string;
  bolt: { row: number; scale: number; speed: number; dmg: number; rate: number; r: number; life: number; pierce: number; homing: number; element: 'arcane' | 'physical' | 'nature' | 'dark' };
}

/** Each guest hero's special (Q / X / touch Q): name, cooldown seconds, spell icon. */
export const SPECIALS: Record<string, { name: string; cd: number; icon: string }> = {
  wizard: { name: 'ARCANE NOVA', cd: 8, icon: 'arcane_orb' },
  knight: { name: 'SHIELD SLAM', cd: 7, icon: 'mana_shield' }, // icon only (not a spell)
  ranger: { name: 'ARROW VOLLEY', cd: 8, icon: 'hunter_arrow' },
  necro: { name: 'RAISE DEAD', cd: 12, icon: 'raise_skeletons' },
};

/** The Battle Mage is the host's hero; guests pick one of the other four. */
export const HEROES: Record<HeroId, HeroKit> = {
  mage: { id: 'mage', name: 'BATTLE MAGE', atlas: 'wizard', maxHp: 100, speed: 96, blurb: 'The last free Battle Mage. Full spellbook.',
    bolt: { row: 1, scale: 0.22, speed: 220, dmg: 10, rate: 4, r: 3, life: 1.1, pierce: 0, homing: 0.2, element: 'arcane' } },
  wizard: { id: 'wizard', name: 'WIZARD', atlas: 'hero_wizard', maxHp: 90, speed: 96, blurb: 'Seeking arcane missiles. Glass cannon. Q: Arcane Nova.',
    bolt: { row: 8, scale: 0.2, speed: 210, dmg: 12, rate: 4.2, r: 3, life: 1.2, pierce: 0, homing: 0.35, element: 'arcane' } },
  knight: { id: 'knight', name: 'KNIGHT', atlas: 'hero_knight', maxHp: 170, speed: 86, blurb: 'Holy sword waves that cut through crowds. Built like a wall. Q: Shield Slam.',
    bolt: { row: 9, scale: 0.32, speed: 175, dmg: 22, rate: 2.6, r: 7, life: 0.34, pierce: 4, homing: 0, element: 'physical' } },
  ranger: { id: 'ranger', name: 'RANGER', atlas: 'hero_ranger', maxHp: 100, speed: 106, blurb: 'Fastest feet, fastest arrows. Each one goes through a goblin. Q: Arrow Volley.',
    bolt: { row: 10, scale: 0.21, speed: 330, dmg: 9, rate: 5.6, r: 2.5, life: 0.9, pierce: 1, homing: 0, element: 'nature' } },
  necro: { id: 'necro', name: 'NECROMANCER', atlas: 'hero_necro', maxHp: 115, speed: 94, blurb: 'Slow skulls that hunt their prey and hit like a hammer. Q: Raise Dead.',
    bolt: { row: 11, scale: 0.24, speed: 135, dmg: 17, rate: 2.4, r: 4, life: 1.7, pierce: 0, homing: 0.9, element: 'dark' } },
};
/** Smash TV-style player colours: P1 gold, P2 cyan, P3 pink, P4 lime. */
export const PLAYER_COLORS = [0xffd23d, 0x5ae0ff, 0xff6ad8, 0x8aff5a];
export const PLAYER_CSS = ['#ffd23d', '#5ae0ff', '#ff6ad8', '#8aff5a'];

export const GUEST_HEROES: HeroId[] = ['wizard', 'knight', 'ranger', 'necro'];
export const HERO_IDS = Object.keys(HEROES) as HeroId[];

// ───────── index tables for the snapshot (identical on every client: same build) ─────────
export const ENEMY_IDS = Object.keys(ENEMIES);
export const SKIN_KEYS = Object.keys(HD_JSON);
export const TEX_KEYS = ['p_missile', 'p_fireball', 'p_ice', 'p_shard', 'p_bolt', 'p_dark', 'p_thorn', 'p_arrow', 'p_bullet', 'p_curse', 'p_ball', 'hdproj', 'hdeproj', 'meteor'];
export const PICKUP_KEYS = ['heart', 'coin', 'xp_blue', 'xp_purple', 'xp_gold', 'chest_common', 'chest_rare', 'chest_epic', 'chest_legendary', 'chest_mythic'];

export interface Peer {
  id: string;
  name: string;
  hero: HeroId;
  seen: number;
}

/** Hero state in snapshots: [id, x, y, hp, maxHp, down, dir, firing, heroIdx, name]. */
/** id, x, y, hp, maxHp, down, dir, pose (0 idle, 1 firing, 2 dodge, 3 hit), hero index, name */
export type HeroRow = [string, number, number, number, number, 0 | 1, number, number, number, string];

export interface Snapshot {
  /** Host clock (ms) when sent. */
  ts: number;
  wave: number;
  arena: string;
  hud: Record<string, unknown>;
  /** Enemies, stride 10: id, defIdx, skinIdx, x, y, lift, dir, pose, flags, scale*10. */
  e: number[];
  /** Projectiles, stride 6: x, y, rot*100, texIdx, frame(+1000 if flipped), scale*100. */
  p: number[];
  /** Pickups, stride 3: x, y, pickupIdx. */
  k: number[];
  /** Livestock, stride 3: x, y, kind (0 cow, 1 chicken) + 2*dir + 16*health tenths. */
  a: number[];
  /** Hazard / prop images (stride 7, see HazardSystem.mirror), sent every few snapshots. */
  z?: number[];
  /** Trap plates, stride 3: x, y, state. */
  r?: number[];
  h: HeroRow[];
  /** One-shot events since the last snapshot. */
  ev: CoopEvent[];
}

export type CoopEvent =
  | { k: 'kill'; x: number; y: number; d: number; s: number; el: string | null; o: boolean }
  | { k: 'ui'; n: string; d: unknown }
  | { k: 'sfx'; n: string }
  | { k: 'say'; n: string }
  | { k: 'music'; n: string };

export const EV_UI = new Set(['banner', 'callout', 'comboTier', 'comboEnd', 'loot']);

/**
 * The lobby + message plumbing. One per co-op session, host or guest.
 */
export class CoopSession {
  readonly id = deviceId();
  room: Room | null = null;
  pin = '';
  role: 'host' | 'guest' = 'host';
  name = '';
  hero: HeroId = 'mage';
  /** Everyone in the room, host first, including me. */
  players: Peer[] = [];
  hostId = '';
  started = false;
  private timer = 0;
  private handlers = new Map<string, ((m: NetMsg) => void)[]>();
  onLobby: () => void = () => {};
  onError: (why: string) => void = () => {};

  on(t: string, cb: (m: NetMsg) => void): void {
    const list = this.handlers.get(t) ?? [];
    list.push(cb);
    this.handlers.set(t, list);
  }

  send(t: string, body: Record<string, unknown> = {}): void {
    this.room?.send({ t, f: this.id, ...body });
  }

  get isHost(): boolean {
    return this.role === 'host';
  }

  get me(): Peer {
    return { id: this.id, name: this.name, hero: this.hero, seen: Date.now() };
  }

  /** Host: open a fresh room. */
  async host(name: string): Promise<string> {
    this.role = 'host';
    this.name = name;
    this.hero = 'mage';
    this.hostId = this.id;
    this.pin = randomPin();
    this.players = [this.me];
    await this.open();
    this.timer = window.setInterval(() => this.hostTick(), 1000);
    this.onLobby();
    return this.pin;
  }

  /** Guest: join a room by PIN. Resolves when the host answers. */
  async join(pin: string, name: string, hero: HeroId): Promise<void> {
    this.role = 'guest';
    this.name = name;
    this.hero = hero;
    this.pin = pin;
    await this.open();
    await new Promise<void>((resolve, reject) => {
      let tries = 0;
      const knock = () => {
        if (this.hostId) return resolve();
        if (++tries > 12) return reject(new Error('no-room'));
        this.send('hello', { name: this.name, hero: this.hero, v: COOP_VERSION });
        window.setTimeout(knock, 700);
      };
      knock();
    });
    this.timer = window.setInterval(() => this.guestTick(), 1500);
  }

  private async open() {
    this.room?.close();
    this.room = openRoom(this.pin);
    this.room.onMessage((m) => this.receive(m));
    await this.room.ready;
  }

  private receive(m: NetMsg) {
    if (!m || m.f === this.id) return;
    if (this.isHost) {
      if (m.t === 'hello') {
        if (m.v !== COOP_VERSION) return this.send('reject', { to: m.f, why: 'version' });
        let p = this.players.find((x) => x.id === m.f);
        if (!p) {
          if (this.players.length >= MAX_PLAYERS) return this.send('reject', { to: m.f, why: 'full' });
          if (this.started) return this.send('reject', { to: m.f, why: 'started' });
          p = { id: m.f, name: String(m.name ?? 'WIZARD').slice(0, 14), hero: (GUEST_HEROES.includes(m.hero as HeroId) ? m.hero : 'wizard') as HeroId, seen: Date.now() };
          this.players.push(p);
          this.onLobby();
        }
        p.seen = Date.now();
        this.broadcastLobby();
      } else if (m.t === 'pick') {
        const p = this.players.find((x) => x.id === m.f);
        if (p && GUEST_HEROES.includes(m.hero as HeroId)) {
          p.hero = m.hero as HeroId;
          this.broadcastLobby();
          this.onLobby();
        }
      } else if (m.t === 'bye') {
        this.players = this.players.filter((x) => x.id !== m.f);
        this.broadcastLobby();
        this.onLobby();
      } else {
        const p = this.players.find((x) => x.id === m.f);
        if (p) p.seen = Date.now();
      }
    } else {
      if (m.t === 'lobby') {
        const list = m.players as Peer[];
        if (!list.some((p) => p.id === this.id)) {
          // The host dropped us (timed out); knock again.
          if (this.hostId && !this.started) this.send('hello', { name: this.name, hero: this.hero, v: COOP_VERSION });
          return;
        }
        this.hostId = m.f;
        this.players = list;
        this.started = !!m.started;
        this.onLobby();
      } else if (m.t === 'reject' && m.to === this.id) {
        this.onError(String(m.why));
        this.leave();
        return;
      }
      if (m.f === this.hostId && this.players[0]) this.players[0].seen = Date.now();
    }
    for (const cb of this.handlers.get(m.t) ?? []) cb(m);
  }

  broadcastLobby(): void {
    this.send('lobby', { players: this.players, started: this.started });
  }

  private hostTick() {
    const now = Date.now();
    const before = this.players.length;
    // Drop guests we haven't heard from in a while (in-game the host's coop code handles the hero).
    this.players = this.players.filter((p) => p.id === this.id || now - p.seen < (this.started ? 12000 : 7000));
    if (this.players.length !== before) this.onLobby();
    this.broadcastLobby();
  }

  private guestTick() {
    this.send('hb');
    const host = this.players[0];
    if (host && Date.now() - host.seen > 9000) this.onError('host-left');
  }

  pick(hero: HeroId): void {
    this.hero = hero;
    if (!this.isHost) this.send('pick', { hero });
  }

  /** Host: everyone in, go. */
  start(seed: string): void {
    this.started = true;
    this.send('start', { seed, players: this.players });
    this.broadcastLobby();
  }

  leave(): void {
    this.send('bye');
    window.clearInterval(this.timer);
    this.room?.close();
    this.room = null;
    this.players = [];
    this.hostId = '';
    this.started = false;
    this.handlers.clear();
  }

  /** "ANA + BOB + CY" for the co-op board. */
  crew(): string {
    return this.players.map((p) => p.name).join(' + ').slice(0, 64);
  }
}

/** The invite link for a room: opens the game straight into the join screen with the PIN filled in. */
export function inviteUrl(pin: string): string {
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('join', pin);
  if (new URLSearchParams(location.search).get('net') === 'local') u.searchParams.set('net', 'local');
  return u.toString();
}
