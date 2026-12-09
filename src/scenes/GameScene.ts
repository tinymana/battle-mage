/**
 * The arena. Orchestrates player control, combat, enemies, waves, pickups,
 * the Panic Meter and scoring, and feeds the HTML HUD.
 */
import { titleEarnedAt } from '../config/titles';
import { HeroMarker, MARKER_COLORS } from '../game/marker';
import Phaser from 'phaser';
import { applyHd, dir8, Pose, POSE_DODGE, POSE_HIT } from '../art/hd';
import { SpellFx } from '../game/spellfx';
import { ComicFx, type ComicWord } from '../game/bursts';
import PICKUPS_META from '../../public/assets/hd/pickups.json';
import { KingBalcony } from '../game/king';
import { factionFor, skinFor, SKIN_NAMES, FACTION_START, FACTION_LAP } from '../config/factions';
import { CoopHost } from '../net/coopHost';
import type { CoopSession } from '../net/coop';
import { audio, type AnnouncerKey, type SfxName, type VoiceSlug } from '../audio/audio';
import { torchPositions } from '../art/arena';
import { ARENA, CURSE, DROPS, ESSENCE, PANIC, PLAYER, SCORING, xpToNext } from '../config/balance';
import { FrameWatch, renderScale } from '../core/quality';
import { ENEMIES } from '../config/enemies';
import { DISCIPLINES, SKILL_NODES } from '../config/skills';
import { SPELLS } from '../config/spells';
import type { Element, EnemyId, SlotId, Stats } from '../config/types';
import { getWave, CAMPAIGN_FINAL_WAVE, KING_WAVE, madnessLevel, MADNESS_START, waveParams as baseParams, livestockFor, LIVESTOCK, type ArenaKey, type WaveDef, type WaveParams } from '../config/waves';
import { ARENA_NAMES } from '../art/arena2';
import { AllySystem } from '../game/allies';
import { HazardSystem } from '../game/hazards';
import { GoreSystem } from '../game/gore';
import { Juice } from '../game/juice';
import { LivestockSystem, type AnimalKind, type LostHow } from '../game/livestock';
import { makeItem, rollRarity, RARITY, SLOT_NAME, type Item, type Rarity } from '../game/items';
import { Rng, dailyKey, hashSeed } from '../core/rng';
import { applyRun, loadSave, writeSave, type RunSummary, type SaveData } from '../core/save';
import { grantAchievements, heroOwned, type RunProgress } from '../core/progress';
import { perkRank, perkStats } from '../config/perks';
import { fusionsAvailable, type FusionDef } from '../config/fusions';
import { CLASSES } from '../config/classes';
import { ACH_BY_ID } from '../config/achievements';
import { Build, SLOT_ORDER, HEALTH_PER_LEVEL_COMPLETE } from '../game/build';
import { Combat } from '../game/combat';
import { EnemySystem } from '../game/enemies';
import { Fx } from '../game/fx';
import type { InputFrame, InputManager } from '../game/input';
import type { Enemy, Pickup, PickupKind } from '../game/types';
import { WaveDirector } from '../game/waves';
import type { PlayerState, World } from '../game/world';
import { commands, ui, type HudState } from '../ui/bus';

const W = ARENA.width;
/** Sounds loud enough to punch the screen (barrel shockwave strength). */
const BIG_SOUNDS: Partial<Record<SfxName, number>> = { explosion: 0.4, meteor: 0.55, thunder: 0.45, nova: 0.25, smash: 0.3, boss_roar: 0.4, breath: 0.2, trap: 0.15 };
const H = ARENA.height;
const WX = ARENA.wallX;
const WT = ARENA.wallTop;
const WB = ARENA.wallBottom;
const MAX_PICKUPS = 320;
const PICKUP_FRAME = Object.fromEntries(PICKUPS_META.names.map((n, i) => [n, i])) as Record<string, number>;
const CHEST_OF: Record<string, string> = { common: 'common', uncommon: 'common', rare: 'rare', epic: 'epic', legendary: 'legendary', mythic: 'mythic' };

export interface GameStartData {
  mode: 'standard' | 'daily';
  seed?: string;
  classId?: string;
  debug?: boolean;
  /** Online co-op: this browser hosts the room. */
  coop?: CoopSession;
}

export class GameScene extends Phaser.Scene implements World {
  player!: PlayerState;
  build!: Build;
  /** Online co-op (host). */
  coop: CoopHost | null = null;
  private coopSession: CoopSession | null = null;
  lastHud: HudState | null = null;
  fx!: Fx;
  enemies!: EnemySystem;
  combat!: Combat;
  waves!: WaveDirector;
  rng!: { spawn: Rng; loot: Rng; ai: Rng };
  allies!: AllySystem;
  hazards!: HazardSystem;
  livestock!: LivestockSystem;
  gore!: GoreSystem;
  spellFx!: SpellFx;
  comic!: ComicFx;
  king!: KingBalcony;
  juice!: Juice;
  private rescueChain = 0;
  lives = SCORING.startLives;
  private nextLifeAt = SCORING.extraLifeEvery;
  private lostCalloutT = 0;
  private comboTier = 0;
  private lastComboAnnounceT = -10;
  private zoom!: Phaser.GameObjects.Graphics;
  private zoomRings: { t: number; x: number; y: number; hue: number }[] = [];
  private bg!: Phaser.GameObjects.Image;
  private border!: Phaser.GameObjects.Graphics;
  arenaKey: ArenaKey = 'goblin_forest';
  private gearT = { frost: 6, breath: 4 };
  kingTime: number | null = null;
  readonly runId = (typeof crypto !== 'undefined' && 'randomUUID' in crypto) ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  discoveredItems: string[] = [];
  private input2!: InputManager;
  private tele!: Phaser.GameObjects.Graphics;
  private playerSprite!: Phaser.GameObjects.Sprite;
  marker!: HeroMarker;
  private playerShadow!: Phaser.GameObjects.Image;
  private reticle!: Phaser.GameObjects.Image;
  private aura!: Phaser.GameObjects.Image;
  private torches: Phaser.GameObjects.Image[] = [];
  pickups: Pickup[] = [];
  private unsub: (() => void)[] = [];

  runTime = 0;
  private mode: 'standard' | 'daily' = 'standard';
  private seed = '';
  private debug = false;
  private cheated = false;
  paused = false;
  over = false;
  private timeScale = 1;
  private slowT = 0;
  private hudT = 0;
  private deathT = 0;

  panic = 0;
  panicActive = false;
  private panicT = 0;
  private panicIdle = 0;
  private panicFullAnnounced = false;

  score = 0;
  kills = 0;
  bossesKilled = 0;
  gold = 0;
  xp = 0;
  private streak = 0;
  private streakT = 0;
  bestStreak = 0;
  private multiplier = 1;
  private multiCount = 0;
  private multiT = 0;
  private lastAnnounceT = -10;
  private pickupCombo = 0;
  private pickupComboT = 0;
  private killsByType: Record<string, number> = {};
  lastFrame: InputFrame | null = null;

  /** Phase 3 progress for this run. */
  private perksOn = true;
  private runRescues = 0;
  private bossIds = new Set<string>();
  private feats = new Set<string>();
  private livesLost = 0;
  private achT = 1;
  /** Achievements earned this run (for the game-over screen). */
  private awards: string[] = [];

  constructor() {
    super('game');
  }

  get phaser(): Phaser.Scene {
    return this;
  }

  get wave(): number {
    return this.waves?.wave ?? 0;
  }

  init(data: GameStartData): void {
    this.mode = data.mode ?? 'standard';
    this.debug = !!data.debug;
    this.seed = data.seed ?? (this.mode === 'daily' ? `daily-${dailyKey()}` : `run-${Date.now()}-${Math.floor(Math.random() * 1e9)}`);
    const base = hashSeed(this.seed);
    this.rng = { spawn: new Rng(base ^ 0x1234), loot: new Rng(base ^ 0x5678), ai: new Rng(base ^ 0x9abc) };
    this.coopSession = data.coop ?? null;
    // The co-op host is always the Battle Mage; solo runs use the picked (unlocked) hero.
    const save = loadSave();
    const hero = this.coopSession ? 'battle_mage' : data.classId ?? 'battle_mage';
    this.build = new Build(heroOwned(save, hero) ? hero : 'battle_mage');
    // Wizard Tower upgrades (off in the daily challenge, where everyone starts equal).
    this.perksOn = this.mode !== 'daily';
    if (this.perksOn) {
      this.build.perks = perkStats(save.perks);
      this.build.points += perkRank(save.perks, 'tome');
    }
    Object.assign(this, {
      runTime: 0, paused: false, over: false, timeScale: 1, slowT: 0, hudT: 0, deathT: 0, panic: 0, panicActive: false,
      panicT: 0, panicIdle: 0, panicFullAnnounced: false, score: 0, kills: 0, bossesKilled: 0, gold: 0, xp: 0, streak: 0,
      streakT: 0, bestStreak: 0, multiplier: 1, multiCount: 0, multiT: 0, lastAnnounceT: -10, pickupCombo: 0, pickupComboT: 0,
      killsByType: {}, cheated: false, pickups: [], torches: [], unsub: [], timers: [], arenaKey: 'goblin_forest',
      gearT: { frost: 6, breath: 4 }, kingTime: null, discoveredItems: [], rescueChain: 0, lostCalloutT: 0, comboTier: 0, lives: SCORING.startLives, nextLifeAt: SCORING.extraLifeEvery,
      lastComboAnnounceT: -10, zoomRings: [], runRescues: 0, bossIds: new Set<string>(), feats: new Set<string>(), livesLost: 0, achT: 1, awards: [],
    });
  }

  create(): void {
    this.input2 = this.registry.get('input') as InputManager;
    const settings = loadSave().settings;
    this.bg = this.add.image(0, 0, 'arena_goblin_forest').setOrigin(0).setDepth(-100);
    this.border = this.add.graphics().setDepth(-90);
    for (const [x, y] of torchPositions()) {
      this.torches.push(this.add.image(x + 1, y - 2, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff8a1c).setAlpha(0.5).setDepth(-50).setScale(1.2));
    }
    this.tele = this.add.graphics().setDepth(0);
    // Draw the 480x240 world at RENDER_SCALE x detail (camera zoom from the top-left).
    this.cameras.main.setOrigin(0, 0).setZoom(renderScale()).setScroll(0, 0);
    this.frameWatch = new FrameWatch(this.game, () => loadSave().settings.graphics);
    this.fx = new Fx(this);
    this.gore = new GoreSystem(this);
    this.spellFx = new SpellFx(this);
    this.comic = new ComicFx(this);
    this.king = new KingBalcony(this);
    this.gore.enabled = loadSave().settings.gore;
    this.hdArt = loadSave().settings.hdArt;
    this.juice = new Juice(this);
    this.juice.setEnabled(loadSave().settings.screenFx);
    this.fx.shakeEnabled = settings.screenShake;
    this.fx.numbersEnabled = settings.damageNumbers;

    if (this.perksOn) this.lives += perkRank(loadSave().perks, 'spare');
    const st = this.build.stats();
    this.player = {
      x: W / 2, y: H / 2 + 10, vx: 0, vy: 0, radius: PLAYER.radius, hp: st.maxHealth, mana: st.maxMana,
      invulnT: 1, dashT: 0, dashCd: 0, dashVx: 0, dashVy: 0, aimX: 1, aimY: 0, facing: 1, cursedT: 0, castAnimT: 0, castPose: 0,
      alive: true, cooldowns: {}, boltTimers: { primary: 0, secondary: 0 }, damageTakenThisWave: 0,
    };
    this.aura = this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0x9b5cff).setAlpha(0.25).setScale(2.2).setDepth(1);
    this.playerShadow = this.add.image(0, 0, 'shadow').setAlpha(0.5).setDepth(1);
    this.playerSprite = this.add.sprite(0, 0, 'wizard', 0).setOrigin(0.5, 0.92);
    this.reticle = this.add.image(0, 0, 'reticle').setDepth(8000).setAlpha(0.85);
    this.marker = new HeroMarker(this, this.playerSprite, MARKER_COLORS.me, true);
    this.marker.setEnabled(settings.playerMarker !== false);

    for (let i = 0; i < MAX_PICKUPS; i++) {
      const sprite = this.add.image(0, 0, 'crystal_blue').setVisible(false).setDepth(2);
      this.pickups.push({ active: false, kind: 'xp', x: 0, y: 0, vx: 0, vy: 0, value: 0, life: 0, magnet: false, sprite, bob: 0 });
    }

    this.enemies = new EnemySystem(this);
    this.combat = new Combat(this, this.enemies);
    this.enemies.combat = this.combat;
    this.allies = new AllySystem(this, this.enemies, this.combat);
    this.hazards = new HazardSystem(this, this.enemies, this.combat);
    this.hazards.setArena('goblin_forest');
    this.livestock = new LivestockSystem(this, this.enemies, this.hazards);
    this.livestock.onRescue = (r) => this.onRescue(r.kind, r.x, r.y);
    this.livestock.onLost = (kind, how, x, y) => {
      this.gore.animal(x, y, how === 'roasted');
      this.onLivestockLost(kind, how);
    };
    this.zoom = this.add.graphics().setDepth(5000);
    this.waves = new WaveDirector(this, this.enemies, this.combat);
    this.waves.onStarted = (def) => this.onWaveStarted(def);
    this.waves.onCleared = (wave) => this.onWaveCleared(wave);

    this.input2.screenToWorld = (cx, cy) => {
      const rect = this.game.canvas.getBoundingClientRect();
      return { x: ((cx - rect.left) / rect.width) * W, y: ((cy - rect.top) / rect.height) * H };
    };
    this.input2.playerPos = () => ({ x: this.player.x, y: this.player.y - 9 });
    this.input2.reset();
    this.input2.enabled = true;

    this.unsub.push(
      commands.on('pause', (p) => this.setPaused(p)),
      commands.on('nextWave', () => {
        if (this.waves.phase === 'recovery') this.waves.recoveryT = 0;
      }),
      commands.on('holdRecovery', (h) => {
        this.waves.recoveryHold = h;
      }),
      commands.on('buildChanged', () => this.onBuildChanged()),
    );
    this.events.once('shutdown', () => this.cleanup());
    this.events.once('destroy', () => this.cleanup());

    const testWave = this.testStartWave();
    if (testWave > 1) this.fastForwardTo(testWave);
    this.waves.start(testWave);
    ui.emit('started', { mode: this.mode });
    this.time_(0.4, () => this.voice('begin'));
    audio.playMusic('battle');
    if (this.coopSession) this.coop = new CoopHost(this, this.coopSession);
    this.exposeDebug();
  }

  private cleanup() {
    for (const u of this.unsub) u();
    this.unsub = [];
    this.coop?.destroy();
    this.coop = null;
    this.coopSession?.leave();
    this.coopSession = null;
  }

  // ───────── co-op hooks (World) ─────────
  focus(e: Enemy | null): void {
    this.coop?.focus(e);
  }

  crewSize(): number {
    return this.coop ? Math.max(1, this.coop.session.players.length) : 1;
  }

  eachHero(fn: (p: PlayerState) => void): void {
    const host = this.coop ? this.coop.hostSt : this.player;
    if (!this.coop?.hostDown) fn(host);
    if (!this.coop) return;
    for (const st of this.coop.others()) {
      this.player = st;
      try {
        fn(st);
      } finally {
        this.player = host;
      }
    }
  }

  otherHeroes(): PlayerState[] {
    return this.coop ? this.coop.others() : [];
  }

  hurtHero(p: PlayerState, amount: number, fromX: number, fromY: number): boolean {
    return this.coop ? this.coop.hurt(p, amount, fromX, fromY) : false;
  }

  coopKill(e: Enemy, element: Element | null, overkill: boolean): void {
    this.coop?.kill(e, element, overkill);
  }

  // ───────────────────────── World interface ─────────────────────────
  stats(): Stats {
    return this.build.stats();
  }

  telegraph(): Phaser.GameObjects.Graphics {
    return this.tele;
  }

  waveParams(): WaveParams {
    return this.waves?.def?.params ?? baseParams(Math.max(1, this.waves?.wave ?? 1));
  }

  summon(kind: 'skeleton' | 'wolf', x: number, y: number, count: number, dmg: number, life: number): void {
    this.allies.spawn(kind, x, y, count, dmg, life);
  }

  hitBarrel(x: number, y: number, r: number): boolean {
    return this.hazards.hitBarrel(x, y, r);
  }

  dropLoot(kind: 'xp' | 'gold' | 'heart', x: number, y: number, value: number): void {
    this.dropPickup(kind, x, y, value, 70);
  }

  sfx(name: SfxName, pitch = 1): void {
    audio.sfx(name, pitch);
    this.coop?.sfx(name);
    // Big noises punch the whole screen.
    const k = BIG_SOUNDS[name];
    if (k && this.juice) {
      this.juice.kick(k);
      if (k >= 0.35) this.juice.stop(30);
    }
  }

  announce(key: AnnouncerKey): void {
    audio.announce(key);
    this.coop?.say(key);
    ui.emit('callout', { text: key, kind: 'announcer' });
  }

  voice(slug: VoiceSlug): void {
    audio.line(slug);
  }

  callout(text: string, kind: 'info' | 'warn' | 'big' = 'info'): void {
    ui.emit('callout', { text, kind });
  }

  addPanic(amount: number): void {
    if (this.panicActive || !this.player.alive || amount <= 0) return;
    this.panic = Math.min(PANIC.max, this.panic + amount * (1 + this.build.mod('panicGain')));
    this.panicIdle = 0;
  }

  damagePlayer(amount: number, fromX: number, fromY: number, opts: { curse?: boolean; unblockable?: boolean } = {}): boolean {
    const p = this.player;
    // Co-op: an enemy hunting another hero landed a hit on them.
    if (this.coop && p !== this.coop.hostSt) return this.coop.hurt(p, amount, fromX, fromY);
    if (!p.alive || this.over || this.coop?.hostDown) return false;
    if (!opts.unblockable && (p.invulnT > 0 || p.dashT > 0)) return false;
    if (this.debug && (window as unknown as { __BM_GOD?: boolean }).__BM_GOD) return false;
    const st = this.stats();
    let dmg = (amount * 100) / (100 + st.armor);
    if (p.cursedT > 0) dmg *= CURSE.damageTakenMult;
    const ms = this.build.mod('manaShield');
    if (ms && p.mana > 0) {
      const absorbed = Math.min(p.mana, dmg * (0.15 + 0.1 * ms));
      p.mana -= absorbed;
      dmg -= absorbed;
      this.fx.burst(p.x, p.y - 10, 0x6ad8ff, 6, 40, 0.3);
    }
    if (this.combat.souls > 0) {
      this.combat.souls = 0;
    }
    const th = this.build.mod('thorns');
    if (th) this.combat.thornBurst(th);
    p.hp -= dmg;
    p.damageTakenThisWave += dmg;
    if (this.streak > 0) this.comboEnd(true);
    p.invulnT = PLAYER.hurtInvulnerability;
    p.hitT = 0.28;
    const dx = p.x - fromX;
    const dy = p.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    p.vx += (dx / d) * 80;
    p.vy += (dy / d) * 80;
    if (opts.curse) {
      if (p.cursedT <= 0) {
        this.callout('CURSED!', 'warn');
        this.voice('cursed');
      }
      p.cursedT = CURSE.duration;
    }
    this.fx.text(p.x, p.y - 24, `-${Math.round(dmg)}`, '#ff5a5a');
    this.gore.playerHit(p.x, p.y, fromX, fromY, dmg);
    if (dmg >= 15) this.comic.word('oof', p.x, p.y - 8, 1.1);
    this.king.react('point', 1.3);
    this.juice.flash('red', 0.18);
    this.juice.kick(0.22);
    this.juice.stop(35);
    if (dmg >= this.stats().maxHealth * 0.1) this.juice.splatter(dmg >= this.stats().maxHealth * 0.25 ? 3 : 1);
    this.fx.burst(p.x, p.y - 8, 0xff3040, 8, 60);
    this.fx.shake(3);
    this.cameras.main.flash(90, 120, 0, 20, true);
    this.sfx('player_hurt');
    if (p.hp <= 0) this.die();
    return true;
  }

  onEnemyKilled(e: Enemy, element: Element | null): void {
    void element;
    const def = e.def;
    if (def.id !== 'illusion') {
      this.kills++;
      this.killsByType[def.id] = (this.killsByType[def.id] ?? 0) + 1;
    }
    // Score with the combo (kill-streak) multiplier.
    this.comboHit();
    this.score += Math.round(def.score * (e.elite ? 2 : 1) * this.multiplier);
    // Multi-kill tracking.
    this.multiCount = this.multiT > 0 ? this.multiCount + 1 : 1;
    this.multiT = SCORING.multiKillWindow;

    const p = this.player;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < PANIC.fill.closeKillRadius) this.addPanic(PANIC.fill.closeKill);
    // Juice: every kill thumps, the combo makes it heavier, big kills freeze the frame.
    const overkill = e.hp < -e.maxHp * 0.6;
    this.fx.shake(0.8 + Math.min(2.5, this.streak / 35));
    if (def.boss) {
      this.king.react('hurt', 2.4, true);
      this.juice.stop(280);
      this.juice.kick(1.2);
      this.juice.flash('gold', 0.3);
      this.juice.splatter(7, true);
      this.fx.shake(9);
    } else if (e.champion || e.elite) {
      this.juice.stop(60);
      this.juice.kick(0.4);
      this.fx.shake(3);
      if (d < 60) this.juice.splatter(2);
    } else if (overkill) {
      this.juice.stop(22);
      this.juice.kick(0.15);
      if (d < 50 && Math.random() < 0.5) this.juice.splatter(1);
    } else if (d < 30 && Math.random() < 0.3) this.juice.splatter(1);
    this.comicKill(e, element, overkill);
    if (this.build.cls.id === 'necromancer' && !def.summon && Math.random() < (e.elite || e.champion ? 0.5 : 0.06)) {
      this.summon('skeleton', e.x, e.y, 1, 9 * this.stats().spellPower, 9);
    }
    const sh = this.build.mod('soulHarvest');
    if (sh) this.combat.souls = Math.min(20 + sh * 10, this.combat.souls + 1);
    if (this.build.hasFlag('voidEye') && Math.random() < 0.05) this.combat.miniSingularity(e.x, e.y);
    // Loot: champions always drop gear, elites sometimes, everyone else rarely.
    const lootRoll = this.rng.loot;
    const luck = this.stats().luck;
    if (!def.boss && def.id !== 'illusion') {
      const itemChance = e.champion ? 1 : e.elite ? 0.07 + luck * 0.002 : def.summon ? 0 : 0.003 + luck * 0.0002;
      if (lootRoll.chance(itemChance)) this.dropItem(e.x, e.y, rollRarity(lootRoll, luck * 0.02 + (e.champion ? 0.8 : 0), e.champion ? 'rare' : 'common'));
    }

    // Drops.
    const st = this.stats();
    const loot = this.rng.loot;
    let xp = def.xp * (e.elite ? 2.5 : 1);
    if (def.boss) {
      // Bosses guarantee equipment.
      if (def.id === 'mad_king') {
        this.dropItem(e.x, e.y, 'mythic', 'king');
        this.dropItem(e.x - 20, e.y, 'legendary');
      } else {
        const r: Rarity = lootRoll.chance(0.18 + luck * 0.004) ? 'legendary' : lootRoll.chance(0.5) ? 'epic' : 'rare';
        this.dropItem(e.x, e.y, r, this.wave > KING_WAVE ? 'chaos' : undefined);
      }
      if (this.wave > KING_WAVE && lootRoll.chance(0.08)) this.dropItem(e.x + 20, e.y, 'mythic', 'chaos');
      for (let i = 0; i < 14; i++) this.dropPickup('xp', e.x, e.y, Math.ceil(xp / 14), 120);
      for (let i = 0; i < 12; i++) this.dropPickup('gold', e.x, e.y, 1, 140);
      this.dropPickup('heart', e.x, e.y, 1, 60);
      this.onBossKilled(e);
      return;
    }
    while (xp > 0) {
      const v = xp >= 10 ? 10 : xp >= 5 ? 5 : xp;
      this.dropPickup('xp', e.x, e.y - 4, v, 40);
      xp -= v;
    }
    if (loot.chance(DROPS.goldChance + st.luck * DROPS.goldPerLuck)) this.dropPickup('gold', e.x, e.y - 4, 1, 50);
    const low = p.hp < this.stats().maxHealth * 0.35 ? 2 : 1;
    if (loot.chance(DROPS.healthOrbChance * low * (1 + st.luck * 0.02))) this.dropPickup('heart', e.x, e.y - 4, 1, 40);
  }

  // ───────────────────────── waves ─────────────────────────
  private onWaveStarted(def: WaveDef) {
    this.player.damageTakenThisWave = 0;
    let newArena = false;
    if (def.arena !== this.arenaKey) {
      this.arenaKey = def.arena;
      this.syncArenaArt();
      this.hazards.setArena(def.arena);
      this.gore.clear();
      this.spellFx.clear();
      this.comic.clear();
      this.cameras.main.fadeIn(600, 0, 0, 0);
      newArena = true;
    } else this.hazards.resetWave();
    // Robotron-style border colour that changes every wave.
    this.border.clear();
    this.borderTint = def.tint;
    this.drawBorder();
    const toKing = KING_WAVE - def.wave;
    const fac = factionFor(def.wave);
    const facBoss = fac && def.boss ? skinFor(def.wave, def.boss) : undefined;
    if (facBoss === 'mothership') ui.emit('cutscene', { id: 'mothership' });
    const mad = madnessLevel(def.wave);
    const earned = titleEarnedAt(def.wave);
    if (earned) this.time_(2.4, () => { ui.emit('callout', { text: `NEW TITLE: ${earned.title}`, kind: 'big' }); this.sfx('fanfare'); });
    if (mad && !this.ascended) this.time_(0.4, () => this.ascend());
    const sub = mad === 1 ? 'THE MADNESS BEGINS · 10 TO THE KING' : mad ? `THE MADNESS · ${toKing} TO THE KING` : def.wave === KING_WAVE + 1 ? 'RID TETRA OF EVERY ALIEN BEAST · HIGH SCORE TIME' : def.wave === KING_WAVE + 1 && fac ? fac.name : def.wave > KING_WAVE && !facBoss ? 'ETERNAL CHAOS' : fac && def.wave < KING_WAVE && (def.wave - FACTION_START) % FACTION_LAP === 0 ? fac.name : facBoss ? (SKIN_NAMES[facBoss] ?? def.title) : def.wave === KING_WAVE ? 'THE MAD KING AWAITS' : def.wave > KING_WAVE ? 'ETERNAL CHAOS' : newArena ? `${ARENA_NAMES[def.arena]} · ${def.title}` : def.boss ? def.title : def.wave > CAMPAIGN_FINAL_WAVE ? `${def.title} · ${toKing} to the King` : def.title;
    ui.emit('banner', { title: `WAVE ${def.wave}`, subtitle: sub, boss: !!def.boss, party: !def.boss, img: def.wave === KING_WAVE ? 'final_wave' : def.boss ? 'boss_incoming' : 'go' });
    this.king.setArena(def.arena);
    this.king.setHidden(def.wave >= KING_WAVE);
    this.king.react(def.boss ? 'scepter' : Math.random() < 0.5 ? 'shout' : 'point', def.boss ? 3.5 : 2.6, true);
    this.rescueChain = 0;
    if (def.wave > 1) this.sfx('wave_start');
    const herd = livestockFor(def.wave, def.cadence);
    this.livestock.spawnWave(herd.cows, herd.chickens);
    this.zoomBurst(this.player.x, this.player.y - 8);
    ui.emit('recovery', { active: false, wave: def.wave, bonus: 0 });
    if (def.boss) {
      this.time_(1.1, () => {
        if (this.over) return;
        this.announce('BOSS INCOMING!');
        this.sfx('boss_roar');
        audio.playMusic(this.musicFor(def.wave, true));
        if (def.boss === 'goblin_king' || def.boss === 'grand_witch') this.time_(1.5, () => this.voice(def.boss as 'goblin_king' | 'grand_witch'));
      });
    } else audio.playMusic(this.musicFor(def.wave, false));
    if (def.wave === CAMPAIGN_FINAL_WAVE + 1) this.time_(0.6, () => this.voice('overtime'));
  }

  hdArt = true;
  private borderTint = 0xffffff;
  private paintedArena = false;

  /** Painted arena if it's loaded and hi-res art is on; otherwise the procedural pixel arena with torch glows. */
  private syncArenaArt() {
    const hd = `arenahd_${this.arenaKey}`;
    const want = this.hdArt && this.textures.exists(hd) ? hd : `arena_${this.arenaKey}`;
    if (this.bg.texture.key === want) return;
    const painted = want === hd;
    this.bg.setTexture(want).setScale(painted ? 0.25 : 1);
    this.paintedArena = painted;
    for (const t of this.torches) t.setVisible(!painted);
    this.drawBorder();
  }

  /** Robotron-style border in the wave colour, around the walkable floor. Fainter over painted walls. */
  private drawBorder() {
    const b = this.border;
    b.clear();
    b.lineStyle(this.paintedArena ? 1 : 2, this.borderTint, this.paintedArena ? 0.35 : 0.55);
    const x0 = ARENA.wallX + 2;
    const y0 = ARENA.wallTop + 8;
    b.strokeRect(x0, y0, W - x0 * 2, H - ARENA.wallBottom - y0 + 2);
  }
  playerDir = 4;

  /** POW! KABOOM! CLANG!: words for the kills worth shouting about. */
  private comicKill(e: Enemy, element: Element | null, overkill: boolean) {
    const id = e.def.id;
    const big = !!e.def.boss || !!e.champion || !!e.elite;
    if (!big && !(overkill && Math.random() < 0.3) && Math.random() > 0.04) return;
    const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
    let w: ComicWord;
    if (e.def.boss) w = 'kaboom';
    else if (element === 'fire') w = pick(['boom', 'blam', 'bang']);
    else if (element === 'lightning') w = 'zap';
    else if (element === 'frost') w = pick(['shink', 'crash']);
    else if (element === 'nature') w = pick(['splat', 'slurp']);
    else if (id === 'skeleton') w = 'crunch';
    else if (id === 'knight' || id === 'royal_guard' || id === 'king_captain' || id === 'black_knight') w = 'clang';
    else if (id === 'imp') w = pick(['poof', 'pop']);
    else w = pick(['pow', 'bam', 'wham', 'kapow', 'smash', 'whack', 'thwack', 'smack']);
    this.comic.word(w, e.x, e.y - e.radius, e.def.boss ? 2.2 : big ? 1.3 : 1, !!e.def.boss);
  }

  /** Faction skin for an enemy spawning now (the long march, waves 41–255). */
  skinFor(id: EnemyId): string | undefined {
    return skinFor(this.wave, id);
  }

  /** Name shown for an enemy: its faction skin's name if it wears one. */
  private enemyName(e: Enemy): string {
    return (e.skin && SKIN_NAMES[e.skin]) || e.def.name;
  }

  /** Soundtrack: the Mad King has his own theme, Eternal Chaos has its own, bosses get the boss track. */
  private musicFor(wave: number, boss: boolean): 'battle' | 'boss' | 'king' | 'chaos' {
    if (wave === KING_WAVE) return 'king';
    if (wave > KING_WAVE) return 'chaos';
    return boss || madnessLevel(wave) ? 'boss' : 'battle';
  }

  // ───────── combo counter (Killer Instinct style) ─────────
  private static readonly COMBO_TIERS: [number, string][] = [
    [10, 'SUPER'], [20, 'HYPER'], [30, 'BRUTAL'], [40, 'MASTER'], [50, 'AWESOME'],
    [65, 'BLASTER'], [80, 'MONSTER'], [100, 'KING'], [125, 'KILLER'], [150, 'ULTRA'],
  ];

  static comboName(n: number): string {
    let name = '';
    for (const [at, nm] of GameScene.COMBO_TIERS) if (n >= at) name = nm;
    return name;
  }

  /** Every kill (and every rescue) is a hit in the combo. */
  private comboHit() {
    this.streak++;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    this.streakT = SCORING.streakWindow;
    const before = this.multiplier;
    this.multiplier = Math.min(SCORING.maxMultiplier, 1 + Math.floor(this.streak / SCORING.killsPerStep) * SCORING.multiplierStep);
    // Painted multiplier badges at x2, x3, x5 and max.
    if (this.multiplier !== before) {
      const m = this.multiplier;
      const b = m >= SCORING.maxMultiplier ? 'combomax' : m === 5 ? 'combo5' : m === 3 ? 'combo3' : m === 2 ? 'combo2' : null;
      if (b) this.comic.badge(b, this.player.x, this.player.y - 26, 1.3);
    }
    const tiers = GameScene.COMBO_TIERS;
    // Past ULTRA, every 50 more is another ULTRA.
    const next = this.comboTier < tiers.length ? tiers[this.comboTier][0] : 150 + (this.comboTier - tiers.length + 1) * 50;
    if (this.streak >= next) {
      const name = this.comboTier < tiers.length ? tiers[this.comboTier][1] : 'ULTRA';
      this.comboTier++;
      const p = this.player;
      const cols = [0xffc83d, 0xff5ad8, 0x6ad8ff, 0x7aff6a, 0xffffff];
      for (let i = 0; i < 5; i++) this.fx.burst(p.x + (Math.random() - 0.5) * 50, p.y - 14 + (Math.random() - 0.5) * 30, cols[i], 14, 110, 0.5, 1.5);
      this.fx.ring(p.x, p.y - 6, 30 + this.comboTier * 3, cols[this.comboTier % cols.length], 0.35);
      this.sfx('combo');
      ui.emit('comboTier', { name, hits: this.streak, level: this.comboTier });
      if (this.comboTier >= 3) this.king.react('pound', 1.6);
      this.juice.kick(0.35);
      this.juice.flash('gold', 0.1);
      if (this.runTime - this.lastComboAnnounceT > 1.4) {
        this.lastComboAnnounceT = this.runTime;
        audio.announce(`${name} COMBO!` as AnnouncerKey);
      }
    }
  }

  private comboEnd(broken: boolean) {
    const n = this.streak;
    if (n >= 10) {
      ui.emit('comboEnd', { hits: n, name: GameScene.comboName(n), broken });
      if (broken) {
        this.sfx('combo_break');
        this.fx.burst(this.player.x, this.player.y - 10, 0xff3040, 30, 140, 0.5, 2);
        if (n >= 20) this.announce('C-C-C-COMBO BREAKER!');
      }
    }
    this.streak = 0;
    this.streakT = 0;
    this.multiplier = 1;
    this.comboTier = 0;
  }

  // ───────── livestock rescue (Robotron's family) ─────────
  private onRescue(kind: AnimalKind, x: number, y: number) {
    this.rescueChain++;
    this.runRescues++;
    const bonus = Math.min(LIVESTOCK.bonusMax, LIVESTOCK.bonusStep * this.rescueChain);
    this.score += bonus;
    this.comboHit();
    this.fx.text(x, y - 18, String(bonus), '#ffffff', true);
    this.sfx(kind === 'cow' ? 'moo' : 'cluck');
    this.sfx('rescue');
    const st = this.stats();
    if (kind === 'cow') {
      this.player.hp = Math.min(st.maxHealth, this.player.hp + st.maxHealth * 0.06);
      this.fx.text(x, y - 28, 'MOO!', '#ffd0f0');
    } else {
      this.addPanic(8);
      this.fx.text(x, y - 28, 'BAWK!', '#ffe08a');
    }
    const lv = this.livestock;
    const farmSaved = lv.rescued === lv.total && lv.lost === 0 && lv.total > 0;
    if (!farmSaved && (this.rescueChain === 1 || Math.random() < 0.2)) this.voice(kind === 'cow' ? 'cow_rescued' : 'chicken_rescued');
    if (farmSaved) {
      this.feats.add('farm_saved');
      this.score += LIVESTOCK.farmSavedBonus;
      this.announce('FARM SAVED!');
      this.callout(`EVERY ANIMAL SAVED +${LIVESTOCK.farmSavedBonus}`, 'big');
      this.zoomBurst(x, y);
    }
  }

  private onLivestockLost(kind: AnimalKind, how: LostHow) {
    if (this.runTime - this.lostCalloutT < 2) return;
    this.lostCalloutT = this.runTime;
    const name = kind === 'cow' ? 'COW' : 'CHICKEN';
    const text = how === 'killed' ? `${name} DOWN!` : how === 'trampled' ? `${name} TRAMPLED!` : how === 'roasted' ? `${name} ROASTED!` : how === 'cursed' ? `${name} HEXED INTO AN IMP!` : `UNDEAD ${name}!`;
    this.callout(text, 'warn');
  }

  // ───────── Robotron wave transition: zooming rainbow rectangles ─────────
  private zoomBurst(x: number, y: number) {
    for (let i = 0; i < 12; i++) this.zoomRings.push({ t: -i * 0.045, x, y, hue: i });
  }

  private updateZoom(dt: number) {
    const g = this.zoom;
    g.clear();
    if (!this.zoomRings.length) return;
    const cols = [0xff3040, 0xff8a1c, 0xffc83d, 0x7aff6a, 0x6ad8ff, 0x9b5cff, 0xff5ad8];
    for (const r of this.zoomRings) {
      r.t += dt;
      if (r.t < 0) continue;
      const sz = r.t * 520;
      g.lineStyle(3, cols[(r.hue + Math.floor(this.runTime * 20)) % cols.length], Math.max(0, 1 - r.t / 0.8));
      g.strokeRect(r.x - sz, r.y - sz * 0.6, sz * 2, sz * 1.2);
    }
    this.zoomRings = this.zoomRings.filter((r) => r.t < 0.8);
  }

  private confetti() {
    const cols = [0xff3040, 0xff8a1c, 0xffc83d, 0x7aff6a, 0x6ad8ff, 0x9b5cff, 0xff5ad8, 0xffffff];
    for (let i = 0; i < 6; i++) {
      this.time_(i * 0.12, () => {
        const x = 60 + Math.random() * (W - 120);
        const y = 40 + Math.random() * (H - 100);
        for (let k = 0; k < 26; k++) {
          const a = (k / 26) * Math.PI * 2;
          const sp = 60 + Math.random() * 70;
          this.fx.spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 30, cols[(k + i) % cols.length], 0.9, 2, 2, 90);
        }
        this.sfx('pickup', 1 + i * 0.15);
      });
    }
  }

  private onWaveCleared(wave: number) {
    const bonus = wave * SCORING.waveClearBonusPerWave + (this.player.damageTakenThisWave <= 0 ? SCORING.noDamageWaveBonus : 0);
    this.score += bonus;
    for (const pk of this.pickups) if (pk.active) pk.magnet = true;
    this.sfx('wave_clear');
    ui.emit('callout', { text: 'WAVE CLEARED!', kind: 'announcer' });
    this.voice('wave_cleared');
    if (wave >= 3 && this.player.damageTakenThisWave <= 0) this.feats.add('flawless');
    if (wave >= 15 && this.livesLost === 0) this.feats.add('deathless15');
    this.checkAchievements();
    if (this.player.damageTakenThisWave <= 0) {
      this.callout('FLAWLESS +' + SCORING.noDamageWaveBonus, 'big');
      this.time_(1.2, () => this.voice('flawless'));
    }
    // Animals still on the field wander off (like Robotron's leftover family).
    const lv = this.livestock;
    const ranOff = lv.alive;
    ui.emit('recovery', { active: true, wave, bonus, rescued: lv.rescued, total: lv.total });
    for (const a of lv.list) if (a.active && a.leaving <= 0) a.leaving = 0.6;
    void ranOff;
    this.zoomBurst(this.player.x, this.player.y - 8);
    this.confetti();
    this.sfx('fanfare');
    // Skill points for clearing waves (on top of levels), so the tree keeps filling all the way to the Madness.
    const pts = wave >= KING_WAVE ? 0 : wave > 40 ? 2 : wave > 20 ? 1 : 0;
    if (pts) {
      this.build.points += pts;
      this.time_(1.4, () => this.callout(`+${pts} SKILL POINT${pts > 1 ? 'S' : ''}`, 'big'));
      this.emitHud(true);
    }
    if (wave === MADNESS_START - 1) this.time_(2.2, () => this.ascend());
    ui.emit('banner', { title: `WAVE ${wave} CLEAR!`, subtitle: lv.total ? `RESCUED ${lv.rescued}/${lv.total}${lv.rescued === lv.total ? ' · FARM SAVED!' : ''}` : '', boss: false, party: true, img: 'stage_clear' });
    audio.playMusic(this.musicFor(wave + 1, false));
  }

  // ───────── Phase 3: achievements, fusions ─────────
  private progress(): RunProgress {
    return {
      wave: this.wave, score: this.score, combo: this.bestStreak, kills: this.kills, rescues: this.runRescues,
      level: this.build.level, bosses: this.bossIds, flags: this.feats, pendingKills: this.kills, pendingRescues: this.runRescues,
    };
  }

  /** Award achievements met so far (not in debug-command runs). */
  checkAchievements(): void {
    if (this.cheated || this.over) return;
    const save = loadSave();
    if (this.grant(save, false)) writeSave(save);
  }

  /** final: the run's kills/rescues are already in the save's career totals. */
  private grant(save: SaveData, final: boolean): boolean {
    if (this.cheated) return false;
    const pr = this.progress();
    if (final) {
      pr.pendingKills = 0;
      pr.pendingRescues = 0;
    }
    const got = grantAchievements(save, pr);
    for (const a of got) {
      this.awards.push(a.achievement.id);
      ui.emit('achievement', { id: a.achievement.id, name: a.achievement.name, desc: a.achievement.desc, tier: a.achievement.tier, essence: a.achievement.essence, hero: a.hero ? CLASSES.find((c) => c.id === a.hero)?.name : undefined });
    }
    if (got.length && !final) this.sfx('fanfare');
    return got.length > 0;
  }

  /** Elements of the spells known this run (fusions need one of each). */
  private elementsCache: { key: string; set: Set<Element> } = { key: '', set: new Set() };
  knownElements(): ReadonlySet<Element> {
    const known = this.build.knownSpells();
    const key = known.join(',');
    if (key !== this.elementsCache.key) this.elementsCache = { key, set: new Set(known.map((k) => SPELLS[k].element)) };
    return this.elementsCache.set;
  }

  private fusionsSeen = new Set<string>();
  /** A fusion went off: first time this run gets a callout, first time ever gets the big reveal. */
  onFusion(f: FusionDef): void {
    if (this.fusionsSeen.has(f.id)) return;
    this.fusionsSeen.add(f.id);
    const save = loadSave();
    const first = !this.cheated && !save.spellbook.fusions.includes(f.id);
    if (first) {
      save.spellbook.fusions.push(f.id);
      writeSave(save);
      ui.emit('banner', { title: 'FUSION DISCOVERED', subtitle: f.name.toUpperCase(), boss: false, party: true, img: `assets/icons/fusion_${f.id}.png` });
      this.sfx('fanfare');
      this.checkAchievements();
    } else this.callout(`${f.name.toUpperCase()}!`, 'big');
  }

  /** After learning a spell: announce the fusions it opened up. */
  private fusionsReady = new Set<string>();
  private announceFusions(): void {
    for (const f of fusionsAvailable(this.knownElements())) {
      if (this.fusionsReady.has(f.id)) continue;
      this.fusionsReady.add(f.id);
      if (this.runTime > 1) this.callout(`FUSION READY: ${f.name.toUpperCase()}`, 'info');
    }
  }

  private onBossKilled(e: Enemy) {
    this.bossesKilled++;
    this.bossIds.add(e.def.id);
    if (e.skin) this.bossIds.add(e.skin);
    this.time_(2.5, () => this.checkAchievements());
    this.score += SCORING.bossBonus;
    this.enemies.clearSummons();
    this.combat.clearEnemyProjectiles();
    this.slowT = 1.1;
    this.fx.flash(0xffffff, 0.6, 300);
    this.fx.shake(8);
    for (let i = 0; i < 5; i++) this.time_(i * 0.12, () => this.fx.burst(e.x + (Math.random() - 0.5) * 30, e.y - 10 + (Math.random() - 0.5) * 20, i % 2 ? 0xffc83d : 0xff6a1c, 30, 160, 0.7, 2));
    this.sfx('explosion');
    if (e.def.id === 'mad_king') {
      this.kingTime = this.runTime;
      this.slowT = 2.5;
      this.fx.flash(0xffc83d, 0.8, 600);
      for (let i = 0; i < 12; i++) this.time_(i * 0.15, () => this.fx.burst(e.x + (Math.random() - 0.5) * 60, e.y - 10 + (Math.random() - 0.5) * 40, i % 2 ? 0xffc83d : 0xb05aff, 40, 200, 0.9, 2));
      this.time_(0.4, () => this.announce('THE KING HAS FALLEN!'));
      this.time_(3, () => ui.emit('victory', { cutscene: 'king', title: 'THE KING HAS FALLEN!', subtitle: `Magic is free again. You toppled the Mad King in ${Math.floor(this.runTime / 60)}m ${Math.floor(this.runTime % 60)}s at wave ${KING_WAVE}. But the star that fell was never a star. As his body falls, something pink and many-eyed slides off his skull: the alien host that drove the whole kingdom mad. Its brood pours out of the crash site. You beat the game. Now go for the high score while you rid Tetra of every last alien beast.` }));
      this.time_(4, () => this.announce('ETERNAL CHAOS!'));
      this.time_(5, () => this.callout('THE MIND FLAYERS EMERGE', 'warn'));
      return;
    }
    this.callout(`${this.enemyName(e).toUpperCase()} DEFEATED!`, 'big');
    if (e.skin === 'mothership') {
      this.time_(2.5, () => ui.emit('victory', { cutscene: 'ending', title: 'THE MOTHERSHIP IS DOWN', subtitle: 'The star that drove the kingdom mad burns across the dawn sky. The madness lifts... but the brood keeps crawling out of the cracks. Every wave from here still counts toward TOP WIZ.' }));
    }
    if (e.def.id === 'goblin_king') this.voice('gk_death');
    else if (e.def.id === 'grand_witch') this.voice('gw_death');
    this.time_(1.4, () => this.voice('boss_defeated'));
    if (this.wave === CAMPAIGN_FINAL_WAVE) {
      this.time_(1.6, () => ui.emit('victory', { title: 'THE GRAND WITCH IS VANQUISHED', subtitle: `Phase 1 campaign cleared. The Mad King waits at wave ${KING_WAVE}. How far can you get?` }));
    }
  }

  // ───────────────────────── player ─────────────────────────
  private updatePlayer(dt: number, f: InputFrame) {
    const p = this.player;
    if (!p.alive || this.coop?.hostDown) return;
    const st = this.stats();
    const unleashed = this.panicActive;
    p.hp = Math.min(st.maxHealth, p.hp + (st.healthRegen + 1.2 * this.build.mod('healingAura')) * dt);
    p.mana = Math.min(st.maxMana, p.mana + st.manaRegen * dt);
    p.invulnT -= dt;
    p.cursedT -= dt;
    p.castAnimT -= dt;
    const cdRate = unleashed ? PANIC.cooldownRecoveryMult : 1;
    p.dashCd -= dt * cdRate;
    for (const k of Object.keys(p.cooldowns) as (keyof typeof p.cooldowns)[]) p.cooldowns[k] = Math.max(0, (p.cooldowns[k] ?? 0) - dt * cdRate);

    if (f.hasAim) {
      p.aimX = f.aimX;
      p.aimY = f.aimY;
    } else if (f.source === 'touch' && Math.hypot(f.moveX, f.moveY) > 0.3 && !f.firing) {
      // Touch with no aim stick: secondary/abilities follow the walking direction.
      const m = Math.hypot(f.moveX, f.moveY);
      p.aimX = f.moveX / m;
      p.aimY = f.moveY / m;
    }

    // Dash.
    const tp = this.build.mod('teleport');
    if (f.pressed.has('dash') && p.dashCd <= 0 && tp) {
      // Teleportation: blink instantly, arcane burst where you land.
      const ml = Math.hypot(f.moveX, f.moveY);
      const dx = ml > 0.2 ? f.moveX / ml : p.aimX;
      const dy = ml > 0.2 ? f.moveY / ml : p.aimY;
      const dist = 110 + 20 * tp;
      this.fx.burst(p.x, p.y - 8, 0xff7ad8, 16, 70, 0.4);
      p.x = Phaser.Math.Clamp(p.x + dx * dist, WX + p.radius, W - WX - p.radius);
      p.y = Phaser.Math.Clamp(p.y + dy * dist, WT + 14, H - WB - 2);
      p.invulnT = Math.max(p.invulnT, 0.3);
      p.dashCd = PLAYER.dash.cooldown * 1.2 * (1 - st.cooldownReduction);
      this.fx.burst(p.x, p.y - 8, 0xff7ad8, 24, 90, 0.4);
      this.fx.ring(p.x, p.y - 4, 30, 0xff7ad8, 0.25);
      for (const e of this.enemies.inCircle(p.x, p.y, 32, []).slice()) this.combat.hit(e, 20 * tp, 'arcane', null);
      this.sfx('teleport');
    } else if (f.pressed.has('dash') && p.dashCd <= 0) {
      const ml = Math.hypot(f.moveX, f.moveY);
      const dx = ml > 0.2 ? f.moveX / ml : p.aimX;
      const dy = ml > 0.2 ? f.moveY / ml : p.aimY;
      p.dashT = PLAYER.dash.duration;
      p.dashVx = (dx * PLAYER.dash.distance) / PLAYER.dash.duration;
      p.dashVy = (dy * PLAYER.dash.distance) / PLAYER.dash.duration;
      p.invulnT = Math.max(p.invulnT, PLAYER.dash.invulnerability);
      p.dashCd = PLAYER.dash.cooldown * (1 - st.cooldownReduction);
      this.sfx('dash');
      const ss = this.build.mod('stormStep');
      if (ss) this.combat.shockAt(p.x, p.y, 18 * ss);
    }
    if (p.dashT > 0) {
      p.dashT -= dt;
      p.vx = p.dashVx;
      p.vy = p.dashVy;
      this.fx.spawn(p.x + (Math.random() - 0.5) * 6, p.y - 8 + (Math.random() - 0.5) * 12, 0, 0, 0x9b5cff, 0.25, 2, 0);
      if (p.dashT <= 0) {
        p.vx *= 0.3;
        p.vy *= 0.3;
        const ss = this.build.mod('stormStep');
        if (ss) this.combat.shockAt(p.x, p.y, 18 * ss);
      }
    } else {
      const speed = st.moveSpeed * (p.cursedT > 0 ? CURSE.moveSpeedMult : 1) * (unleashed ? PANIC.moveSpeedMult : 1);
      const tx = f.moveX * speed;
      const ty = f.moveY * speed;
      const k = Math.min(1, PLAYER.acceleration * dt);
      p.vx += (tx - p.vx) * k;
      p.vy += (ty - p.vy) * k;
    }
    p.x = Phaser.Math.Clamp(p.x + p.vx * dt, WX + p.radius, W - WX - p.radius);
    p.y = Phaser.Math.Clamp(p.y + p.vy * dt, WT + 14, H - WB - 2);

    // Spells.
    this.combat.updateBoltSlot('primary', f.firing, dt, PLAYER.fallbackSpell);
    const sec = this.build.slots.secondary;
    if (sec && SPELLS[sec].kind === 'bolt') this.combat.updateBoltSlot('secondary', f.secondaryHeld || f.pressed.has('secondary'), dt, PLAYER.fallbackSpell);
    else if (sec && f.pressed.has('secondary')) this.castSlot('secondary');
    if (f.pressed.has('q')) this.castSlot('q');
    if (f.pressed.has('e')) this.castSlot('e');
    if (f.pressed.has('ult')) this.castSlot('ult');
    if (f.pressed.has('unleash')) this.tryUnleash();
  }

  private castSlot(slot: SlotId) {
    const spell = this.build.slots[slot];
    if (!spell) {
      if (slot !== 'secondary') this.fx.text(this.player.x, this.player.y - 26, 'EMPTY SLOT', '#c8c8d8');
      return;
    }
    const def = SPELLS[spell];
    if (def.kind === 'bolt') {
      this.combat.fireBolt(spell);
      return;
    }
    this.combat.castAbility(spell);
  }

  private tryUnleash() {
    if (this.panicActive || this.panic < PANIC.max || !this.player.alive) return;
    this.panicActive = true;
    this.feats.add('unleashed');
    this.panicT = PANIC.duration;
    this.fx.intensity = 1.6;
    this.announce('ARCHMAGE UNLEASHED!');
    this.sfx('panic');
    this.fx.flash(0xffc83d, 0.5, 250);
    this.fx.shake(5);
    this.fx.burst(this.player.x, this.player.y - 10, 0xffc83d, 60, 180, 0.8, 2);
    this.player.mana = this.stats().maxMana;
    audio.intensity = 1;
    document.body.classList.add('unleashed');
  }

  private updatePanic(dt: number) {
    const p = this.player;
    if (this.panicActive) {
      this.panicT -= dt;
      if (Math.random() < dt * 40) this.fx.spawn(p.x + (Math.random() - 0.5) * 16, p.y - Math.random() * 18, 0, -40, Math.random() < 0.5 ? 0xffc83d : 0x9b5cff, 0.5, 1.5);
      if (this.panicT <= 0) {
        this.panicActive = false;
        this.panic = 0;
        this.panicFullAnnounced = false;
        this.fx.intensity = 1;
        audio.intensity = 0;
        document.body.classList.remove('unleashed');
        this.callout('The surge fades...', 'info');
      }
      return;
    }
    if (!p.alive) return;
    const st = this.stats();
    if (p.hp / st.maxHealth < PANIC.fill.lowHealthThreshold) this.addPanic(PANIC.fill.lowHealthPerSec * dt);
    this.panicIdle += dt;
    if (this.panicIdle > PANIC.idleDecayDelay && this.panic < PANIC.max) this.panic = Math.max(0, this.panic - PANIC.idleDecayPerSec * dt);
    if (this.panic >= PANIC.max && !this.panicFullAnnounced) {
      this.panicFullAnnounced = true;
      this.callout('PANIC MAX — UNLEASH!', 'big');
      this.voice('panic_max');
      this.sfx('level_up', 1.5);
    }
  }

  /** Robotron: a new life every SCORING.extraLifeEvery points. */
  private checkExtraLife() {
    while (this.score >= this.nextLifeAt) {
      this.nextLifeAt += SCORING.extraLifeEvery;
      if (this.lives >= SCORING.maxLives) continue;
      this.lives++;
      this.comic.badge('oneup', this.player.x, this.player.y - 20, 1.2);
      const p = this.player;
      this.fx.text(p.x, p.y - 34, '1UP!', '#7aff6a', true);
      this.fx.burst(p.x, p.y - 10, 0x7aff6a, 30, 110, 0.6, 1.5);
      this.callout('EXTRA LIFE!', 'big');
      this.sfx('extra_life');
    }
  }

  /** Spend a spare life: back on your feet with a shockwave, the rescue bonus resets. */
  private useLife() {
    const p = this.player;
    this.king.react('strike', 2.2, true);
    this.juice.stop(220);
    this.juice.kick(1.1);
    this.juice.flash('white', 0.3);
    this.juice.splatter(5, true);
    this.lives--;
    this.livesLost++;
    const st = this.stats();
    p.hp = st.maxHealth;
    p.mana = st.maxMana;
    p.invulnT = SCORING.reviveInvuln;
    p.cursedT = 0;
    this.rescueChain = 0;
    this.comboEnd(true);
    this.combat.clearEnemyProjectiles();
    this.slowT = 0.8;
    this.fx.flash(0xffffff, 0.7, 300);
    this.fx.shake(8);
    this.zoomBurst(p.x, p.y - 8);
    this.fx.burst(p.x, p.y - 10, 0xffffff, 60, 200, 0.7, 2);
    for (const e of this.enemies.inCircle(p.x, p.y, 90, []).slice()) {
      const d = Math.max(6, Math.hypot(e.x - p.x, e.y - p.y));
      this.enemies.damage(e, e.def.boss ? 0 : 60, 'arcane', ((e.x - p.x) / d) * 900, ((e.y - p.y) / d) * 900);
    }
    this.sfx('nova');
    this.callout(this.lives > 0 ? `LIFE LOST · ${this.lives} LEFT` : 'LAST LIFE!', 'warn');
  }

  private die() {
    if (this.lives > 0) {
      this.useLife();
      return;
    }
    // Co-op: with a teammate standing you're only down.
    if (this.coop?.downHost()) return;
    this.wipeOut();
  }

  /** The run is over (solo death, or the whole co-op crew is down). */
  wipeOut() {
    const p = this.player;
    p.alive = false;
    p.hp = 0;
    this.slowT = 1.6;
    this.deathT = 2.2;
    this.fx.burst(p.x, p.y - 10, 0x9b5cff, 60, 160, 0.9, 2);
    this.fx.burst(p.x, p.y - 10, 0xffc83d, 30, 120, 0.8, 1);
    this.fx.flash(0xff3040, 0.5, 400);
    this.fx.shake(8);
    this.sfx('death');
    audio.playMusic('none');
    this.time_(0.5, () => this.voice('game_over'));
    this.playerSprite.setVisible(false);
    this.reticle.setVisible(false);
    this.aura.setVisible(false);
    this.marker.update(0, 0, 0, 0, false);
    document.body.classList.remove('unleashed');
    this.input2.enabled = false;
  }

  private gameOver() {
    if (this.over) return;
    this.over = true;
    const save = loadSave();
    const st = this.stats();
    const essence = Math.floor(this.score * ESSENCE.perScore + this.wave * ESSENCE.perWave + this.bossesKilled * ESSENCE.perBoss);
    const run: RunSummary = {
      score: this.score, wave: this.wave, time: this.runTime, kills: this.kills, bosses: this.bossesKilled,
      bestStreak: this.bestStreak, classId: this.build.cls.id, difficulty: 'normal', date: new Date().toISOString(),
      seed: this.mode === 'daily' ? dailyKey() : undefined,
    };
    let newBests: string[] = [];
    const discovered: string[] = [];
    if (!this.cheated) {
      const table = this.mode === 'daily' ? save.records.daily : save.records.standard;
      // Co-op runs earn essence and fill the bestiary, but solo records stay solo.
      if (!this.coop) {
        newBests = applyRun(table, run);
        if (this.kingTime !== null && (table.fastestKing === null || this.kingTime < table.fastestKing)) {
          table.fastestKing = Math.floor(this.kingTime);
          newBests.push('Fastest King');
        }
      }
      for (const k of this.discoveredItems) {
        if (!save.collection.includes(k)) {
          save.collection.push(k);
          discovered.push(k.replace(/_/g, ' '));
        }
      }
      if (this.mode === 'daily') {
        const day = dailyKey();
        save.records.daily.byDay[day] = Math.max(save.records.daily.byDay[day] ?? 0, this.score);
      }
      save.career.runs++;
      save.career.rescues += this.runRescues;
      save.career.bestLevel = Math.max(save.career.bestLevel, this.build.level);
      if (this.coop) save.career.coopRuns++;
      if (this.mode === 'daily') save.career.dailyRuns++;
      if (this.coop && this.coop.session.players.length >= 4 && this.wave >= 20) this.feats.add('full_house');
      save.career.kills += this.kills;
      save.career.bosses += this.bossesKilled;
      save.career.timePlayed += this.runTime;
      save.career.essence += essence;
      save.career.totalEssence += essence;
      for (const id of this.enemies.seen) {
        const entry = (save.bestiary[id] ??= { seen: 0, killed: 0 });
        if (entry.seen === 0) discovered.push(ENEMIES[id].name);
        entry.seen++;
        entry.killed += this.killsByType[id] ?? 0;
      }
      for (const s of this.build.knownSpells()) {
        if (!save.spellbook.spellsLearned.includes(s)) {
          save.spellbook.spellsLearned.push(s);
          discovered.push(SPELLS[s].name);
        }
      }
      this.grant(save, true);
      writeSave(save);
    }
    const dmg = Object.entries(this.combat.damageBySpell)
      .map(([spell, d]) => ({ spell, name: spell === 'other' ? 'Other (auras, splash)' : SPELLS[spell as keyof typeof SPELLS]?.name ?? spell, dmg: Math.round(d) }))
      .sort((a, b) => b.dmg - a.dmg);
    const buildList = SKILL_NODES.filter((n) => this.build.rank(n.id) > 0).map((n) => ({
      name: n.name, rank: this.build.rank(n.id), max: n.maxRank, discipline: DISCIPLINES.find((d) => d.id === n.discipline)!.name,
    }));
    void st;
    if (this.coop) this.coop.end({ score: this.score, wave: this.wave, time: Math.floor(this.runTime), kills: this.kills, bosses: this.bossesKilled, crew: this.coop.session.crew() });
    if (newBests.includes('Score')) setTimeout(() => audio.line('new_record'), 1600);
    ui.emit('gameover', {
      score: this.score, wave: this.wave, time: this.runTime, kills: this.kills, bosses: this.bossesKilled,
      bestStreak: this.bestStreak, level: this.build.level, gold: this.gold, essence: this.cheated ? 0 : essence,
      damageBySpell: dmg, build: buildList, discovered, newBests, mode: this.mode, seed: this.seed,
      coop: this.coop ? { crew: this.coop.session.crew(), players: this.coop.session.players.length } : undefined,
      cheated: this.cheated, runId: this.runId, kingTime: this.kingTime, achievements: this.awards.map((id) => ACH_BY_ID[id]?.name ?? id), gear: this.build.equipped().map((g) => ({ name: g.name, rarity: g.rarity })),
    });
  }

  // ───────────────────────── pickups & xp ─────────────────────────
  dropItem(x: number, y: number, rarity: Rarity, source?: 'king' | 'chaos') {
    const item = makeItem(this.rng.loot, { wave: this.wave, rarity, source });
    this.dropPickup('item', x, y, 1, 50, item);
  }

  private dropPickup(kind: PickupKind, x: number, y: number, value: number, pop: number, item?: Item) {
    let pk = this.pickups.find((p) => !p.active);
    if (!pk) {
      // Pool full: merge XP into an existing crystal rather than losing it.
      const any = this.pickups.find((p) => p.active && p.kind === kind);
      if (any) any.value += value;
      return;
    }
    const a = Math.random() * Math.PI * 2;
    const s = pop * (0.3 + Math.random() * 0.7);
    Object.assign(pk, { active: true, kind, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, value, life: kind === 'item' ? 999 : DROPS.crystalLifetime, magnet: kind !== 'item' && this.waves.phase === 'recovery', bob: Math.random() * 6, item });
    const tex = kind === 'item' && item ? `i_${item.slot}` : kind === 'gold' ? 'coin' : kind === 'heart' ? 'heart' : value >= 10 ? 'crystal_gold' : value >= 5 ? 'crystal_purple' : 'crystal_blue';
    pk.sprite.setTexture(tex).setVisible(true).setAlpha(1).setPosition(x, y).clearTint().setScale(1);
    // Painted pickups: hearts, coins, gems for XP, and gear drops as a treasure chest by rarity.
    if (this.hdArt && this.textures.exists('hdpickups')) {
      const [name, scale] =
        kind === 'item' && item ? [`chest_${CHEST_OF[item.rarity]}`, 0.24] : kind === 'gold' ? ['coin', 0.13] : kind === 'heart' ? ['heart', 0.17] : value >= 10 ? ['xp_gold', 0.15] : value >= 5 ? ['xp_purple', 0.13] : ['xp_blue', 0.11];
      pk.sprite.setTexture('hdpickups', PICKUP_FRAME[name]).setScale(scale);
    }
    if (kind === 'item' && item) {
      this.fx.burst(x, y, RARITY[item.rarity].tint, 20, 80, 0.6);
      if (item.rarity === 'legendary' || item.rarity === 'mythic') {
        this.callout(`${RARITY[item.rarity].name.toUpperCase()} DROP!`, 'big');
        this.sfx('legendary');
      }
    }
  }

  private updatePickups(dt: number) {
    const p = this.player;
    const st = this.stats();
    const rr = st.pickupRadius;
    this.pickupComboT -= dt;
    if (this.pickupComboT <= 0) this.pickupCombo = 0;
    // Co-op: every standing hero hoovers up pickups (XP and gold are shared by the crew).
    const heroes = this.coop ? this.coop.all() : [p];
    for (const pk of this.pickups) {
      if (!pk.active) continue;
      pk.bob += dt;
      let hp = heroes[0] ?? p;
      if (heroes.length > 1) {
        let bd = Infinity;
        for (const h of heroes) {
          const dd = (h.x - pk.x) ** 2 + (h.y - 8 - pk.y) ** 2;
          if (dd < bd) {
            bd = dd;
            hp = h;
          }
        }
      }
      const dx = hp.x - pk.x;
      const dy = hp.y - 8 - pk.y;
      const d = Math.hypot(dx, dy) || 1;
      if (pk.kind === 'item' && pk.item && Math.random() < dt * 12) {
        this.fx.spawn(pk.x + (Math.random() - 0.5) * 6, pk.y, 0, -30, RARITY[pk.item.rarity].tint, 0.6, 1.5, 0);
      }
      if (hp.alive && heroes.length && (pk.magnet || d < (pk.kind === 'item' ? 16 : rr))) {
        pk.magnet = true;
        const sp = DROPS.magnetSpeed * (pk.kind === 'xp' ? 1 : 0.9);
        pk.vx += ((dx / d) * sp - pk.vx) * Math.min(1, 8 * dt);
        pk.vy += ((dy / d) * sp - pk.vy) * Math.min(1, 8 * dt);
      } else {
        pk.vx *= Math.max(0, 1 - 5 * dt);
        pk.vy *= Math.max(0, 1 - 5 * dt);
        if (this.waves.phase === 'active') pk.life -= dt * 0.2;
      }
      pk.x = Phaser.Math.Clamp(pk.x + pk.vx * dt, WX, W - WX);
      pk.y = Phaser.Math.Clamp(pk.y + pk.vy * dt, WT + 4, H - WB);
      if (hp.alive && heroes.length && d < 9) {
        this.collect(pk, hp);
        continue;
      }
      if (pk.life <= 0) {
        pk.active = false;
        pk.sprite.setVisible(false);
        continue;
      }
      pk.sprite.setPosition(Math.round(pk.x), Math.round(pk.y + Math.sin(pk.bob * 5) * 1.5)).setDepth(pk.y - 1);
    }
  }

  private collect(pk: Pickup, by?: PlayerState) {
    pk.active = false;
    pk.sprite.setVisible(false);
    const p = this.player;
    if (this.coop && by && by !== p && pk.kind === 'heart') {
      this.coop.healHero(by, 0.25);
      this.fx.text(by.x, by.y - 24, '+HP', '#7aff8a');
      this.sfx('heal');
      return;
    }
    if (pk.kind === 'xp') {
      this.pickupCombo = Math.min(24, this.pickupCombo + 1);
      this.pickupComboT = 0.5;
      this.sfx('pickup', 1 + this.pickupCombo * 0.03);
      this.gainXp(pk.value * this.stats().xpGain);
    } else if (pk.kind === 'item' && pk.item) {
      const it = pk.item;
      if (!this.discoveredItems.includes(it.key)) this.discoveredItems.push(it.key);
      const col = RARITY[it.rarity].color;
      if (!this.build.gear[it.slot]) {
        this.build.equipItem(it);
        this.onBuildChanged();
        this.fx.text(p.x, p.y - 30, `EQUIPPED ${SLOT_NAME[it.slot].toUpperCase()}`, col, true);
      } else {
        this.build.addToBag(it);
        this.fx.text(p.x, p.y - 30, `+ ${RARITY[it.rarity].name.toUpperCase()} ${SLOT_NAME[it.slot].toUpperCase()}`, col, true);
      }
      this.callout(it.name, 'info');
      this.sfx('equip');
      ui.emit('loot', { name: it.name, rarity: it.rarity });
    } else if (pk.kind === 'gold') {
      this.gold += pk.value;
      this.score += SCORING.goldScore * pk.value;
      this.sfx('coin');
    } else {
      const heal = this.stats().maxHealth * 0.2;
      p.hp = Math.min(this.stats().maxHealth, p.hp + heal);
      this.fx.text(p.x, p.y - 24, `+${Math.round(heal)}`, '#7aff8a');
      this.comic.badge('health', p.x, p.y - 18, 0.9, 1.5);
      this.sfx('heal');
    }
  }

  /** ?test=N: a playtest link that starts the run at wave N (solo only; the run doesn't count). */
  private testStartWave(): number {
    if (this.coopSession) return 1;
    const n = Number(new URLSearchParams(location.search).get('test'));
    return Number.isFinite(n) && n > 1 ? Math.min(Math.floor(n), 300) : 1;
  }

  /** Level, skill points and health a player would have after clearing waves 1..N-1. */
  private fastForwardTo(wave: number): void {
    this.cheated = true;
    let xp = 0;
    let bonus = 0;
    for (let w = 1; w < wave; w++) {
      const d = getWave(w, new Rng(w));
      for (const o of d.opening) xp += o.count * (ENEMIES[o.enemy]?.xp ?? 0);
      for (const g of d.groups) xp += g.count * (ENEMIES[g.enemy]?.xp ?? 0);
      if (d.boss) xp += ENEMIES[d.boss]?.xp ?? 0;
      bonus += w >= KING_WAVE ? 0 : w > 40 ? 2 : w > 20 ? 1 : 0;
    }
    let need = xpToNext(this.build.level);
    while (xp >= need) {
      xp -= need;
      this.build.addLevel();
      need = xpToNext(this.build.level);
    }
    this.xp = xp;
    this.build.points += bonus;
    this.gold += wave * 40;
    this.onBuildChanged();
    this.player.hp = this.stats().maxHealth;
    this.player.mana = this.stats().maxMana;
    this.time_(1.2, () => this.callout(`TEST RUN · STARTING AT WAVE ${wave}`, 'big'));
  }

  gainXp(v: number): void {
    this.xp += v;
    let need = xpToNext(this.build.level);
    while (this.xp >= need) {
      this.xp -= need;
      const toHealth = this.build.addLevel();
      need = xpToNext(this.build.level);
      const st = this.stats();
      this.player.hp = Math.min(st.maxHealth, this.player.hp + (toHealth ? HEALTH_PER_LEVEL_COMPLETE : 0) + st.maxHealth * 0.1);
      if (toHealth) this.time_(0.6, () => this.callout(`+${HEALTH_PER_LEVEL_COMPLETE} MAX HEALTH`, 'big'));
      this.sfx('level_up');
      this.fx.burst(this.player.x, this.player.y - 10, 0xffc83d, 30, 100, 0.6);
      this.fx.ring(this.player.x, this.player.y - 4, 24, 0xffc83d, 0.4);
      for (let k = 0; k < 24; k++) this.fx.spawn(this.player.x + (Math.random() - 0.5) * 10, this.player.y - 8, (Math.random() - 0.5) * 90, -90 - Math.random() * 80, [0xffc83d, 0xffffff, 0x9b5cff, 0x6ad8ff][k % 4], 1, 2, 1, 160);
      ui.emit('callout', { text: `LEVEL ${this.build.level}!`, kind: 'big' });
      this.comic.badge('levelup', this.player.x, this.player.y - 22, 1.2, 1);
      ui.emit('levelBurst', { level: this.build.level });
      this.voice('level_up');
      this.juice.flash('gold', 0.15);
      this.juice.kick(0.25);
      ui.emit('levelup', { level: this.build.level, points: this.build.points });
    }
  }

  private ascended = false;

  /** Before THE MADNESS: every remaining skill is learned at once. */
  private ascend(): void {
    if (this.ascended || this.over) return;
    this.ascended = true;
    const gained = this.build.ascend();
    this.onBuildChanged();
    this.sfx('level_up');
    this.sfx('fusion');
    this.juice.flash('gold', 0.3);
    this.juice.kick(0.5);
    this.fx.ring(this.player.x, this.player.y - 4, 60, 0xffc83d, 0.8);
    this.fx.burst(this.player.x, this.player.y - 10, 0xffc83d, 60, 160, 0.9);
    ui.emit('banner', { title: 'ASCENSION', subtitle: gained ? 'EVERY POWER IS YOURS · THE MADNESS AWAITS' : 'YOU ALREADY KNOW EVERY SPELL · THE MADNESS AWAITS', boss: true, party: true, img: 'final_wave' });
    ui.emit('levelup', { level: this.build.level, points: this.build.points });
  }

  private onBuildChanged() {
    const st = this.stats();
    this.player.hp = Math.min(this.player.hp, st.maxHealth);
    this.player.mana = Math.min(this.player.mana, st.maxMana);
    this.emitHud(true);
    this.announceFusions();
  }

  // ───────────────────────── frame ─────────────────────────
  setPaused(p: boolean): void {
    if (this.over || (!this.player.alive && p)) return;
    this.paused = p;
    this.input2.reset();
    ui.emit('pause', p);
    // Co-op: tell friends why their screen stopped.
    this.coopSession?.send('paused', { p });
  }

  private timers: { t: number; fn: () => void }[] = [];
  /** Simple game-time timers (respect pause). */
  private time_(delay: number, fn: () => void) {
    this.timers.push({ t: delay, fn });
  }

  update(_time: number, delta: number): void {
    const real = Math.min(delta, 50) / 1000;
    this.juice.update(real);
    if (this.juice.hitStop > 0 && !this.paused) {
      // Freeze frame: the world holds still while the screen keeps shaking.
      this.fx.update(0);
      return;
    }
    if (this.paused) {
      const f = this.input2.poll();
      if (f.pressed.has('pause')) commands.emit('pause', false);
      return;
    }
    const polled = this.input2.poll();
    if (polled.pressed.has('pause') && this.player.alive) {
      commands.emit('pause', true);
      return;
    }
    // simSpeed > 1 only via the debug/test hooks (fast-forward balance runs).
    for (let s = 0; s < this.simSpeed; s++) {
      if (this.slowT > 0) {
        this.slowT -= real;
        this.timeScale = 0.3;
      } else this.timeScale += (1 - this.timeScale) * Math.min(1, real * 6);
      const f = this.autopilot ? this.autoFrame() : s === 0 ? polled : { ...polled, pressed: new Set<never>() };
      this.lastFrame = f;
      this.step(real * this.timeScale, f);
      if (this.over) return;
    }
    this.renderPlayer(this.lastFrame ?? polled, real);
    this.syncArenaArt();
    for (let i = 0; i < this.torches.length; i++) this.torches[i].setAlpha(0.35 + Math.sin(this.runTime * 9 + i * 1.7) * 0.1 + Math.random() * 0.08);
    if (!this.player.alive) {
      this.deathT -= real * this.simSpeed;
      if (this.deathT <= 0) this.gameOver();
    }
    this.hudT -= real;
    if (this.hudT <= 0) this.emitHud();
    this.watchPerformance(real);
  }

  /** For the SHOW FPS readout. */
  perfStats(): { scale: number; foes: number; objects: number } {
    return { scale: this.cameras.main.zoom, foes: this.enemies.list.filter((e) => e.active).length, objects: this.children.list.filter((c) => (c as Phaser.GameObjects.Image).visible).length };
  }

  /** AUTO graphics: step render detail down a level if the device can't keep up (world size never changes). */
  private frameWatch: FrameWatch | null = null;
  private watchPerformance(real: number) {
    if (this.runTime < 4 || document.hidden || this.paused || this.over) return;
    this.frameWatch?.feed(real * 1000);
  }

  /** One simulation tick. */
  private step(dt: number, f: InputFrame): void {
    this.tele.clear();
    if (this.player.alive) this.runTime += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) {
      this.timers[i].t -= dt;
      if (this.timers[i].t <= 0) {
        const fn = this.timers[i].fn;
        this.timers.splice(i, 1);
        fn();
      }
    }
    this.updatePlayer(dt, f);
    this.combat.update(dt);
    this.enemies.update(dt);
    this.coop?.update(dt);
    this.achT -= dt;
    if (this.achT <= 0) {
      this.achT = 1;
      this.checkAchievements();
    }
    this.allies.update(dt);
    this.hazards.update(dt);
    this.livestock.update(dt);
    this.gore.update(dt);
    this.spellFx.enabled = this.hdArt;
    this.spellFx.update(dt);
    this.comic.enabled = this.hdArt;
    this.comic.words = this.juice.enabled;
    this.comic.update(dt);
    this.king.enabled = this.hdArt;
    this.king.update(dt);
    this.checkExtraLife();
    this.updateZoom(dt);
    if (this.player.alive && this.enemies.activeCount > 0) {
      if (this.build.hasFlag('frostPulse') && (this.gearT.frost -= dt) <= 0) {
        this.gearT.frost = 6;
        this.combat.frostPulse();
      }
      if (this.build.hasFlag('dragonBreath') && (this.gearT.breath -= dt) <= 0) {
        this.gearT.breath = 4;
        this.combat.dragonBreath();
      }
    }
    this.updatePickups(dt);
    if (this.player.alive) this.waves.update(dt);
    this.updatePanic(dt);

    // Streak & multi-kill.
    if (this.streakT > 0) {
      this.streakT -= dt;
      if (this.streakT <= 0) this.comboEnd(false);
    }
    if (this.multiT > 0) {
      this.multiT -= dt;
      if (this.multiT <= 0) {
        const n = this.multiCount;
        const since = this.runTime - this.lastAnnounceT;
        if (n >= SCORING.massacreKills && since > 2.5) {
          this.announce('MASSACRE!');
          this.juice.stop(130);
          this.juice.kick(0.9);
          this.juice.flash('white', 0.14);
          this.juice.splatter(4, true);
          this.slowT = Math.max(this.slowT, 0.45);
          this.fx.shake(7);
          this.lastAnnounceT = this.runTime;
        } else if (n >= 3 && since > 5) {
          this.announce('TRIPLE KILL!');
          this.juice.kick(0.3);
          this.lastAnnounceT = this.runTime;
        } else if (n === 2 && since > 7) {
          this.announce('DOUBLE KILL!');
          this.lastAnnounceT = this.runTime;
        }
        this.multiCount = 0;
      }
    }
    this.fx.update(dt);
  }

  // ───────────────────────── autopilot (debug / balance testing) ─────────────────────────
  simSpeed = 1;
  autopilot = false;
  private autoT = 0;

  /** A simple kiting bot used by automated balance runs. Never active in normal play. */
  private autoFrame(): InputFrame {
    const p = this.player;
    const f: InputFrame = { moveX: 0, moveY: 0, aimX: p.aimX, aimY: p.aimY, hasAim: false, firing: false, secondaryHeld: false, pressed: new Set(), source: 'touch' };
    const target = this.enemies.boss && this.enemies.boss.active && this.enemies.boss.airborne <= 0 && this.enemies.boss.state !== 'intro'
      ? this.enemies.boss
      : this.enemies.nearest(p.x, p.y, 400);
    if (target) {
      const dx = target.x - p.x;
      const dy = target.y - 6 - (p.y - 9);
      const d = Math.hypot(dx, dy) || 1;
      f.aimX = dx / d;
      f.aimY = dy / d;
      f.hasAim = true;
      f.firing = true;
    }
    let mx = (W / 2 - p.x) * 0.003;
    let my = (H / 2 - p.y) * 0.004;
    for (const e of this.enemies.inCircle(p.x, p.y, 90, [])) {
      if (e.pile) continue;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.max(4, Math.hypot(dx, dy));
      const w = (e.def.boss ? 3 : 1) * (1 - d / 90) * 0.9;
      mx += (dx / d) * w;
      my += (dy / d) * w;
    }
    // Circle-strafe so the bot doesn't get pinned against walls.
    mx += -my * 0.25;
    my += mx * 0.25;
    for (const pr of this.combat.projs) {
      if (!pr.active || pr.owner !== 'enemy') continue;
      const dx = p.x - pr.x;
      const dy = p.y - 7 - pr.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 45 * 45) {
        // Sidestep perpendicular to the projectile's path.
        const vl = Math.hypot(pr.vx, pr.vy) || 1;
        const side = Math.sign(-pr.vy * dx + pr.vx * dy) || 1;
        mx += (-pr.vy / vl) * side * 1.2;
        my += (pr.vx / vl) * side * 1.2;
      }
    }
    for (const z of this.combat.zones) {
      if (!['smash', 'leap', 'curse_zone', 'fire_ground', 'beam'].includes(z.kind)) continue;
      const dx = p.x - z.x;
      const dy = p.y - z.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < z.r + 14) {
        mx += (dx / d) * 2.5;
        my += (dy / d) * 2.5;
        if (z.dur - z.t < 0.25 && d < z.r) f.pressed.add('dash');
      }
    }
    for (const pool of this.hazards.layout.pools) {
      const dx = p.x - pool.x;
      const dy = p.y - pool.y;
      const d = Math.hypot(dx / pool.rx, dy / pool.ry);
      if (d < 1.6) {
        mx += (dx / (Math.hypot(dx, dy) || 1)) * 2 * (1.6 - d);
        my += (dy / (Math.hypot(dx, dy) || 1)) * 2 * (1.6 - d);
      }
    }
    const ml = Math.hypot(mx, my);
    if (ml > 0.05) {
      f.moveX = mx / Math.max(1, ml);
      f.moveY = my / Math.max(1, ml);
    }
    if (p.hp < this.stats().maxHealth * 0.35 && this.enemies.inCircle(p.x, p.y, 26, []).length > 2) f.pressed.add('dash');
    this.autoT -= 1 / 60;
    if (this.autoT <= 0) {
      this.autoT = 0.5;
      for (const b of ['secondary', 'q', 'e', 'ult'] as const) if (this.build.slots[b]) f.pressed.add(b);
      f.pressed.add('unleash');
      // Spend skill points: prefer actives, then anything learnable.
      while (this.build.points > 0) {
        const opts = SKILL_NODES.filter((n) => this.build.canLearn(n.id).ok);
        if (!opts.length) break;
        const act = opts.filter((n) => n.kind === 'active' || n.kind === 'ultimate');
        const pool = act.length && Math.random() < 0.6 ? act : opts;
        this.build.learn(pool[Math.floor(Math.random() * pool.length)].id);
        this.onBuildChanged();
      }
      if (this.waves.phase === 'recovery') this.waves.recoveryT = Math.min(this.waves.recoveryT, 1);
    }
    return f;
  }

  /** Enemies within 34 px of a point (drives the marker's crowd arrow). */
  private crowdAround(x: number, y: number): number {
    let n = 0;
    for (const e of this.enemies.list) if (e.active && Math.abs(e.x - x) < 34 && Math.abs(e.y - y) < 34) n++;
    return n;
  }

  private renderPlayer(f: InputFrame, real: number) {
    const p = this.player;
    if (!p.alive) return;
    if (f.hasAim || f.firing) p.facing = p.aimX >= 0 ? 1 : -1;
    else if (Math.abs(p.vx) > 10) p.facing = p.vx > 0 ? 1 : -1;
    const moving = Math.hypot(p.vx, p.vy) > 12;
    const s = this.playerSprite;
    const aiming = f.hasAim || f.firing || p.castAnimT > 0;
    const dir = aiming ? dir8(p.aimX, p.aimY) : moving ? dir8(p.vx, p.vy) : this.playerDir;
    this.playerDir = dir;
    const pose = p.dashT > 0 ? Pose.Special2 : p.castAnimT > 0 ? p.castPose : -1;
    const cls = this.build.cls;
    if (p.hitT) p.hitT = Math.max(0, p.hitT - this.game.loop.delta / 1000);
    const heroPose = p.dashT > 0 ? POSE_DODGE : (p.hitT ?? 0) > 0 ? POSE_HIT : cls.sprite === 'wizard' ? pose : p.castAnimT > 0 || (f.firing && p.boltTimers.primary > 0) ? 0 : -1;
    const hd = applyHd(s, cls.sprite, { dir, moving, t: this.runTime, pose: heroPose, west: p.facing < 0 }, 1, this.hdArt);
    if (!hd) {
      const frame = p.castAnimT > 0 ? 2 : moving ? (Math.floor(this.runTime * 8) % 2) : 0;
      if (s.texture.key !== 'wizard') s.setTexture('wizard');
      s.setFrame(frame).setFlipX(p.facing < 0).setScale(1);
    }
    s.setPosition(Math.round(p.x), Math.round(p.y - (hd?.bob ?? 0))).setDepth(p.y);
    const blink = p.invulnT > 0 && p.dashT <= 0 && Math.floor(p.invulnT * 20) % 2 === 0;
    s.setAlpha(blink ? 0.35 : p.dashT > 0 ? 0.6 : 1);
    if (this.coop?.hostDown) {
      s.setAngle(90).setTint(0x777788);
      return;
    }
    if (this.panicActive) s.setTint(Math.floor(this.runTime * 10) % 2 ? 0xffe08a : 0xffffff);
    else if (p.cursedT > 0) s.setTint(0xd890ff);
    else if (!hd && cls.tint) s.setTint(cls.tint);
    else s.clearTint();
    this.playerShadow.setPosition(Math.round(p.x), Math.round(p.y));
    this.marker.update(p.x, p.y, this.runTime, this.crowdAround(p.x, p.y), !this.coop?.hostDown);
    this.aura.setPosition(p.x, p.y - 8).setAlpha(this.panicActive ? 0.5 + Math.sin(this.runTime * 12) * 0.15 : 0.18).setTint(this.panicActive ? 0xffc83d : 0x9b5cff);
    const showReticle = f.hasAim || f.source !== 'keyboard' || f.firing;
    this.reticle
      .setVisible(showReticle)
      .setPosition(p.x + p.aimX * 22, p.y - 9 + p.aimY * 22)
      .setRotation(Math.atan2(p.aimY, p.aimX))
      .setAlpha(f.firing ? 1 : 0.55);
    if (p.cursedT > 0 && Math.random() < real * 12) this.fx.spawn(p.x + (Math.random() - 0.5) * 10, p.y - 18, 0, -12, 0xff5ad8, 0.4);
  }

  private emitHud(force = false) {
    this.hudT = force ? 0.066 : 0.066;
    const p = this.player;
    const st = this.stats();
    const slots = SLOT_ORDER.map((slot) => {
      const spell = this.build.slots[slot];
      const def = spell ? SPELLS[spell] : null;
      const isBolt = def?.kind === 'bolt';
      const cd = spell && !isBolt ? p.cooldowns[spell] ?? 0 : 0;
      const cdMax = def && !isBolt ? (def.cooldown ?? 1) * (1 - st.cooldownReduction) : 1;
      const cost = this.panicActive ? 0 : def?.manaCost ?? 0;
      return { slot, spell, cd, cdMax, affordable: p.mana >= cost };
    });
    const boss = this.enemies.boss;
    const hud: HudState = {
      hp: Math.max(0, p.hp), maxHp: st.maxHealth, mana: p.mana, maxMana: st.maxMana, xp: this.xp,
      xpNext: xpToNext(this.build.level), level: this.build.level, points: this.build.points, wave: this.wave,
      waveTitle: this.waves.def?.title ?? '', remaining: this.waves.remaining(), score: this.score,
      multiplier: this.multiplier, streak: this.streak, panic: this.panicActive ? (this.panicT / PANIC.duration) * PANIC.max : this.panic,
      panicMax: PANIC.max, panicActive: this.panicActive, panicLeft: this.panicT, time: this.runTime, gold: this.gold,
      dashCd: Math.max(0, p.dashCd), dashMax: PLAYER.dash.cooldown * (1 - st.cooldownReduction), cursed: p.cursedT > 0, slots,
      boss: boss && boss.active ? { name: this.enemyName(boss), hp: Math.max(0, boss.hp), max: boss.maxHp, phase: boss.phase } : null,
      recovery: this.waves.phase === 'recovery' ? Math.max(0, this.waves.recoveryT) : null,
      px: p.x / W,
      py: p.y / H,
      souls: this.combat.souls,
      bag: this.build.bag.length,
      comboT: this.streak > 0 ? Math.max(0, this.streakT / SCORING.streakWindow) : 0,
      comboName: GameScene.comboName(this.streak),
      cows: this.livestock.aliveOf('cow'),
      chickens: this.livestock.aliveOf('chicken'),
      rescued: this.livestock.rescued,
      herd: this.livestock.total,
      lives: this.lives,
    };
    this.lastHud = hud;
    ui.emit('hud', hud);
  }

  // ───────────────────────── debug / test hooks ─────────────────────────
  private exposeDebug() {
    const self = this;
    const api = {
      state: () => ({
        wave: self.wave, phase: self.waves.phase, hp: self.player.hp, alive: self.player.alive, x: self.player.x, y: self.player.y,
        aimX: self.player.aimX, aimY: self.player.aimY, enemies: self.enemies.activeCount, required: self.waves.remaining(),
        score: self.score, level: self.build.level, points: self.build.points, kills: self.kills, panic: self.panic,
        panicActive: self.panicActive, projectiles: self.combat.projs.filter((p) => p.active && p.owner === 'player').length, boltRows: [...new Set(self.combat.projs.filter((p) => p.active && p.owner === 'player' && p.sprite.texture.key === 'hdproj').map((p) => Math.floor(Number(p.sprite.frame.name) / 8)))],
        enemyProjectiles: self.combat.projs.filter((p) => p.active && p.owner === 'enemy').length, slots: { ...self.build.slots },
        mana: self.player.mana, over: self.over, paused: self.paused, fps: self.game.loop.actualFps, boss: self.enemies.boss?.def.id ?? null,
        bossState: self.enemies.boss?.state ?? null, bossPhase: self.enemies.boss?.phase ?? null, arena: self.arenaKey, allies: self.allies.count,
        gear: self.build.equipped().map((g) => g.key), bag: self.build.bag.length, souls: self.combat.souls, kingTime: self.kingTime,
        pickups: self.pickups.filter((pk) => pk.active).map((pk) => pk.kind), title: self.waves.def?.title ?? '',
        coop: self.coop ? { heroes: self.coop.heroes.map((h) => ({ name: h.peer.name, hero: h.kit.id, x: Math.round(h.st.x), y: Math.round(h.st.y), hp: Math.round(h.st.hp), down: h.down })), hostDown: self.coop.hostDown, players: self.coop.session.players.length } : null,
        hd: { arena: self.bg.texture.key, player: self.playerSprite.texture.key, playerFrame: Number(self.playerSprite.frame.name), enemies: self.enemies.list.filter((e) => e.active).map((e) => e.sprite.texture.key), animals: self.livestock.list.filter((a) => a.active).map((a) => a.sprite.texture.key) },
        music: audio.musicState(), gore: self.gore.stats(), streak: self.streak, comboTier: self.comboTier, lives: self.lives, nextLifeAt: self.nextLifeAt, rescued: self.livestock.rescued, lost: self.livestock.lost, herd: self.livestock.total,
        animals: self.livestock.list.filter((a) => a.active && a.leaving <= 0).map((a) => ({ kind: a.kind, x: a.x, y: a.y, hp: a.hp, maxHp: a.maxHp })),
        cls: self.build.cls.id, maxHp: self.stats().maxHealth, fusionsFired: self.combat.fusionsFired, awards: [...self.awards], cheated: self.cheated,
      }),
    };
    const cheats = {
      killAll: () => {
        self.cheated = true;
        for (const e of self.enemies.list) if (e.active) self.enemies.damage(e, 1e9, 'arcane');
        for (const e of self.enemies.list) if (e.active && e.pile) self.enemies.damage(e, 1, 'arcane');
      },
      skipTo: (wave: number) => {
        self.cheated = true;
        self.enemies.clearAll();
        self.combat.clear();
        self.waves.start(wave);
      },
      god: (on: boolean) => {
        self.cheated = true;
        (window as unknown as { __BM_GOD?: boolean }).__BM_GOD = on;
      },
      xp: (n: number) => {
        self.cheated = true;
        self.gainXp(n);
      },
      panic: () => {
        self.cheated = true;
        self.panic = PANIC.max;
      },
      hurt: (n: number) => self.damagePlayer(n, self.player.x + 10, self.player.y, { unblockable: true }),
      spawn: (id: keyof typeof ENEMIES, n = 1) => {
        self.cheated = true;
        for (let i = 0; i < n; i++) self.enemies.spawn(id, 40 + Math.random() * (W - 80), 40 + Math.random() * (H - 80), { required: false });
      },
      speed: (n: number) => {
        self.cheated = true;
        self.simSpeed = Math.max(1, Math.min(8, Math.floor(n)));
      },
      autopilot: (on: boolean) => {
        self.cheated = true;
        self.autopilot = on;
      },
      spawnAt: (id: keyof typeof ENEMIES, x: number, y: number) => {
        self.cheated = true;
        const e = self.enemies.spawn(id, x, y, { required: false });
        e.inside = true;
        return e.id;
      },
      addScore: (n: number) => {
        self.cheated = true;
        self.score += n;
      },
      tp: (x: number, y: number) => {
        self.cheated = true;
        self.player.x = x;
        self.player.y = y;
      },
      grant: (id: string, rank = 1) => {
        self.cheated = true;
        self.build.points += rank;
        let ok = true;
        for (let i = 0; i < rank; i++) {
          if (self.build.canLearn(id).ok) self.build.learn(id);
          else {
            self.build.points--;
            self.build.ranks[id] = (self.build.ranks[id] ?? 0) + 1;
            self.build.invalidate();
            ok = false;
          }
        }
        commands.emit('buildChanged', undefined);
        return ok;
      },
      coopHurt: (i: number, dmg: number) => {
        self.cheated = true;
        self.lives = 0;
        const h = self.coop?.heroes[i];
        if (h) {
          h.st.invulnT = 0;
          h.dashing = false;
          self.coop!.hurt(h.st, dmg, h.st.x, h.st.y - 10);
        }
      },
      cast: (spell: string) => {
        self.cheated = true;
        self.player.mana = 9999;
        (self.player.cooldowns as Record<string, number>)[spell] = 0;
        return self.combat.castAbility(spell as never);
      },
      equip: (spell: string, slot: string) => {
        self.cheated = true;
        const ok = self.build.equip(spell as never, slot as never);
        commands.emit('buildChanged', undefined);
        return ok;
      },
      loot: (rarity: Rarity, source?: 'king' | 'chaos') => {
        self.cheated = true;
        self.dropItem(self.player.x + 20, self.player.y, rarity, source);
      },
      /** Hit an enemy (by id) with an element, through the full damage model (spell fusions included). */
      hitEl: (id: number, el: Element, dmg = 5) => {
        self.cheated = true;
        const e = self.enemies.list.find((x) => x.active && x.id === id);
        return e ? self.combat.hit(e, dmg, el, null) : -1;
      },
      learn: (id: string) => {
        self.cheated = true;
        self.build.points++;
        const ok = self.build.learn(id);
        commands.emit('buildChanged', undefined);
        return ok;
      },
    };
    (window as unknown as { __BM: unknown }).__BM = this.debug ? { ...api, ...cheats, scene: this } : api;
  }

  /** Expose the last input frame (for tests). */
  get lastInput(): InputFrame | null {
    return this.lastFrame;
  }
}
