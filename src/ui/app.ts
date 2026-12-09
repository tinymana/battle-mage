/**
 * HTML UI controller: main menu, mode select, HUD, pause, game over, options,
 * bestiary, records, Wizard Tower, callouts and the touch overlay.
 */
import { startPadNav } from './padnav';
import { CUTSCENES, playCutscene, type CutsceneId } from './cutscene';
import { openCoop } from './coopUi';
import type { CoopSession } from '../net/coop';
import type { GuestStartData } from '../scenes/GuestScene';
import type Phaser from 'phaser';
import { audio } from '../audio/audio';
import { iconUrl, portraitUrl } from '../art/textures';
import { BACKGROUNDS } from '../art/manifest';
import { ARENA } from '../config/balance';
import { CLASSES } from '../config/classes';
import { KING_WAVE } from '../config/waves';
import { titleFor } from '../config/titles';
import { ENEMIES } from '../config/enemies';
import { SPELLS } from '../config/spells';
import type { EnemyId, SlotId } from '../config/types';
import { dailyKey } from '../core/rng';
import { loadSave, resetSave, writeSave, type Records, type Settings } from '../core/save';
import { Build } from '../game/build';
import type { InputManager } from '../game/input';
import { cleanName, globalLeaderboard, type Board, type GlobalRow, type Order } from '../net/leaderboard';
import { GEAR_SLOTS, RARITY, SLOT_NAME, itemScore, type Item } from '../game/items';
import { itemIconUrl } from '../art/textures';
import type { GameScene, GameStartData } from '../scenes/GameScene';
import { commands, ui, type GameOverData, type HudState } from './bus';
import { $, fmtNum, fmtTime, h, isTouchDevice } from './dom';
import { SkillTreeView } from './skilltree';
import { achievementToast, heroPicker, retroAchievements, towerBody } from './tower';
import { padSetupBody } from './padSetup';
import { applySetting, renderScale, type GraphicsSetting } from '../core/quality';
import { TouchControls } from './touch';

const SLOT_KEYS: Record<SlotId, string> = { primary: 'LMB', secondary: 'RMB', q: 'Q', e: 'E', ult: 'R' };
/** Controller button shown on each slot when playing on a pad (icons in public/assets/ui/pad_*.png). */
const SLOT_PAD: Record<SlotId, string> = { primary: 'rt', secondary: 'lt', q: 'x', e: 'y', ult: 'b' };
const padIcon = (name: string) => h('img', { class: 'pad-ic', src: `assets/ui/pad_${name}.png`, alt: name.toUpperCase() });
/** A key hint that swaps to a controller icon in pad mode. */
const keyHint = (key: string, pad: string) => [h('span', { class: 'kb' }, key), padIcon(pad)];

export class App {
  private touch: TouchControls;
  private skills = new SkillTreeView();
  private hudEl!: HTMLElement;
  private hudRefs: Record<string, HTMLElement> = {};
  private inGame = false;
  private paused = false;
  private screens: Record<string, HTMLElement> = {};
  private touchMode = isTouchDevice();
  private debug = new URLSearchParams(location.search).has('debug');
  private selectedClass = loadSave().hero || 'battle_mage';

  constructor(private game: Phaser.Game, private input: InputManager) {
    this.touch = new TouchControls(input);
    document.body.append(this.touch.root, this.skills.el);
    setUiArt();
    this.buildHud();
    this.buildCallouts();
    this.buildMenu();
    setTimeout(() => retroAchievements(), 900);
    this.watchPads();
    this.trackPadMode();
    startPadNav({
      onPad: () => this.setPadMode(true),
      button: (pad, name) => this.input.buttonIndex(pad, name),
      back: () => {
        const pause = this.screens.pause;
        const top = [...document.querySelectorAll('.screen.dim:not(.hidden)')].pop() as HTMLElement | undefined;
        if (!top) return;
        if (top.id === 'gameover') return;
        if (pause && top === pause) commands.emit('pause', false);
        else this.closeTopModal();
        audio.sfx('ui_click');
      },
    });
    this.buildPause();
    this.buildRotate();
    this.applySettings(loadSave().settings);
    document.body.classList.toggle('touchmode', this.touchMode);
    document.body.classList.toggle('desktop', !this.touchMode);
    this.bindGameEvents();
    this.bindGlobal();
    this.layout();
    window.addEventListener('resize', () => this.layout());
    window.visualViewport?.addEventListener('resize', () => this.layout());
    game.scale.on('resize', () => this.layout());
    setTimeout(() => this.layout(), 100);
    this.showMenu();
    // Invite links (…/play/?join=1234) open straight into the co-op join screen.
    const joinPin = new URLSearchParams(location.search).get('join');
    if (joinPin && /^\d{4}$/.test(joinPin)) setTimeout(() => this.openCoop(joinPin), 250);
  }

  // ───────── layout: keep the HUD glued to the letterboxed canvas ─────────
  private layout() {
    const c = this.game.canvas;
    if (!c) return;
    const r = c.getBoundingClientRect();
    const s = document.documentElement.style;
    s.setProperty('--gx', `${r.left}px`);
    s.setProperty('--gy', `${r.top}px`);
    s.setProperty('--gw', `${r.width}px`);
    s.setProperty('--gh', `${r.height}px`);
    // HUD sizes are authored against a 320px-tall reference so they stay compact on phones.
    s.setProperty('--u', `${r.height / 320}px`);
    void ARENA;
  }

  private bindGlobal() {
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('touchend', unlock);
    // Switch HUD affordances when the player changes device.
    // Use pointerType (not mouse events): iOS/Android fire compatibility mouse
    // events after taps, which must never flip a touch player to desktop mode.
    let lastTouch = 0;
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        lastTouch = performance.now();
        this.setTouchMode(true);
      }
    }, { capture: true });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && (e.movementX || e.movementY) && performance.now() - lastTouch > 1500) this.setTouchMode(false);
    });
    window.addEventListener('keydown', () => {
      if (performance.now() - lastTouch > 1500) this.setTouchMode(false);
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && !this.inGame) this.closeTopModal();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.inGame && !this.paused) commands.emit('pause', true);
    });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }

  private setTouchMode(t: boolean) {
    if (this.touchMode === t) return;
    this.touchMode = t;
    document.body.classList.toggle('touchmode', t);
    document.body.classList.toggle('desktop', !t);
    this.touch.setVisible(t && this.inGame && !this.paused);
    this.hudRefs.spellbar?.classList.toggle('hidden', t);
  }

  private applySettings(s: Settings) {
    audio.setVolumes({ music: s.music, sfx: s.sfx, announcer: s.announcer });
    this.touch.applySettings(s.controlSize, s.controlOpacity);
    let crt = document.getElementById('crt');
    if (s.crt && !crt) {
      crt = h('div', { id: 'crt' });
      document.body.append(crt);
    } else if (!s.crt && crt) crt.remove();
    const scene = this.scene();
    if (scene?.fx) {
      scene.fx.shakeEnabled = s.screenShake;
      scene.fx.numbersEnabled = s.damageNumbers;
      scene.marker?.setEnabled(s.playerMarker !== false);
      scene.gore?.setEnabled(s.gore);
      scene.hdArt = s.hdArt;
      scene.juice?.setEnabled(s.screenFx);
    }
  }

  private scene(): GameScene | null {
    const mgr = this.game.scene;
    if (!mgr.isActive('game') && !mgr.isPaused('game')) return null;
    return mgr.getScene('game') as GameScene;
  }

  // ───────── main menu ─────────
  private fitMenuArt: (() => void) | null = null;

  private buildMenu() {
    const bg = h('div', { class: 'bg' });
    bg.style.backgroundImage = `url(${BACKGROUNDS.title})`;
    const col = h('div', { class: 'menu-col' },
      h('button', { class: 'px-btn primary', id: 'btn-play', onclick: () => this.openModeSelect() }, 'PLAY'),
      h('button', { class: 'px-btn', onclick: () => this.skills.open(new Build(this.selectedClass), { readOnly: true, onClose: () => {} }) }, 'SKILL TREE'),
      h('button', { class: 'px-btn', onclick: () => this.openTower() }, 'WIZARD TOWER'),
      h('button', { class: 'px-btn', onclick: () => this.openBestiary() }, 'BESTIARY'),
      h('button', { class: 'px-btn', id: 'btn-coop', onclick: () => this.openCoop() }, 'CO-OP'),
      h('button', { class: 'px-btn', id: 'btn-story', onclick: () => this.openStory() }, 'STORY'),
      h('button', { class: 'px-btn', onclick: () => this.openRecords() }, 'LEADERBOARDS'),
      h('button', { class: 'px-btn', onclick: () => this.openOptions() }, 'OPTIONS'),
    );
    for (const b of col.querySelectorAll('button')) b.addEventListener('click', () => audio.sfx('ui_click'));
    // Start screen first: the full key art and PRESS START. Any tap, click, key or pad button opens the
    // menu. Skipped for invite links, and in ?debug runs unless ?title is given (tests start at the menu).
    const q = new URLSearchParams(location.search);
    const titleFirst = !q.has('join') && (!this.debug || q.has('title'));
    const press = h('div', { class: 'press-start' }, this.touchMode ? 'TAP TO START' : 'PRESS START');
    const menu = h('div', { id: 'menu', class: `screen ${titleFirst ? 'title-mode' : ''}` },
      bg,
      h('div', { class: 'shade' }),
      col,
      press,
      h('div', { class: 'tagline' }, 'SURVIVE THE HORDES', h('br'), 'LEVEL YOUR MAGIC', h('br'), 'DEFEAT THE KING'),
      h('div', { class: 'studio' }, 'TINY MANA STUDIOS'),
      h('div', { class: 'version' }, `v${__APP_VERSION__} · STARFALL`),
    );
    document.body.append(menu);
    this.screens.menu = menu;
    const fit = (this.fitMenuArt = () => this.fitTitleArt(menu, bg, col));
    window.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('resize', fit);
    requestAnimationFrame(fit);
    if (titleFirst) this.waitForStart(menu, fit);
  }

  /** Leave the start screen on the first tap, click, key or fresh pad button press. */
  private waitForStart(menu: HTMLElement, fit: () => void) {
    let raf = 0;
    const held = new Set<string>();
    for (const g of navigator.getGamepads?.() ?? []) g?.buttons.forEach((b, i) => { if (b.pressed) held.add(`${g.index}:${i}`); });
    const go = (e?: Event) => {
      if (!menu.classList.contains('title-mode')) return;
      e?.preventDefault();
      e?.stopPropagation();
      menu.classList.remove('title-mode');
      // Swallow the click that follows this tap so it can't land on a menu button underneath.
      const swallow = (ev: Event) => { ev.preventDefault(); ev.stopPropagation(); };
      window.addEventListener('click', swallow, true);
      setTimeout(() => window.removeEventListener('click', swallow, true), 450);
      menu.removeEventListener('pointerdown', go, true);
      window.removeEventListener('keydown', go, true);
      cancelAnimationFrame(raf);
      audio.unlock();
      audio.sfx('ui_click');
      fit();
      (menu.querySelector('#btn-play') as HTMLElement | null)?.focus({ preventScroll: true });
    };
    menu.addEventListener('pointerdown', go, true);
    window.addEventListener('keydown', go, true);
    const poll = () => {
      for (const g of navigator.getGamepads?.() ?? []) {
        if (!g) continue;
        for (let i = 0; i < g.buttons.length; i++) {
          const id = `${g.index}:${i}`;
          if (g.buttons[i].pressed) { if (!held.has(id)) return go(); } else held.delete(id);
        }
      }
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
  }

  /**
   * Behind the menu, place the key art so its logo sits centred in the open space right of the
   * button column (on any screen shape), while still covering the whole screen. On the start
   * screen the plain CSS cover/centre-top framing is used.
   */
  private fitTitleArt(menu: HTMLElement, bg: HTMLElement, col: HTMLElement) {
    if (menu.classList.contains('title-mode') || menu.classList.contains('hidden')) {
      bg.style.backgroundSize = '';
      bg.style.backgroundPosition = '';
      return;
    }
    const LOGO_X = 0.505; // logo centre, as a fraction of the art's width
    const AR = 1.5; // title_scene.jpg is 3:2
    const vw = menu.clientWidth, vh = menu.clientHeight;
    const mr = col.getBoundingClientRect().right - menu.getBoundingClientRect().left + 12;
    const tx = mr + (vw - mr) / 2;
    const w = Math.max(vw, vh * AR, tx / LOGO_X, (vw - tx) / (1 - LOGO_X));
    bg.style.backgroundSize = `${Math.round(w)}px auto`;
    bg.style.backgroundPosition = `${Math.round(tx - LOGO_X * w)}px 0px`;
  }

  showMenu(): void {
    this.inGame = false;
    this.paused = false;
    this.touch.setVisible(false);
    this.hudEl.classList.add('hidden');
    this.hidePause();
    this.screens.menu.classList.remove('hidden');
    requestAnimationFrame(() => this.fitMenuArt?.());
    audio.playMusic('menu');
    audio.line('title');
    document.body.classList.remove('unleashed');
  }

  private closeTopModal() {
    const open = [...document.querySelectorAll('.screen.dim:not(.hidden)')].pop() as HTMLElement | undefined;
    if (!open) return;
    if (open === this.skills.el) this.skills.close();
    else if (open.id !== 'pause') open.remove();
  }

  private modal(id: string, title: string, ...body: (Node | string)[]): HTMLElement {
    document.getElementById(id)?.remove();
    const close = h('button', { class: 'px-btn close', 'aria-label': 'Close', onclick: () => { audio.sfx('ui_back'); scr.remove(); } }, 'X');
    const scr = h('div', { id, class: 'screen dim' }, h('div', { class: 'modal panel' }, close, h('h2', { class: 'title' }, title), ...body));
    scr.addEventListener('pointerdown', (e) => {
      if (e.target === scr) scr.remove();
    });
    document.body.append(scr);
    return scr;
  }

  private openModeSelect() {
    const save = loadSave();
    const day = dailyKey();
    const picker = heroPicker((id) => { this.selectedClass = id; });
    const scr = this.modal('modes', 'CHOOSE YOUR TRIAL',
      h('div', { class: 'mode-cards' },
        h('button', { class: 'mode-card', id: 'mode-standard', onclick: () => { scr.remove(); this.startGame({ mode: 'standard' }); } },
          h('h3', {}, 'CAMPAIGN'),
          'Forty hand-built waves, seven invading armies, then THE MADNESS at wave 90 and the Mad King at wave 100. Past him: Eternal Chaos. How far can your wizard go?',
          h('div', { class: 'gold', style: 'margin-top:6px' }, `BEST: ${fmtNum(save.records.standard.bestScore)} · WAVE ${save.records.standard.bestWave}`)),
        h('button', { class: 'mode-card', id: 'mode-daily', onclick: () => { scr.remove(); this.startGame({ mode: 'daily' }); } },
          h('h3', {}, 'DAILY CHALLENGE'),
          `Seeded for ${day}: everyone faces identical waves and drops today. Records are kept separately.`,
          h('div', { class: 'gold', style: 'margin-top:6px' }, `TODAY: ${fmtNum(save.records.daily.byDay[day] ?? 0)}`)),
      ),
      h('div', { class: 'tiny muted' }, 'HERO'),
      picker,
      h('div', { class: 'tiny muted' }, this.touchMode ? 'LEFT THUMB: MOVE · RIGHT THUMB: AIM + FIRE · buttons: dash & spells' : this.padMode ? 'LEFT STICK MOVE · RIGHT STICK AIM + FIRE · A DASH · X/Y/B SPELLS · LB/RB UNLEASH' : 'WASD MOVE · MOUSE AIM · LMB FIRE · ARROWS = 8-WAY FIRE · SPACE DASH · Q/E/R SPELLS · F UNLEASH'),
    );
  }

  /** Has this cutscene not been seen yet? Debug/test runs skip the story unless ?story=1. */
  private storyDue(id: CutsceneId): boolean {
    if (this.debug && !new URLSearchParams(location.search).has('story')) return false;
    if (new URLSearchParams(location.search).has('test')) return false;
    return !loadSave().story.includes(id);
  }

  /** Play a cutscene (music ducks while it runs) and mark it watched. */
  private story(id: CutsceneId, done: () => void): void {
    const save = loadSave();
    if (!save.story.includes(id)) {
      save.story.push(id);
      writeSave(save);
    }
    playCutscene(id, done);
  }

  /** Online co-op lobby (HOST / JOIN). */
  openCoop(joinPin?: string): void {
    openCoop({
      modal: (id, title, ...body) => this.modal(id, title, ...body),
      startHost: (session) => this.startGame({ mode: 'standard', coop: session }),
      startGuest: (session) => this.startGame({ mode: 'standard', guest: session }),
    }, joinPin);
  }

  startGame(data: Omit<GameStartData, 'debug'> & { guest?: CoopSession }): void {
    if (data.mode === 'standard' && !data.coop && this.storyDue('intro')) {
      this.story('intro', () => this.startGame(data));
      return;
    }
    audio.unlock();
    this.loadTargets(data.mode);
    this.screens.menu.classList.add('hidden');
    document.getElementById('gameover')?.remove();
    document.getElementById('victory')?.remove();
    this.hideBannerNow();
    if (this.touchMode) this.goFullscreen();
    const mgr = this.game.scene;
    if (mgr.isActive('game') || mgr.isPaused('game')) mgr.stop('game');
    if (mgr.isActive('guest')) mgr.stop('guest');
    if (data.guest) mgr.start('guest', { session: data.guest } satisfies GuestStartData);
    else mgr.start('game', { ...data, classId: (this.selectedClass = loadSave().hero || 'battle_mage'), debug: this.debug } satisfies GameStartData);
    this.inGame = true;
    this.paused = false;
    this.hudEl.classList.remove('hidden');
    this.hudRefs.recovery.classList.add('hidden');
    this.touch.setVisible(this.touchMode);
    this.hudRefs.spellbar.classList.toggle('hidden', this.touchMode);
    this.input.reset();
    setTimeout(() => this.layout(), 50);
  }

  private goFullscreen() {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    try {
      if (!document.fullscreenElement && el.requestFullscreen) {
        el.requestFullscreen({ navigationUI: 'hide' }).then(() => {
          const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
          o?.lock?.('landscape').catch(() => {});
        }).catch(() => {});
      }
    } catch {
      /* iOS Safari: use Add to Home Screen for full screen */
    }
  }

  private quitToMenu() {
    const mgr = this.game.scene;
    if (mgr.isActive('game') || mgr.isPaused('game')) mgr.stop('game');
    if (mgr.isActive('guest') || mgr.isPaused('guest')) mgr.stop('guest');
    this.skills.el.classList.add('hidden');
    this.showMenu();
  }

  // ───────── HUD ─────────
  private buildHud() {
    const r = this.hudRefs;
    const bar = (cls: string) => {
      const el = h('div', { class: `bar ${cls}` }, h('i'), h('span'));
      r[cls] = el;
      return el;
    };
    r.pause = h('button', { class: 'hud-pause', 'aria-label': 'Pause', onclick: () => commands.emit('pause', true) }, 'II');
    r.level = h('span', {}, 'LV 1');
    r.skillBadge = h('button', { class: 'skill-badge hidden', onclick: () => this.openRunSkills() }, '+1 SKILL');
    r.curse = h('span', { class: 'cursed-tag hidden' }, 'CURSED');
    r.lives = h('span', { class: 'lives', title: 'Spare lives' }, '');
    r.tl = h('div', { class: 'hud-tl' }, r.pause, h('div', { class: 'bars' }, h('div', { class: 'hpmp' }, bar('hp'), bar('mp')), bar('xp'), h('div', { class: 'lvl-row' }, r.level, r.lives, r.skillBadge, r.curse)));
    r.wave = h('div', { class: 'wave-line' }, 'WAVE 1');
    r.sub = h('div', { class: 'sub-line' }, '');
    r.panic = h('div', { class: 'panic', role: 'button', 'aria-label': 'Panic meter — tap to unleash when full', onpointerdown: () => this.input.press('unleash') }, h('i'), h('span', {}, 'PANIC'));
    r.tc = h('div', { class: 'hud-tc' }, r.wave, r.wiz, r.sub, r.panic);
    r.score = h('div', { class: 'score' });
    r.scoreFloat = h('div', { class: 'score-float' });
    r.hi = h('div', { class: 'hi-score' }, 'HI 0000000');
    r.wiz = h('div', { class: 'wiz-line' }, '');
    r.mult = h('div', { class: 'mult' }, 'x1');
    r.gold = h('div', { class: 'gold-count' }, '');
    r.tr = h('div', { class: 'hud-tr' }, h('div', { class: 'score-wrap' }, r.score, r.scoreFloat), r.hi, r.mult, r.gold);
    // Killer Instinct-style combo counter.
    r.comboNum = h('div', { class: 'combo-num' }, '0');
    r.comboLbl = h('div', { class: 'combo-lbl' }, 'HIT COMBO');
    r.comboName = h('div', { class: 'combo-name' }, '');
    r.comboBar = h('div', { class: 'combo-bar' }, h('i'));
    r.combo = h('div', { id: 'combo', class: 'hidden' }, r.comboNum, r.comboLbl, r.comboName, r.comboBar);
    // The herd still out there.
    r.herdCow = h('span', {}, '');
    r.herdChick = h('span', {}, '');
    r.herd = h('div', { class: 'herd' }, h('img', { src: portraitUrl('cow', 1), alt: 'cows' }), r.herdCow, h('img', { src: portraitUrl('chicken', 1), alt: 'chickens' }), r.herdChick);
    r.bossName = h('div', { class: 'name' }, '');
    r.bossBar = h('div', { class: 'bar' }, h('div', { class: 'track' }, h('i')));
    r.boss = h('div', { class: 'boss-bar hidden' }, r.bossName, r.bossBar);
    r.spellbar = h('div', { class: 'spellbar' });
    for (const s of ['primary', 'secondary', 'q', 'e', 'ult'] as SlotId[]) {
      const el = h('div', { class: 'slot', 'data-slot': s }, h('img', { alt: '' }), h('div', { class: 'cd' }), h('div', { class: 'key' }, ...keyHint(SLOT_KEYS[s], SLOT_PAD[s])));
      r[`slot_${s}`] = el;
      r.spellbar.append(el);
    }
    const dashSlot = h('div', { class: 'slot' }, h('img', { alt: '', src: iconUrl('dash') }), h('div', { class: 'cd' }), h('div', { class: 'key' }, ...keyHint('SPC', 'a')));
    r.slot_dash = dashSlot;
    r.spellbar.append(dashSlot);
    r.recText = h('div', {});
    r.recSkills = h('button', { class: 'px-btn small', onclick: () => this.openRunSkills() }, 'SKILL TREE');
    r.recovery = h('div', { class: 'recovery panel hidden' }, r.recText, h('div', { class: 'row' }, r.recSkills, h('button', { class: 'px-btn small', id: 'btn-rec-gear', onclick: () => this.openGear() }, 'GEAR'), h('button', { class: 'px-btn small primary', id: 'btn-ready', onclick: () => commands.emit('nextWave', undefined) }, 'READY >')));
    r.fps = h('div', { class: 'fps hidden' }, '');
    this.hudEl = h('div', { id: 'hud', class: 'hidden' }, r.tl, r.tc, r.tr, r.combo, r.herd, r.boss, r.spellbar, r.recovery, r.fps);
    document.body.append(this.hudEl);
    // Performance readout: current FPS, the worst second of the last ten, render scale, and what's on screen.
    const lows: number[] = [];
    window.setInterval(() => {
      const show = loadSave().settings.showFps;
      r.fps.classList.toggle('hidden', !show);
      if (!show) return;
      const fps = Math.round(this.game.loop.actualFps);
      lows.push(fps);
      if (lows.length > 10) lows.shift();
      const sc = this.scene();
      const st = sc?.perfStats();
      r.fps.textContent = `${fps} FPS · LOW ${Math.min(...lows)}${st ? ` · ${st.scale}X · ${st.foes} FOES · ${st.objects} OBJ` : ''}`;
      r.fps.style.color = fps >= 55 ? '#7dff9a' : fps >= 40 ? '#ffd23d' : '#ff5a5a';
    }, 1000);
  }

  private setBar(el: HTMLElement, v: number, max: number, label?: string) {
    const pct = `${Math.max(0, Math.min(100, (v / Math.max(1, max)) * 100))}%`;
    const i = el.querySelector('i') as HTMLElement;
    if (i.style.width !== pct) i.style.width = pct;
    if (label !== undefined) {
      const s = el.querySelector('span');
      if (s && s.textContent !== label) s.textContent = label;
    }
  }

  private text(el: HTMLElement, t: string) {
    if (el.textContent !== t) el.textContent = t;
  }

  private updateHud(s: HudState) {
    const r = this.hudRefs;
    this.setBar(r.hp, s.hp, s.maxHp, `${Math.ceil(s.hp)}/${Math.round(s.maxHp)}`);
    r.hp.classList.toggle('low', s.hp / s.maxHp < 0.25);
    document.body.classList.toggle('lowhp', this.inGame && s.hp > 0 && s.hp / s.maxHp < 0.3);
    this.setBar(r.mp, s.mana, s.maxMana, `${Math.floor(s.mana)}`);
    this.setBar(r.xp, s.xp, s.xpNext);
    this.text(r.level, `LV ${s.level}`);
    r.skillBadge.classList.toggle('hidden', s.points <= 0);
    this.text(r.skillBadge, `+${s.points} SKILL`);
    r.curse.classList.toggle('hidden', !s.cursed);
    if (r.lives.dataset.n !== String(s.lives)) {
      r.lives.dataset.n = String(s.lives);
      r.lives.replaceChildren(...Array.from({ length: s.lives }, () => h('img', { src: portraitUrl('wizard', 1), alt: '' })));
    }
    this.text(r.wave, `WAVE ${s.wave}`);
    this.text(r.sub, s.recovery !== null ? `NEXT WAVE IN ${Math.ceil(s.recovery)}` : `FOES ${s.remaining} · ${fmtTime(s.time)}`);
    this.setBar(r.panic, s.panic, s.panicMax, s.panicActive ? `UNLEASHED ${s.panicLeft.toFixed(1)}` : s.panic >= s.panicMax ? (this.touchMode ? 'TAP: UNLEASH!' : this.padMode ? 'LB/RB: UNLEASH!' : 'F: UNLEASH!') : 'PANIC');
    r.panic.classList.toggle('full', s.panic >= s.panicMax && !s.panicActive);
    r.panic.classList.toggle('active', s.panicActive);
    this.ticker.set(s.score);
    this.updateTargets(s);
    this.text(r.mult, s.multiplier > 1 ? `x${s.multiplier.toFixed(1)} · ${s.streak}` : s.streak > 1 ? `STREAK ${s.streak}` : 'x1');
    r.mult.classList.toggle('hot', s.multiplier >= 3);
    this.text(r.gold, `GOLD ${s.gold}`);
    // Combo counter.
    const showCombo = s.streak >= 3;
    r.combo.classList.toggle('hidden', !showCombo);
    if (showCombo) {
      if (r.comboNum.textContent !== String(s.streak)) {
        r.comboNum.textContent = String(s.streak);
        r.comboNum.classList.remove('bump');
        void r.comboNum.offsetWidth;
        r.comboNum.classList.add('bump');
      }
      this.text(r.comboName, s.comboName ? `${s.comboName}` : '');
      r.combo.dataset.tier = s.streak >= 150 ? '5' : s.streak >= 80 ? '4' : s.streak >= 40 ? '3' : s.streak >= 20 ? '2' : s.streak >= 10 ? '1' : '0';
      (r.comboBar.firstElementChild as HTMLElement).style.width = `${s.comboT * 100}%`;
    }
    // Herd.
    r.herd.classList.toggle('hidden', !s.herd);
    this.text(r.herdCow, `${s.cows}`);
    this.text(r.herdChick, `${s.chickens}`);
    if (s.boss) {
      r.boss.classList.remove('hidden');
      this.text(r.bossName, `${s.boss.name.toUpperCase()}${s.boss.phase > 1 ? ' — ENRAGED' : ''}`);
      this.setBar(r.bossBar, s.boss.hp, s.boss.max);
    } else r.boss.classList.add('hidden');
    for (const sl of s.slots) {
      const el = r[`slot_${sl.slot}`];
      const img = el.querySelector('img') as HTMLImageElement;
      const want = sl.spell ? iconUrl(sl.spell) : '';
      if (img.getAttribute('src') !== want) {
        if (want) img.src = want;
        else img.removeAttribute('src');
        el.title = sl.spell ? SPELLS[sl.spell]?.name ?? '' : 'Empty';
      }
      el.classList.toggle('empty', !sl.spell);
      el.classList.toggle('nomana', !!sl.spell && !sl.affordable);
      el.style.setProperty('--cd', String(sl.cdMax > 0 ? Math.min(1, sl.cd / sl.cdMax) : 0));
    }
    r.slot_dash.style.setProperty('--cd', String(s.dashMax > 0 ? Math.min(1, s.dashCd / s.dashMax) : 0));
    if (s.recovery !== null) {
      this.text(r.recSkills, s.points > 0 ? `SKILL TREE (+${s.points})` : 'SKILL TREE');
    }
    // Peek-a-boo HUD: each piece fades out as the hero gets close to it, so the field stays clear.
    const peek = (el: HTMLElement, x0: number, x1: number, y0: number, y1: number) => {
      if (el.classList.contains('hidden')) {
        if (el.style.opacity) el.style.opacity = '';
        return;
      }
      // Distance (in screen fractions) from the hero to the piece's box, plus a margin around it.
      const dx = Math.max(x0 - s.px, 0, s.px - x1);
      const dy = Math.max(y0 - s.py, 0, s.py - y1);
      const d = Math.hypot(dx * 2, dy);
      const o = d >= 0.16 ? 1 : 0.1 + (d / 0.16) * 0.9;
      const v = o.toFixed(2);
      if (el.style.opacity !== v) el.style.opacity = v;
    };
    peek(r.tl, 0, 0.27, 0, 0.3);
    peek(r.tc, 0.34, 0.66, 0, 0.16);
    peek(r.tr, 0.78, 1, 0, 0.18);
    peek(r.combo, 0.82, 1, 0.2, 0.55);
    peek(r.herd, 0, 0.16, 0.86, 1);
    peek(r.spellbar, 0.33, 0.67, 0.84, 1);
    peek(r.boss, 0.36, 0.64, 0.66, 0.86);
    this.touch.update(s);
  }

  // ───────── animated score + high score / Wiz Board targets ─────────
  private ticker = new ScoreTicker(() => this.hudRefs.score, () => this.hudRefs.scoreFloat);
  private targets = { hiPersonal: 0, hiGlobal: 0, wavePersonal: 0, waveGlobal: 0, wizName: '', celebrated: new Set<string>() };

  /** Fetch the numbers to beat: your best, the HIGH SCORES #1 and the Wiz Board (wave) #1. */
  private loadTargets(mode: 'standard' | 'daily') {
    const save = loadSave();
    const rec = mode === 'daily' ? save.records.daily : save.records.standard;
    this.targets = { hiPersonal: rec.bestScore, hiGlobal: 0, wavePersonal: rec.bestWave, waveGlobal: 0, wizName: '', celebrated: new Set() };
    this.ticker.reset();
    const lb = globalLeaderboard();
    if (!lb) return;
    const t = this.targets;
    void lb.top(mode, 'score', 1, dailyKey()).then((rows) => {
      if (this.targets === t && rows?.[0]) t.hiGlobal = rows[0].score;
    });
    void lb.top(mode, 'wave', 1, dailyKey()).then((rows) => {
      if (this.targets === t && rows?.[0]) {
        t.waveGlobal = rows[0].wave;
        t.wizName = rows[0].name;
      }
    });
  }

  private updateTargets(s: HudState) {
    const t = this.targets;
    const r = this.hudRefs;
    const hi = Math.max(t.hiPersonal, t.hiGlobal);
    const beating = s.score > hi && hi > 0;
    this.text(r.hi, `HI ${String(Math.round(beating ? this.ticker.shown : hi)).padStart(7, '0')}`);
    r.hi.classList.toggle('beating', beating);
    const wizTop = t.waveGlobal ? `WIZ #1 W${t.waveGlobal}${t.wizName ? ` ${t.wizName}` : ''}` : '';
    this.text(r.wiz, [t.wavePersonal ? `BEST W${t.wavePersonal}` : '', wizTop].filter(Boolean).join(' · '));
    r.wiz.classList.toggle('beating', t.waveGlobal > 0 && s.wave > t.waveGlobal);
    const once = (key: string, fn: () => void) => {
      if (t.celebrated.has(key)) return;
      t.celebrated.add(key);
      fn();
    };
    if (t.hiGlobal > 0 && s.score > t.hiGlobal) once('hiGlobal', () => { this.comboPop('NEW HIGH SCORE!', '#1 ON THE HIGH SCORE BOARD', false); audio.sfx('fanfare'); });
    else if (t.hiPersonal > 0 && s.score > t.hiPersonal) once('hiPersonal', () => { this.comboPop('NEW HIGH SCORE!', 'PERSONAL BEST', false); audio.sfx('fanfare'); });
    if (t.waveGlobal > 0 && s.wave > t.waveGlobal) once('waveGlobal', () => { this.comboPop('NEW #1 WIZ!', `WAVE ${s.wave} · TOP OF THE WIZ BOARD`, false); audio.sfx('fanfare'); });
    else if (t.wavePersonal > 0 && s.wave > t.wavePersonal) once('wavePersonal', () => this.callout(`NEW BEST WAVE ${s.wave}!`, 'big'));
  }

  // ───────── callouts & banners ─────────
  private buildCallouts() {
    document.body.append(h('div', { id: 'callouts' }), h('div', { id: 'banner' }, h('img', { class: 'b-img', alt: '' }), h('div', { class: 'b-title' }), h('div', { class: 'b-sub' })));
  }

  private callout(text: string, kind: string) {
    const box = $('#callouts');
    while (box.children.length >= 3) box.firstElementChild!.remove();
    const el = h('div', { class: `callout ${kind}` }, text);
    box.append(el);
    setTimeout(() => el.remove(), 1450);
  }

  private banner(title: string, sub: string, boss = false, party = false, img?: string) {
    const b = $('#banner');
    // Painted badge (BOSS INCOMING!, STAGE CLEAR, GO!) above the pixel title, when hi-res art is on.
    const pic = b.querySelector('.b-img') as HTMLImageElement;
    const showPic = !!img && loadSave().settings.hdArt;
    // A full path (fusion icons) or a banner name.
    if (showPic) pic.src = img!.includes('/') ? img! : `assets/banners/${img}.png`;
    pic.classList.toggle('hidden', !showPic);
    const t = b.querySelector('.b-title') as HTMLElement;
    if (party) t.replaceChildren(...[...title].map((ch, i) => h('span', { style: `--i:${i}` }, ch === ' ' ? '\u00a0' : ch)));
    else this.text(t, title);
    b.classList.toggle('party', party);
    this.text(b.querySelector('.b-sub') as HTMLElement, sub);
    b.classList.toggle('boss', boss);
    b.classList.remove('show');
    void b.offsetWidth;
    b.classList.add('show');
  }

  // ───────── blood on the screen glass ─────────
  private bloodUrls: string[] = [];
  private screenBlood(count: number, big: boolean) {
    if (!loadSave().settings.gore) return;
    if (!this.bloodUrls.length) this.bloodUrls = makeBloodSplats();
    let layer = document.getElementById('screen-blood');
    if (!layer) {
      layer = h('div', { id: 'screen-blood' });
      document.body.append(layer);
    }
    for (let i = 0; i < count; i++) {
      while (layer.children.length > 16) layer.firstElementChild!.remove();
      const size = (big ? 11 : 6) + Math.random() * (big ? 7 : 4);
      const el = h('img', { src: this.bloodUrls[Math.floor(Math.random() * this.bloodUrls.length)], alt: '', class: 'sb' }) as HTMLImageElement;
      el.style.left = `${Math.random() * 90}%`;
      el.style.top = `${Math.random() * 80}%`;
      el.style.width = `${size}%`;
      el.style.setProperty('--r', `${Math.floor(Math.random() * 360)}deg`);
      el.style.setProperty('--d', `${2.2 + Math.random() * 1.6}s`);
      layer.append(el);
      setTimeout(() => el.remove(), 4200);
    }
  }

  /** Killer Instinct-style combo announcement slab. */
  private comboPop(title: string, sub: string, broken: boolean) {
    document.getElementById('combo-pop')?.remove();
    const el = h('div', { id: 'combo-pop', class: broken ? 'broken' : '' },
      h('div', { class: 'cp-title' }, ...[...title].map((ch, i) => h('span', { style: `--i:${i}` }, ch === ' ' ? '\u00a0' : ch))),
      sub ? h('div', { class: 'cp-sub' }, sub) : '');
    document.body.append(el);
    setTimeout(() => el.remove(), 1700);
  }

  private hideBannerNow() {
    $('#banner').classList.remove('show');
    $('#callouts').replaceChildren();
  }

  // ───────── pause ─────────
  private buildPause() {
    const p = h('div', { id: 'pause', class: 'screen dim hidden' },
      h('div', { class: 'modal panel', style: 'width:min(420px,92vw)' },
        h('h2', { class: 'title' }, 'PAUSED'),
        h('button', { class: 'px-btn primary', id: 'btn-resume', onclick: () => commands.emit('pause', false) }, 'RESUME'),
        h('button', { class: 'px-btn', onclick: () => this.openRunSkills() }, 'SKILL TREE'),
        h('button', { class: 'px-btn', id: 'btn-gear', onclick: () => this.openGear() }, 'GEAR'),
        h('button', { class: 'px-btn', onclick: () => this.openOptions() }, 'OPTIONS'),
        h('button', { class: 'px-btn danger', onclick: () => { commands.emit('pause', false); this.quitToMenu(); } }, 'QUIT TO MENU'),
      ),
    );
    document.body.append(p);
    this.screens.pause = p;
  }

  private hidePause() {
    this.screens.pause?.classList.add('hidden');
  }

  private openRunSkills() {
    const sc = this.scene();
    if (!sc?.build) return;
    const wasPaused = this.paused;
    if (!wasPaused) commands.emit('pause', true);
    commands.emit('holdRecovery', true);
    this.screens.pause.classList.add('hidden');
    this.skills.open(sc.build, {
      readOnly: false,
      onChange: () => commands.emit('buildChanged', undefined),
      onClose: () => {
        commands.emit('holdRecovery', false);
        if (!wasPaused) commands.emit('pause', false);
        else this.screens.pause.classList.remove('hidden');
      },
    });
  }

  // ───────── gear ─────────
  private itemCard(it: Item, actions: Node[], compare?: Item | null): HTMLElement {
    const col = RARITY[it.rarity].color;
    const delta = compare !== undefined ? itemScore(it) - (compare ? itemScore(compare) : 0) : null;
    return h('div', { class: 'gear-card', style: `border-color:${col}` },
      h('img', { src: itemIconUrl(it.slot, 4), alt: '' }),
      h('div', { class: 'gear-info' },
        h('div', { style: `color:${col}` }, it.name.toUpperCase()),
        h('div', { class: 'tiny muted' }, `${RARITY[it.rarity].name.toUpperCase()} ${SLOT_NAME[it.slot].toUpperCase()}${delta !== null ? ` · ${delta >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(delta))}` : ''}`),
        ...it.text.map((t) => h('div', { class: 'tiny' }, t)),
      ),
      h('div', { class: 'gear-actions' }, ...actions),
    );
  }

  private openGear() {
    const sc = this.scene();
    if (!sc?.build) return;
    const b = sc.build;
    const wasPaused = this.paused;
    if (!wasPaused) commands.emit('pause', true);
    commands.emit('holdRecovery', true);
    this.screens.pause.classList.add('hidden');
    const body = h('div', { class: 'scroll', style: 'max-height:70vh' });
    const render = () => {
      const eq = h('div', { class: 'gear-grid' });
      for (const slot of GEAR_SLOTS) {
        const it = b.gear[slot];
        eq.append(it ? this.itemCard(it, []) : h('div', { class: 'gear-card empty' }, h('img', { src: itemIconUrl(slot, 4), alt: '', style: 'opacity:.25' }), h('div', { class: 'tiny muted' }, `${SLOT_NAME[slot].toUpperCase()} — EMPTY`)));
      }
      const bag = h('div', { class: 'gear-grid' });
      for (const it of b.bag) {
        bag.append(this.itemCard(it, [
          h('button', { class: 'px-btn small primary', onclick: () => { b.equipItem(it); commands.emit('buildChanged', undefined); audio.sfx('equip'); render(); } }, 'EQUIP'),
          h('button', { class: 'px-btn small danger', onclick: () => { b.discard(it); audio.sfx('ui_back'); render(); } }, 'DROP'),
        ], b.gear[it.slot]));
      }
      body.replaceChildren(
        h('div', { class: 'tiny gold' }, 'EQUIPPED'), eq,
        h('div', { class: 'tiny gold', style: 'margin-top:10px' }, `BAG ${b.bag.length}/16`),
        b.bag.length ? bag : h('div', { class: 'tiny muted' }, 'Elites, champions and bosses drop staffs, hats, robes, rings and amulets. ▲/▼ compares with what you wear.'),
      );
    };
    render();
    const scr = this.modal('gear', 'GEAR', body);
    const done = () => {
      commands.emit('holdRecovery', false);
      if (!wasPaused) commands.emit('pause', false);
      else this.screens.pause.classList.remove('hidden');
    };
    new MutationObserver((_, obs) => {
      if (!scr.isConnected) {
        obs.disconnect();
        done();
      }
    }).observe(document.body, { childList: true });
  }

  // ───────── game events ─────────
  private bindGameEvents() {
    ui.on('hud', (s) => this.updateHud(s));
    ui.on('callout', ({ text, kind }) => this.callout(text, kind));
    ui.on('achievement', (a) => achievementToast(a));
    ui.on('banner', ({ title, subtitle, boss, party, img }) => this.banner(title, subtitle, boss, party, img));
    ui.on('comboTier', ({ name, hits }) => this.comboPop(`${name} COMBO!`, `${hits} HITS`, false));
    ui.on('comboEnd', ({ hits, name, broken }) => this.comboPop(broken ? 'C-C-C-COMBO BREAKER!' : `${hits} HIT ${name} COMBO`, broken ? `${hits} HIT ${name} COMBO` : '', broken));
    ui.on('screenBlood', ({ count, big }) => this.screenBlood(count, big));
    ui.on('levelBurst', () => {
      document.body.classList.remove('lvl-flash');
      void document.body.offsetWidth;
      document.body.classList.add('lvl-flash');
    });
    ui.on('pause', (p) => {
      this.paused = p;
      const skillsOpen = this.skills.isOpen;
      this.screens.pause.classList.toggle('hidden', !p || skillsOpen);
      this.touch.setVisible(this.touchMode && this.inGame && !p);
    });
    ui.on('recovery', ({ active, wave, bonus, rescued = 0, total: rTotal = 0 }) => {
      this.hudRefs.recovery.classList.toggle('hidden', !active);
      if (active) this.hudRefs.recText.replaceChildren(h('div', { class: 'gold' }, `WAVE ${wave} CLEARED`), h('div', {}, `+${fmtNum(bonus)} BONUS`), rTotal ? h('div', { class: 'tiny' }, `ANIMALS RESCUED ${rescued}/${rTotal}`) : '');
    });
    ui.on('levelup', () => {
      /* badge updates through the HUD */
    });
    ui.on('cutscene', ({ id }) => {
      if (!this.storyDue(id)) return;
      commands.emit('pause', true);
      this.screens.pause.classList.add('hidden');
      this.story(id, () => commands.emit('pause', false));
    });
    ui.on('victory', ({ title, subtitle, cutscene }) => {
      if (cutscene && this.storyDue(cutscene)) {
        commands.emit('pause', true);
        this.screens.pause.classList.add('hidden');
        this.story(cutscene, () => ui.emit('victory', { title, subtitle }));
        return;
      }
      commands.emit('pause', true);
      this.screens.pause.classList.add('hidden');
      const scr = h('div', { id: 'victory', class: 'screen dim' },
        h('div', { class: 'modal panel', style: 'width:min(560px,92vw);text-align:center' },
          loadSave().settings.hdArt ? h('img', { class: 'go-badge', src: 'assets/banners/victory.png', alt: 'VICTORY' }) : null,
          h('h2', { class: 'title' }, title),
          h('div', { class: 'small' }, subtitle),
          h('div', { class: 'tiny muted' }, title.includes('KING') ? 'YOU BEAT THE GAME. Your time is on the Fastest King board. From here it is all about the high score: purge the aliens from Tetra, wave after wave, for as long as you last.' : 'The road goes on: the Royal Army, the Dragon Age, seven invading armies, THE MADNESS and the Mad King at wave 100.'),
          h('button', { class: 'px-btn primary', onclick: () => { scr.remove(); commands.emit('pause', false); } }, 'FIGHT ON'),
        ),
      );
      document.body.append(scr);
    });
    ui.on('gameover', (d) => this.showGameOver(d));
  }

  private showGameOver(d: GameOverData) {
    this.inGame = false;
    this.touch.setVisible(false);
    this.hudEl.classList.add('hidden');
    audio.playMusic('menu');
    const maxDmg = Math.max(1, ...d.damageBySpell.map((x) => x.dmg));
    const kv = (k: string, v: string, pb = false) => h('div', { class: 'kv' }, h('span', {}, k), h('b', { class: pb ? 'pb' : '' }, v));
    const isPb = (label: string) => d.newBests.includes(label);
    const left = h('div', {},
      h('div', { class: 'tiny muted' }, d.mode === 'daily' ? `DAILY CHALLENGE ${dailyKey()}` : 'CAMPAIGN'),
      h('div', { class: 'go-big' }, fmtNum(d.score)),
      kv('Wave reached', String(d.wave), isPb('Wave')),
      titleFor(d.wave) ? h('div', { class: 'wiz-title' }, `TITLE: ${titleFor(d.wave)!.title}`) : null,
      kv('Survival time', fmtTime(d.time), isPb('Survival time')),
      kv('Enemies defeated', fmtNum(d.kills), isPb('Kills')),
      kv('Bosses defeated', String(d.bosses), isPb('Bosses')),
      kv('Best kill streak', String(d.bestStreak), isPb('Kill streak')),
      kv('Level', String(d.level)),
      kv('Gold', String(d.gold)),
      kv('Arcane Essence earned', `+${d.essence}`),
      d.newBests.length ? h('div', { class: 'pb small', style: 'margin-top:6px' }, `NEW PERSONAL BEST: ${d.newBests.join(', ').toUpperCase()}`) : null,
      d.achievements?.length ? h('div', { class: 'small gold', id: 'go-ach', style: 'margin-top:6px' }, `ACHIEVEMENTS: ${d.achievements.join(', ').toUpperCase()}`) : null,
    );
    const right = h('div', { class: 'scroll', style: 'max-height:56vh' }, h('div', { class: 'tiny gold' }, 'DAMAGE BY SPELL'));
    if (!d.damageBySpell.length) right.append(h('div', { class: 'tiny muted' }, 'No spell damage dealt.'));
    for (const x of d.damageBySpell.slice(0, 7)) {
      right.append(h('div', { class: 'dmg-row' }, `${x.name} — ${fmtNum(x.dmg)}`, h('div', { class: 'bar' }, h('i', { style: `width:${(x.dmg / maxDmg) * 100}%` }))));
    }
    right.append(h('div', { class: 'tiny gold', style: 'margin-top:8px' }, 'FINAL BUILD'));
    right.append(h('div', { class: 'tiny' }, d.build.length ? d.build.map((b) => `${b.name} ${b.rank}/${b.max}`).join(' · ') : 'No skills learned'));
    if (d.discovered.length) {
      right.append(h('div', { class: 'tiny gold', style: 'margin-top:8px' }, 'DISCOVERED'));
      right.append(h('div', { class: 'tiny' }, d.discovered.join(' · ')));
    }
    if (d.gear.length) {
      right.append(h('div', { class: 'tiny gold', style: 'margin-top:8px' }, 'GEAR'));
      right.append(h('div', { class: 'tiny' }, ...d.gear.map((g, i) => h('span', { style: `color:${RARITY[g.rarity as keyof typeof RARITY]?.color ?? '#fff'}` }, `${i ? ' · ' : ''}${g.name}`))));
    }
    const globalBox = h('div', { class: 'global-box' });
    const scr = h('div', { id: 'gameover', class: 'screen dim' },
      h('div', { class: 'screen-bg', style: `background-image:url(${BACKGROUNDS.sunset})` }),
      h('div', { class: 'modal panel', style: 'position:relative' },
        loadSave().settings.hdArt ? h('img', { class: 'go-badge', src: 'assets/banners/game_over.png', alt: 'GAME OVER' }) : null,
        h('h2', { class: 'title' }, 'THE BATTLE MAGE HAS FALLEN'),
        h('div', { class: 'go-grid' }, left, right),
        globalBox,
        h('div', { class: 'row' },
          h('button', { class: 'px-btn primary', id: 'btn-again', onclick: () => { scr.remove(); if (d.coop) { this.quitToMenu(); this.openCoop(); } else this.startGame({ mode: d.mode }); } }, d.coop ? 'CO-OP AGAIN' : 'PLAY AGAIN'),
          h('button', { class: 'px-btn', onclick: () => { scr.remove(); this.quitToMenu(); this.openTower(); } }, 'WIZARD TOWER'),
          h('button', { class: 'px-btn', onclick: () => { scr.remove(); this.quitToMenu(); } }, 'MENU'),
        ),
      ),
    );
    document.body.append(scr);
    this.globalSubmit(d, globalBox);
  }

  /** Name entry + submit to the global Top Wiz board, then show the wizard's rank. */
  private globalSubmit(d: GameOverData, box: HTMLElement) {
    const lb = globalLeaderboard();
    if (!lb) return;
    if (d.cheated) {
      box.replaceChildren(h('div', { class: 'tiny muted' }, 'Debug run — not sent to the global board.'));
      return;
    }
    if (d.wave < 2 && d.score <= 0) return;
    if (d.coopGuest) {
      box.replaceChildren(h('div', { class: 'tiny gold' }, 'YOUR HOST POSTS THE CREW\'S RUN TO THE CO-OP BOARD'),
        h('button', { class: 'px-btn small', onclick: () => this.openRecords('coop') }, 'VIEW CO-OP BOARD'));
      return;
    }
    const send = async (name: string) => {
      box.replaceChildren(h('div', { class: 'tiny muted' }, 'SENDING TO THE TOP WIZ BOARD...'));
      const board: Board = d.coop ? 'coop' : d.mode;
      const ok = await lb.submit({ runId: d.runId, name, wave: d.wave, score: d.score, seconds: d.time, classId: this.selectedClass, board, day: dailyKey(), kingSeconds: d.kingTime, crew: d.coop?.crew, players: d.coop?.players });
      if (!ok) {
        box.replaceChildren(h('div', { class: 'tiny muted' }, 'Could not reach the global board. Your personal records are saved.'));
        return;
      }
      const rows = await lb.top(board, 'wave', 100, dailyKey());
      const me = d.coop ? rows?.find((r) => (r.crew ?? '') === d.coop!.crew.toUpperCase()) : rows?.find((r) => r.name === name);
      box.replaceChildren(h('div', { class: 'small gold' }, me ? `${d.coop ? 'CO-OP' : 'TOP WIZ'} RANK #${me.rank} · ${d.coop ? d.coop.crew : name}` : `RUN RECORDED · ${name}`),
        h('button', { class: 'px-btn small', onclick: () => this.openRecords(d.coop ? 'coop' : d.mode === 'daily' ? 'daily' : 'wiz') }, 'VIEW BOARD'));
    };
    const save = loadSave();
    if (save.wizardName) {
      void send(save.wizardName);
      return;
    }
    const input = h('input', { class: 'name-input', maxlength: '14', placeholder: 'WIZARD NAME', autocomplete: 'off', spellcheck: 'false' }) as HTMLInputElement;
    const submit = () => {
      const name = cleanName(input.value);
      if (name.length < 2) {
        input.focus();
        return;
      }
      const sv = loadSave();
      sv.wizardName = name;
      writeSave(sv);
      void send(name);
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') submit();
    });
    box.replaceChildren(
      h('div', { class: 'tiny gold' }, 'ENTER YOUR NAME FOR THE GLOBAL TOP WIZ BOARD'),
      h('div', { class: 'row' }, input, h('button', { class: 'px-btn small primary', onclick: submit }, 'SUBMIT')),
    );
  }

  // ───────── secondary screens ─────────
  private openPadSetup(auto = false) {
    this.modal('padsetup', 'CONTROLLER SETUP', padSetupBody(this.input, auto));
  }

  /** A controller with an unusual layout: offer setup once (on the menu), or point to it mid-run. */
  private padPrompted = new Set<string>();
  /** Controller in use: key hints switch to button icons (body.padmode); keyboard or mouse switches back. */
  padMode = false;

  setPadMode(on: boolean): void {
    if (on === this.padMode) return;
    this.padMode = on;
    document.body.classList.toggle('padmode', on);
  }

  private trackPadMode() {
    window.addEventListener('keydown', () => this.setPadMode(false), { capture: true });
    window.addEventListener('pointerdown', () => this.setPadMode(false), { capture: true });
    window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && (Math.abs(e.movementX) + Math.abs(e.movementY) > 3)) this.setPadMode(false); });
    const tick = () => {
      if (this.input.source === 'gamepad') this.setPadMode(true);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  private watchPads() {
    window.addEventListener('gamepadconnected', (e) => {
      const pad = (e as GamepadEvent).gamepad;
      if (!pad || !this.input.needsSetup(pad) || this.padPrompted.has(pad.id)) return;
      this.padPrompted.add(pad.id);
      if (this.game.scene.isActive('game') || this.game.scene.isActive('guest')) this.callout('NEW CONTROLLER: CHECK OPTIONS > CONTROLLER SETUP', 'info');
      else this.openPadSetup(true);
    });
  }

  private openOptions() {
    const save = loadSave();
    const s = save.settings;
    const commit = () => {
      writeSave(save);
      this.applySettings(s);
    };
    const slider = (label: string, key: keyof Settings, min: number, max: number, step: number) => {
      const input = h('input', { type: 'range', min, max, step, value: String(s[key]) }) as HTMLInputElement;
      input.addEventListener('input', () => {
        (s[key] as number) = Number(input.value);
        commit();
      });
      input.addEventListener('change', () => audio.sfx('ui_click'));
      return h('label', { class: 'opt' }, label, input);
    };
    const toggle = (label: string, key: keyof Settings) => {
      const input = h('input', { type: 'checkbox' }) as HTMLInputElement;
      input.checked = !!s[key];
      input.addEventListener('change', () => {
        (s[key] as boolean) = input.checked;
        commit();
        audio.sfx('ui_click');
      });
      return h('label', { class: 'opt' }, label, input);
    };
    const voice = h('input', { type: 'checkbox' }) as HTMLInputElement;
    voice.checked = audio.voiceAnnouncer;
    voice.addEventListener('change', () => {
      audio.voiceAnnouncer = voice.checked;
      try {
        localStorage.setItem('battle-mage.voice', voice.checked ? '1' : '0');
      } catch {
        /* ignore */
      }
    });
    const scr = this.modal('options', 'OPTIONS',
      h('div', { class: 'scroll', style: 'max-height:72vh;padding-right:6px' },
        slider('MUSIC', 'music', 0, 1, 0.05),
        slider('EFFECTS', 'sfx', 0, 1, 0.05),
        slider('ANNOUNCER', 'announcer', 0, 1, 0.05),
        h('label', { class: 'opt' }, 'ANNOUNCER VOICE (DEVICE SPEECH)', voice),
        slider('TOUCH CONTROL SIZE', 'controlSize', 0.7, 1.4, 0.05),
        slider('TOUCH CONTROL OPACITY', 'controlOpacity', 0.2, 1, 0.05),
        toggle('CRT SCANLINES', 'crt'),
        toggle('SCREEN SHAKE', 'screenShake'),
        toggle('DAMAGE NUMBERS', 'damageNumbers'),
        toggle('PLAYER MARKER', 'playerMarker'),
        toggle('HI-RES ART', 'hdArt'),
        toggle('BLOOD & GORE', 'gore'),
        toggle('SCREEN EFFECTS', 'screenFx'),
        toggle('SHOW FPS', 'showFps'),
        (() => {
          const sel = h('select', { class: 'opt-select', id: 'opt-graphics' },
            ...([['auto', 'AUTO'], ['high', 'HIGH (4X)'], ['balanced', 'BALANCED (3X)'], ['performance', 'PERFORMANCE (2X)']] as const).map(([v, l]) => h('option', { value: v }, l))) as HTMLSelectElement;
          sel.value = s.graphics;
          const now = h('span', { class: 'tiny muted', id: 'opt-graphics-now' }, ` NOW ${renderScale()}X`);
          sel.addEventListener('change', () => {
            s.graphics = sel.value as GraphicsSetting;
            commit();
            applySetting(this.game, s.graphics);
            now.textContent = ` NOW ${renderScale()}X`;
            audio.sfx('ui_click');
          });
          return h('label', { class: 'opt' }, h('span', {}, 'GRAPHICS', now), sel);
        })(),
        h('div', { class: 'controls-help', style: 'margin-top:10px' },
          h('div', {}, h('b', {}, 'MOBILE'), ' left thumb anywhere = move · right thumb anywhere = aim & auto-fire · DASH / 2ND / Q / E / ULT buttons · tap PANIC bar or UNLEASH when full'),
          h('div', {}, h('b', {}, 'KEYBOARD'), ' WASD move · mouse aim · LMB primary · RMB secondary · arrow keys 8-way fire · SPACE dash · Q/E abilities · R ultimate · F unleash · ESC pause'),
          h('div', {}, h('b', {}, 'CONTROLLER'), ' left stick move · right stick aim + fire · RT primary · LT secondary · A dash · X/Y abilities · B ultimate · LB/RB unleash · START pause'),
        ),
        h('div', { class: 'row', style: 'margin-top:10px' },
          h('button', { class: 'px-btn small', id: 'btn-controller', onclick: () => this.openPadSetup() }, 'CONTROLLER SETUP'),
          h('button', { class: 'px-btn small', onclick: () => this.goFullscreen() }, 'FULLSCREEN'),
          h('button', { class: 'px-btn small danger', onclick: () => {
            if (confirm('Erase all records, essence and settings?')) {
              resetSave();
              scr.remove();
              this.applySettings(loadSave().settings);
            }
          } }, 'RESET SAVE'),
        ),
        h('div', { class: 'tiny muted', style: 'margin-top:8px' }, 'iPhone/iPad: Share → Add to Home Screen for full-screen landscape play.'),
      ),
    );
  }

  /** Rewatch the cutscenes you've unlocked. */
  private openStory() {
    const seen = loadSave().story;
    const list = h('div', { class: 'story-list' });
    for (const id of Object.keys(CUTSCENES) as CutsceneId[]) {
      const cs = CUTSCENES[id];
      const open = seen.includes(id) || id === 'intro';
      list.append(h('button', { class: `story-card${open ? '' : ' locked'}`, disabled: !open, onclick: () => { scr.remove(); playCutscene(id, () => {}); } },
        h('img', { src: open ? `assets/story/${cs.panels[0].img}.webp` : '', alt: '' }),
        h('div', {}, open ? cs.title : '???')));
    }
    const scr = this.modal('story', 'STORY', list);
  }

  private openBestiary() {
    const save = loadSave();
    const cards = h('div', { class: 'cards' });
    const order: EnemyId[] = ['goblin', 'goblin_archer', 'skeleton', 'orc', 'witch', 'imp', 'knight', 'royal_archer', 'royal_guard', 'troll', 'assassin', 'necromancer', 'dragon', 'goblin_king', 'grand_witch', 'black_knight', 'ancient_dragon', 'mad_king'];
    for (const id of order) {
      const def = ENEMIES[id];
      const rec = save.bestiary[id];
      const seen = !!rec?.seen;
      cards.append(h('div', { class: 'card' },
        h('img', { src: save.settings.hdArt ? `assets/portraits/${def.sprite}.png` : portraitUrl(def.sprite, 3), class: `${seen ? '' : 'unseen'}${save.settings.hdArt ? ' hd' : ''}`, alt: '' }),
        h('div', {},
          h('h4', {}, seen ? def.name.toUpperCase() : '???'),
          h('div', {}, seen ? def.lore : 'Not yet encountered.'),
          seen ? h('div', { class: 'gold' }, `DEFEATED ${fmtNum(rec.killed)}${def.boss ? ' · BOSS' : ''}`) : null,
        ),
      ));
    }
    this.modal('bestiary', 'BESTIARY', h('div', { class: 'scroll', style: 'max-height:74vh' }, cards));
  }

  private recordsTable(r: Records) {
    return h('table', { class: 'rec' },
      h('tr', {}, h('th', {}, 'Highest score'), h('td', {}, fmtNum(r.bestScore))),
      h('tr', {}, h('th', {}, 'Highest wave'), h('td', {}, String(r.bestWave))),
      h('tr', {}, h('th', {}, 'Longest survival'), h('td', {}, fmtTime(r.longestTime))),
      h('tr', {}, h('th', {}, 'Most enemies in a run'), h('td', {}, fmtNum(r.mostKills))),
      h('tr', {}, h('th', {}, 'Most bosses in a run'), h('td', {}, String(r.mostBosses))),
      h('tr', {}, h('th', {}, 'Highest kill streak'), h('td', {}, String(r.bestStreak))),
      h('tr', {}, h('th', {}, 'Fastest King defeat'), h('td', {}, r.fastestKing ? fmtTime(r.fastestKing) : '—')),
      h('tr', {}, h('th', {}, 'Best by class'), h('td', {}, Object.entries(r.byClass).map(([k, v]) => `${CLASSES.find((c) => c.id === k)?.name ?? k}: ${fmtNum(v)}`).join(' · ') || '—')),
      h('tr', {}, h('th', {}, 'Best by difficulty'), h('td', {}, Object.entries(r.byDifficulty).map(([k, v]) => `${k}: ${fmtNum(v)}`).join(' · ') || '—')),
    );
  }

  private openRecords(start: 'wiz' | 'score' | 'daily' | 'coop' | 'personal' = 'wiz') {
    const save = loadSave();
    const body = h('div', { class: 'scroll', style: 'max-height:74vh' });
    const lb = globalLeaderboard();
    const tabs = (cur: string) => h('div', { class: 'row tabs' },
      ...([['wiz', 'TOP WIZ'], ['score', 'HIGH SCORES'], ['daily', 'DAILY'], ['coop', 'CO-OP'], ['personal', 'PERSONAL']] as const).map(([k, label]) =>
        h('button', { class: `px-btn small ${cur === k ? 'primary' : ''}`, onclick: () => show(k) }, label)));
    const globalTable = (rows: GlobalRow[], order: Order) => {
      const t = h('table', { class: 'rec board' }, h('tr', {}, h('th', {}, '#'), h('th', {}, 'WIZARD'), h('th', {}, order === 'wave' ? 'WAVE' : 'SCORE'), h('th', {}, order === 'wave' ? 'SCORE' : 'WAVE'), h('th', {}, 'TIME')));
      for (const r of rows) {
        const mine = !!save.wizardName && r.name === save.wizardName;
        const king = r.wave > KING_WAVE;
        t.append(h('tr', { class: mine ? 'mine' : '' },
          h('td', {}, String(r.rank)),
          h('td', {}, `${king ? '♛ ' : ''}${r.crew ?? r.name}`, titleFor(r.wave) ? h('span', { class: 'wiz-title-tag' }, ` ${titleFor(r.wave)!.title}`) : null, !r.crew && r.class_id && r.class_id !== 'battle_mage' ? h('span', { class: 'muted' }, ` · ${(CLASSES.find((c) => c.id === r.class_id)?.name ?? '').toUpperCase()}`) : null),
          h('td', {}, order === 'wave' ? String(r.wave) : fmtNum(r.score)),
          h('td', {}, order === 'wave' ? fmtNum(r.score) : String(r.wave)),
          h('td', {}, fmtTime(r.seconds))));
      }
      return t;
    };
    const show = async (k: 'wiz' | 'score' | 'daily' | 'coop' | 'personal') => {
      if (k === 'personal') {
        const r = save.records.standard;
        const top = h('table', { class: 'rec' }, h('tr', {}, h('th', {}, '#'), h('th', {}, 'SCORE'), h('th', {}, 'WAVE'), h('th', {}, 'TIME'), h('th', {}, 'DATE')));
        r.top.forEach((t, i) => top.append(h('tr', {}, h('td', {}, String(i + 1)), h('td', {}, fmtNum(t.score)), h('td', {}, String(t.wave)), h('td', {}, fmtTime(t.time)), h('td', {}, (t.seed ?? t.date).slice(0, 10)))));
        body.replaceChildren(tabs(k), this.recordsTable(r), h('div', { class: 'tiny gold', style: 'margin-top:10px' }, 'TOP RUNS ON THIS DEVICE'), r.top.length ? top : h('div', { class: 'tiny muted' }, 'No runs yet.'),
          h('div', { class: 'tiny gold', style: 'margin-top:10px' }, `DAILY · TODAY ${fmtNum(save.records.daily.byDay[dailyKey()] ?? 0)}`), this.recordsTable(save.records.daily));
        return;
      }
      const board: Board = k === 'daily' ? 'daily' : k === 'coop' ? 'coop' : 'standard';
      const order: Order = k === 'score' ? 'score' : 'wave';
      const blurb = k === 'coop' ? 'Online co-op crews: the farthest any team of 2–4 heroes has fought together.' : k === 'wiz' ? 'The wizards who made it the farthest. THE MADNESS starts at wave 90 and the Mad King waits at wave 100; beyond lies Eternal Chaos.' : k === 'score' ? 'Highest scores of all time.' : `Today's seeded challenge (${dailyKey()}): same waves for everyone.`;
      body.replaceChildren(tabs(k), h('div', { class: 'tiny muted' }, blurb), h('div', { class: 'tiny muted' }, 'LOADING...'));
      const rows = lb ? await lb.top(board, order, 50, dailyKey()) : null;
      if (!body.isConnected) return;
      body.replaceChildren(tabs(k), h('div', { class: 'tiny muted' }, blurb),
        rows === null ? h('div', { class: 'tiny muted' }, 'The global board is out of reach right now. Try again in a moment.')
        : rows.length ? globalTable(rows, order) : h('div', { class: 'tiny muted' }, 'No wizards yet. Be the first!'),
        h('div', { class: 'tiny muted', style: 'margin-top:8px' }, save.wizardName ? `You play as ${save.wizardName}.` : 'You\'ll pick a wizard name after your first run.'));
    };
    void show(start);
    this.modal('records', 'LEADERBOARDS', body);
  }

  private openTower() {
    this.modal('tower', 'WIZARD TOWER', towerBody());
  }


  private buildRotate() {
    document.body.append(h('div', { id: 'rotate' }, h('div', { class: 'phone' }), h('div', { class: 'title', style: 'font-size:14px' }, 'ROTATE YOUR DEVICE'), h('div', { class: 'tiny muted' }, 'BATTLE MAGE plays in landscape.')));
  }
}

/**
 * Arcade score readout: rolls up toward the real score every animation frame,
 * each digit ticks as it changes, gains pop the number and float a "+N" tag.
 */
class ScoreTicker {
  shown = 0;
  private target = 0;
  private raf = 0;
  private digits: HTMLElement[] = [];
  private lastFloatT = 0;
  private pending = 0;

  constructor(private el: () => HTMLElement, private floatEl: () => HTMLElement) {}

  reset() {
    this.shown = 0;
    this.target = 0;
    this.pending = 0;
    this.render();
  }

  set(score: number) {
    const gain = score - this.target;
    if (gain <= 0) {
      if (gain < 0) this.reset();
      return;
    }
    this.target = score;
    this.pending += gain;
    const now = performance.now();
    if (now - this.lastFloatT > 220) {
      this.lastFloatT = now;
      this.float(this.pending);
      this.pending = 0;
    }
    const el = this.el();
    el.classList.remove('pop', 'mega');
    void el.offsetWidth;
    el.classList.add(gain >= 3000 ? 'mega' : 'pop');
    if (!this.raf) this.raf = requestAnimationFrame(() => this.step());
  }

  private float(n: number) {
    if (n < 50) return;
    const box = this.floatEl();
    while (box.children.length > 4) box.firstElementChild!.remove();
    const tag = document.createElement('div');
    tag.className = `sf ${n >= 3000 ? 'big' : n >= 500 ? 'mid' : ''}`;
    tag.textContent = `+${Math.round(n).toLocaleString('en-US')}`;
    box.append(tag);
    setTimeout(() => tag.remove(), 900);
  }

  private step() {
    this.raf = 0;
    const diff = this.target - this.shown;
    if (diff <= 0.5) {
      this.shown = this.target;
      this.render();
      return;
    }
    this.shown += Math.max(1, diff * 0.18);
    if (this.shown > this.target) this.shown = this.target;
    this.render();
    this.raf = requestAnimationFrame(() => this.step());
  }

  private render() {
    const el = this.el();
    const str = String(Math.round(this.shown)).padStart(7, '0');
    if (this.digits.length !== str.length) {
      el.replaceChildren();
      this.digits = [...str].map(() => {
        const d = document.createElement('span');
        d.className = 'dg';
        el.append(d);
        return d;
      });
    }
    for (let i = 0; i < str.length; i++) {
      const d = this.digits[i];
      if (d.textContent !== str[i]) {
        d.textContent = str[i];
        d.classList.remove('tick');
        void d.offsetWidth;
        d.classList.add('tick');
      }
    }
  }
}

/** Chunky pixel blood splats for the screen-glass layer (drawn once, low-res, shown pixelated). */
function makeBloodSplats(): string[] {
  const urls: string[] = [];
  for (let v = 0; v < 6; v++) {
    const S = 48;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const ctx = c.getContext('2d')!;
    let seed = 7 + v * 31;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const blob = (x: number, y: number, r: number, col: string) => {
      ctx.fillStyle = col;
      for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) if (xx * xx + yy * yy <= r * r * (0.75 + rnd() * 0.4)) ctx.fillRect(Math.round(x + xx), Math.round(y + yy), 1, 1);
    };
    const cx = S / 2;
    const cy = S / 2 - 4;
    blob(cx, cy, 9 + v % 3 * 2, '#7a0a12');
    blob(cx - 1, cy - 1, 7 + v % 3 * 2, '#b0141e');
    for (let i = 0; i < 12; i++) {
      const a = rnd() * Math.PI * 2;
      const d = 10 + rnd() * 12;
      blob(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.9, 1 + Math.floor(rnd() * 3), rnd() < 0.5 ? '#8a0e18' : '#c01a24');
    }
    // Drips running down.
    for (let i = 0; i < 3 + (v % 3); i++) {
      const x = cx - 8 + rnd() * 16;
      const len = 6 + rnd() * 14;
      ctx.fillStyle = '#8a0e18';
      ctx.fillRect(Math.round(x), cy + 4, 2, len);
      blob(x + 1, cy + 4 + len, 2, '#8a0e18');
    }
    blob(cx - 4, cy - 4, 2, '#ff6a6a');
    urls.push(c.toDataURL());
  }
  return urls;
}

/** Painted HUD pieces (public/assets/ui) handed to the stylesheet as CSS variables, resolved against the page. */
function setUiArt() {
  const art: Record<string, string> = {
    hpmp: 'hud_hpmp', boss: 'bar_bat_empty', slot: 'slot_empty', 'slot-locked': 'slot_locked', 'slot-active': 'slot_active',
    coin: 'coin_star', medal: 'medal_wings', 'medal-bronze': 'medal_bronze', 'medal-silver': 'medal_silver', 'medal-gold': 'medal_gold', 'medal-legendary': 'medal_legendary', laurel: 'laurel_star', trophy: 'trophy', heart: 'heart_wings', skull: 'coin_skull',
  };
  const root = document.documentElement.style;
  for (const [k, file] of Object.entries(art)) root.setProperty(`--ui-${k}`, `url("${new URL(`assets/ui/${file}.png`, location.href).href}")`);
}

