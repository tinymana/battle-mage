/**
 * Modular audio: synthesized placeholder SFX + a small medieval synth-metal
 * sequencer + announcer hooks, routed through separate music / sfx / announcer
 * buses with independent volume. Any sound can be replaced by a real file by
 * listing it in AUDIO_FILES (paths relative to public/).
 */

export type SfxName =
  | 'cast_arcane' | 'cast_fire' | 'cast_frost' | 'cast_lightning'
  | 'hit' | 'crit' | 'enemy_die' | 'bone' | 'explosion' | 'freeze' | 'zap' | 'burn'
  | 'player_hurt' | 'pickup' | 'coin' | 'heal' | 'level_up' | 'dash' | 'telegraph'
  | 'boss_roar' | 'panic' | 'wave_clear' | 'ui_click' | 'ui_back' | 'curse' | 'arrow'
  | 'smash' | 'summon' | 'nova' | 'meteor' | 'thunder' | 'death' | 'skill_learn'
  | 'moo' | 'cluck' | 'rescue' | 'combo' | 'combo_break' | 'fanfare'
  | 'splat' | 'block' | 'teleport' | 'howl' | 'raise' | 'legendary' | 'equip' | 'extra_life' | 'trap' | 'breath' | 'wave_start'
  | 'crystal' | 'sword' | 'bow' | 'skull' | 'fusion' | 'portal' | 'volley';

/** New sounds fall back to an existing synth voice until their recording exists. */
const SYNTH_ALIAS: Partial<Record<SfxName, SfxName>> = {
  splat: 'hit', block: 'hit', teleport: 'cast_arcane', howl: 'summon', raise: 'summon', legendary: 'skill_learn',
  equip: 'pickup', extra_life: 'fanfare', trap: 'zap', breath: 'cast_fire', wave_start: 'telegraph', volley: 'bow',
};

/** Recorded sound effects present on disk (scripts/battle_mage_sfx.command → public/assets/audio/sfx/). */
const SFX_MANIFEST = 'assets/audio/sfx/manifest.json';

export type AnnouncerKey =
  | 'DOUBLE KILL!' | 'TRIPLE KILL!' | 'SPELL FUSION!' | 'MASSACRE!' | 'BOSS INCOMING!'
  | 'ARCHMAGE UNLEASHED!' | 'THE KING HAS FALLEN!' | 'ETERNAL CHAOS!' | 'WAVE CLEARED!' | 'LEVEL UP!'
  | 'SUPER COMBO!' | 'HYPER COMBO!' | 'BRUTAL COMBO!' | 'MASTER COMBO!' | 'AWESOME COMBO!' | 'BLASTER COMBO!'
  | 'MONSTER COMBO!' | 'KING COMBO!' | 'KILLER COMBO!' | 'ULTRA COMBO!' | 'C-C-C-COMBO BREAKER!' | 'FARM SAVED!';

export type MusicTrack = 'none' | 'menu' | 'battle' | 'boss' | 'king' | 'chaos';

/** Streamed soundtrack (Suno), looped with a baked-in crossfade. Missing files fall back to the synth sequencer. */
const MUSIC_FILES: Partial<Record<MusicTrack, string>> = {
  menu: 'assets/audio/music/menu.mp3', battle: 'assets/audio/music/battle.mp3', boss: 'assets/audio/music/boss.mp3',
  king: 'assets/audio/music/king.mp3', chaos: 'assets/audio/music/chaos.mp3',
};

/**
 * Recorded voice lines (ElevenLabs). Put `<slug>.mp3` in public/assets/audio/announcer/
 * and add the slug to VOICE_FILES_READY — the game then plays it instead of the
 * device-speech stand-in. Full script: docs/ELEVENLABS_LINES.md.
 */
export const VOICE_LINES = {
  double_kill: 'DOUBLE KILL!', triple_kill: 'TRIPLE KILL!', massacre: 'MASSACRE!', spell_fusion: 'SPELL FUSION!',
  archmage_unleashed: 'ARCHMAGE... UNLEASHED!', panic_max: 'THE MAGIC SURGES... UNLEASH IT!', flawless: 'FLAWLESS!',
  cursed: 'CURSED!', level_up: 'LEVEL UP!', wave_cleared: 'WAVE CLEARED!', boss_incoming: 'BOSS INCOMING!',
  goblin_king: 'THE GOBLIN KING!', grand_witch: 'THE GRAND WITCH!', boss_defeated: 'BOSS DEFEATED!',
  the_king_has_fallen: 'THE KING HAS FALLEN!', eternal_chaos: 'ETERNAL... CHAOS!', overtime: 'OVERTIME!',
  meteor_shower: 'METEOR SHOWER!', absolute_zero: 'ABSOLUTE ZERO!', thunderstorm: 'THUNDERSTORM!',
  title: 'BATTLE... MAGE!', begin: 'SURVIVE THE HORDES!', game_over: 'THE BATTLE MAGE... HAS FALLEN.', new_record: 'NEW RECORD!',
  gk_summon: 'TO ME, MY HORDE!', gk_enraged: 'YOU DARE?! I AM KING!', gk_death: 'My... crown...',
  gw_illusions: 'Which one... is REAL?', gw_summon: 'Rise, my creatures!', gw_enraged: 'Now you will BURN in my fury!',
  gw_death: 'The King... will... avenge me...',
  super_combo: 'SUPER COMBO!', hyper_combo: 'HYPER COMBO!', brutal_combo: 'BRUTAL COMBO!', master_combo: 'MASTER COMBO!',
  awesome_combo: 'AWESOME COMBO!', blaster_combo: 'BLASTER COMBO!', monster_combo: 'MONSTER COMBO!', king_combo: 'KING COMBO!',
  killer_combo: 'KILLER COMBO!', ultra_combo: 'ULTRA... COMBO!', combo_breaker: 'C-C-C-COMBO BREAKER!',
  farm_saved: 'FARM SAVED!', cow_rescued: 'MOOOO-VELOUS!', chicken_rescued: 'WINNER WINNER!',
} as const;
export type VoiceSlug = keyof typeof VOICE_LINES;

/** Recordings present on disk are listed in public/assets/audio/announcer/manifest.json (written by scripts/generate-voice.ts). */
const VOICE_MANIFEST = 'assets/audio/announcer/manifest.json';

const ANNOUNCER_SLUG: Record<AnnouncerKey, VoiceSlug> = {
  'DOUBLE KILL!': 'double_kill', 'TRIPLE KILL!': 'triple_kill', 'SPELL FUSION!': 'spell_fusion', 'MASSACRE!': 'massacre',
  'BOSS INCOMING!': 'boss_incoming', 'ARCHMAGE UNLEASHED!': 'archmage_unleashed', 'THE KING HAS FALLEN!': 'the_king_has_fallen',
  'ETERNAL CHAOS!': 'eternal_chaos', 'WAVE CLEARED!': 'wave_cleared', 'LEVEL UP!': 'level_up',
  'SUPER COMBO!': 'super_combo', 'HYPER COMBO!': 'hyper_combo', 'BRUTAL COMBO!': 'brutal_combo', 'MASTER COMBO!': 'master_combo',
  'AWESOME COMBO!': 'awesome_combo', 'BLASTER COMBO!': 'blaster_combo', 'MONSTER COMBO!': 'monster_combo', 'KING COMBO!': 'king_combo',
  'KILLER COMBO!': 'killer_combo', 'ULTRA COMBO!': 'ultra_combo', 'C-C-C-COMBO BREAKER!': 'combo_breaker', 'FARM SAVED!': 'farm_saved',
};

/** Drop real files in public/assets/audio/... and list them here to override synths. */
export const AUDIO_FILES: Partial<Record<SfxName | MusicTrack | AnnouncerKey, string>> = {};

const THROTTLE_MS: Partial<Record<SfxName, number>> = {
  hit: 35, crit: 60, splat: 45, block: 70, enemy_die: 28, bone: 60, pickup: 30, coin: 50, zap: 40, burn: 120,
  cast_arcane: 60, cast_fire: 70, cast_frost: 70, cast_lightning: 60, explosion: 60, freeze: 90,
  arrow: 80, telegraph: 120, curse: 150, smash: 100, crystal: 70, sword: 90, bow: 60, skull: 140, fusion: 180, portal: 220,
};

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class AudioSystem {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private streamBus!: GainNode;
  private streams = new Map<MusicTrack, { el: HTMLAudioElement; gain: GainNode; failed: boolean }>();
  private sfxBus!: GainNode;
  private annBus!: GainNode;
  private drive!: WaveShaperNode;
  private noiseBuf!: AudioBuffer;
  private last: Partial<Record<SfxName, number>> = {};
  private volumes = { music: 0.55, sfx: 0.8, announcer: 0.9 };
  private track: MusicTrack = 'none';
  private wantTrack: MusicTrack = 'none';
  private timer: number | null = null;
  private step = 0;
  private nextTime = 0;
  private files = new Map<string, AudioBuffer>();
  voiceAnnouncer = true;
  intensity = 0;

  /** Must be called from a user gesture (iOS requirement). Safe to call repeatedly. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.annBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.streamBus = ctx.createGain();
    this.streamBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.annBus.connect(this.master);
    this.drive = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 4);
    }
    this.drive.curve = curve;
    const guitarLp = ctx.createBiquadFilter();
    guitarLp.type = 'lowpass';
    guitarLp.frequency.value = 2400;
    this.drive.connect(guitarLp).connect(this.musicBus);
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    void this.loadFiles();
    if (this.wantTrack !== 'none') this.playMusic(this.wantTrack);
  }

  private async loadFiles() {
    if (!this.ctx) return;
    let voiced: string[] = [];
    try {
      const res = await fetch(VOICE_MANIFEST, { cache: 'no-cache' });
      if (res.ok) voiced = ((await res.json()) as { lines?: string[] }).lines ?? [];
    } catch {
      /* no recordings yet */
    }
    let sounds: string[] = [];
    try {
      const res = await fetch(SFX_MANIFEST, { cache: 'no-cache' });
      if (res.ok) sounds = ((await res.json()) as { sounds?: string[] }).sounds ?? [];
    } catch {
      /* no recorded sfx yet */
    }
    const entries: [string, string][] = [
      ...sounds.map((n) => [n, `assets/audio/sfx/${n}.mp3`] as [string, string]),
      ...(Object.entries(AUDIO_FILES) as [string, string][]),
      ...voiced.filter((slug) => slug in VOICE_LINES).map((slug) => [`voice:${slug}`, `assets/audio/announcer/${slug}.mp3`] as [string, string]),
    ];
    for (const [key, path] of entries) {
      try {
        const res = await fetch(path!);
        const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
        this.files.set(key, buf);
      } catch {
        /* keep synth fallback */
      }
    }
  }

  setVolumes(v: { music: number; sfx: number; announcer: number }): void {
    this.volumes = { ...v };
    this.applyVolumes();
  }

  private applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(this.volumes.music * 0.5, t, 0.05);
    this.streamBus?.gain.setTargetAtTime(this.volumes.music * 0.85, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.volumes.sfx * 0.6, t, 0.02);
    this.annBus.gain.setTargetAtTime(this.volumes.announcer, t, 0.02);
  }

  // ───────── primitives ─────────
  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, bus: AudioNode, at = 0, attack = 0.004) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, filter: BiquadFilterType, f0: number, f1: number, bus: AudioNode, at = 0, q = 1) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = filter;
    flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt).connect(g).connect(bus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private playBuffer(key: string, bus: AudioNode, rate = 1): boolean {
    const buf = this.files.get(key);
    if (!buf || !this.ctx) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    if (rate !== 1) src.playbackRate.value = rate;
    src.connect(bus);
    src.start();
    return true;
  }

  sfx(name: SfxName, pitch = 1): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = performance.now();
    const gap = THROTTLE_MS[name];
    if (gap && now - (this.last[name] ?? 0) < gap) return;
    this.last[name] = now;
    // Recorded files: pitch follows the caller, plus a little variety so repeats don't machine-gun.
    if (this.playBuffer(name, this.sfxBus, pitch * (0.94 + Math.random() * 0.12))) return;
    const alias = SYNTH_ALIAS[name];
    if (alias) {
      this.last[name] = now;
      return this.synth(alias, pitch);
    }
    this.synth(name, pitch);
  }

  private synth(name: SfxName, pitch: number): void {
    const b = this.sfxBus;
    switch (name) {
      case 'cast_arcane': this.tone('square', 900 * pitch, 1400 * pitch, 0.06, 0.05, b); break;
      case 'cast_fire': this.noise(0.18, 0.18, 'bandpass', 900, 300, b, 0, 2); this.tone('sawtooth', 240, 110, 0.12, 0.05, b); break;
      case 'cast_frost': this.tone('triangle', 1800, 2600, 0.08, 0.07, b); this.noise(0.1, 0.05, 'highpass', 5000, 3000, b); break;
      case 'cast_lightning': this.noise(0.07, 0.12, 'highpass', 2500, 1500, b); this.tone('square', 1400, 220, 0.07, 0.04, b); break;
      case 'hit': this.tone('square', 320 * pitch, 120 * pitch, 0.05, 0.05, b); break;
      case 'crit': this.tone('square', 700, 240, 0.08, 0.07, b); this.tone('triangle', 1400, 900, 0.06, 0.05, b); break;
      case 'enemy_die': this.noise(0.12, 0.12, 'lowpass', 1400 * pitch, 200, b); this.tone('square', 220 * pitch, 60, 0.1, 0.05, b); break;
      case 'bone': this.tone('triangle', 520, 380, 0.04, 0.1, b); this.tone('triangle', 420, 300, 0.04, 0.08, b, 0.05); break;
      case 'explosion': this.noise(0.4, 0.3, 'lowpass', 1100, 90, b); this.tone('sine', 130, 40, 0.35, 0.25, b); break;
      case 'freeze': this.tone('triangle', 2200, 3400, 0.14, 0.06, b); this.tone('sine', 3000, 2000, 0.18, 0.04, b, 0.04); break;
      case 'zap': this.tone('sawtooth', 1900, 500, 0.05, 0.05, b); break;
      case 'burn': this.noise(0.1, 0.05, 'bandpass', 700, 400, b, 0, 3); break;
      case 'player_hurt': this.tone('sawtooth', 320, 70, 0.25, 0.2, b); this.noise(0.15, 0.12, 'lowpass', 900, 200, b); break;
      case 'pickup': this.tone('sine', 880 * pitch, 1320 * pitch, 0.05, 0.06, b); break;
      case 'coin': this.tone('square', 1320, 1320, 0.05, 0.05, b); this.tone('square', 1980, 1980, 0.08, 0.05, b, 0.05); break;
      case 'heal': [523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.12, 0.08, b, i * 0.06)); break;
      case 'level_up': [523, 659, 784, 1046, 1318].forEach((f, i) => { this.tone('square', f, f, 0.14, 0.07, b, i * 0.07); this.tone('triangle', f / 2, f / 2, 0.14, 0.08, b, i * 0.07); }); break;
      case 'skill_learn': [784, 1046, 1568].forEach((f, i) => this.tone('triangle', f, f, 0.1, 0.09, b, i * 0.05)); break;
      case 'dash': this.noise(0.16, 0.14, 'bandpass', 400, 2400, b, 0, 1.5); break;
      case 'telegraph': this.tone('square', 520, 520, 0.05, 0.03, b); this.tone('square', 520, 520, 0.05, 0.03, b, 0.09); break;
      case 'boss_roar': this.tone('sawtooth', 110, 50, 1.1, 0.25, b, 0, 0.05); this.noise(1, 0.2, 'lowpass', 600, 120, b); break;
      case 'panic': [220, 330, 440, 660, 880].forEach((f, i) => this.tone('sawtooth', f, f * 1.5, 0.4, 0.07, b, i * 0.04)); this.noise(0.6, 0.18, 'highpass', 800, 6000, b); break;
      case 'wave_clear': [392, 523, 659, 784].forEach((f, i) => this.tone('square', f, f, 0.18, 0.06, b, i * 0.09)); break;
      case 'moo': this.tone('sawtooth', 150, 110, 0.55, 0.12, b, 0, 0.08); this.tone('sawtooth', 152, 108, 0.55, 0.08, b, 0, 0.08); break;
      case 'cluck': [0, 0.09, 0.2].forEach((t, i) => this.tone('square', 900 + i * 140, 600, 0.05, 0.06, b, t)); break;
      case 'rescue': [784, 988, 1175, 1568].forEach((f, i) => this.tone('square', f, f, 0.08, 0.06, b, i * 0.045)); break;
      case 'combo': this.tone('square', 1046, 1568, 0.09, 0.06, b); this.tone('triangle', 523, 784, 0.12, 0.08, b); break;
      case 'combo_break': [880, 660, 440, 220].forEach((f, i) => this.tone('sawtooth', f, f * 0.8, 0.09, 0.08, b, i * 0.06)); this.noise(0.3, 0.12, 'bandpass', 2000, 300, b); break;
      case 'fanfare': [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => { this.tone('square', f, f, 0.12, 0.06, b, i * 0.08); this.tone('sawtooth', f / 2, f / 2, 0.12, 0.04, b, i * 0.08); }); break;
      case 'ui_click': this.tone('square', 660, 660, 0.03, 0.05, b); break;
      case 'ui_back': this.tone('square', 440, 330, 0.05, 0.05, b); break;
      case 'curse': this.tone('sawtooth', 300, 120, 0.3, 0.08, b); this.tone('sawtooth', 310, 118, 0.3, 0.06, b); break;
      case 'arrow': this.noise(0.08, 0.06, 'highpass', 3000, 1500, b); break;
      case 'crystal': [1760, 2349, 2794].forEach((f, i) => this.tone('triangle', f * pitch, f * 1.15 * pitch, 0.09, 0.035, b, i * 0.025)); this.noise(0.08, 0.04, 'highpass', 6000, 3500, b); break;
      case 'sword': this.noise(0.14, 0.1, 'bandpass', 600, 3200, b, 0, 1.4); this.tone('triangle', 1568, 1480, 0.22, 0.04, b, 0.05); break;
      case 'bow': this.tone('triangle', 196, 150, 0.09, 0.08, b); this.noise(0.07, 0.06, 'highpass', 4000, 1800, b, 0.02); break;
      case 'skull': this.tone('sawtooth', 900 * pitch, 260 * pitch, 0.38, 0.05, b); this.tone('square', 870 * pitch, 240 * pitch, 0.38, 0.03, b); this.noise(0.3, 0.05, 'bandpass', 1200, 400, b, 0, 4); break;
      case 'fusion': this.noise(0.4, 0.16, 'bandpass', 2400, 600, b, 0, 1.2); [523, 784, 1046, 1568].forEach((f, i) => this.tone('square', f, f * 1.02, 0.18, 0.045, b, 0.05 + i * 0.04)); break;
      case 'portal': this.tone('sine', 90, 180, 0.5, 0.12, b); this.noise(0.5, 0.07, 'bandpass', 300, 900, b, 0, 3); break;
      case 'smash': this.noise(0.3, 0.25, 'lowpass', 500, 60, b); this.tone('sine', 90, 35, 0.3, 0.3, b); break;
      case 'summon': this.tone('triangle', 200, 800, 0.4, 0.07, b); this.tone('triangle', 300, 1200, 0.4, 0.05, b, 0.05); break;
      case 'nova': this.noise(0.35, 0.18, 'highpass', 6000, 1200, b); this.tone('triangle', 1600, 400, 0.3, 0.07, b); break;
      case 'meteor': this.noise(0.5, 0.25, 'lowpass', 1600, 80, b); this.tone('sine', 160, 35, 0.4, 0.25, b); break;
      case 'thunder': this.noise(0.6, 0.3, 'lowpass', 3000, 120, b); this.tone('sawtooth', 90, 40, 0.4, 0.12, b); break;
      case 'death': this.tone('sawtooth', 440, 55, 1.4, 0.2, b); this.noise(1.2, 0.2, 'lowpass', 2000, 80, b); break;
    }
  }

  /** Play a recorded voice line if it exists; returns false when there's no recording yet. */
  line(slug: VoiceSlug): boolean {
    if (!this.ctx) return false;
    return this.playBuffer(`voice:${slug}`, this.annBus);
  }

  /** True once a recorded version of this line has loaded. */
  hasLine(slug: VoiceSlug): boolean {
    return this.files.has(`voice:${slug}`);
  }

  /** Announcer: recorded line if provided, else device speech + synth stinger. */
  announce(key: AnnouncerKey): void {
    if (!this.ctx) return;
    if (this.playBuffer(key, this.annBus) || this.line(ANNOUNCER_SLUG[key])) return;
    const b = this.annBus;
    const big = key === 'MASSACRE!' || key === 'ARCHMAGE UNLEASHED!' || key === 'BOSS INCOMING!' || key === 'THE KING HAS FALLEN!' || key.includes('COMBO');
    const base = big ? 110 : 220;
    [0, 7, 12].forEach((s, i) => this.tone('sawtooth', midi(45 + s) * (base / 110), midi(45 + s) * (base / 110), big ? 0.45 : 0.22, 0.06, b, i * 0.03));
    if (this.voiceAnnouncer && 'speechSynthesis' in window && this.volumes.announcer > 0.01) {
      try {
        const u = new SpeechSynthesisUtterance(key.replace('!', ''));
        u.pitch = 0.4;
        u.rate = 1.05;
        u.volume = Math.min(1, this.volumes.announcer);
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      } catch {
        /* speech unavailable */
      }
    }
  }

  // ───────── music sequencer ─────────
  playMusic(track: MusicTrack): void {
    this.wantTrack = track;
    if (!this.ctx) return;
    if (track === this.track) {
      // Same track: make sure a stream that was blocked before the first tap is actually playing.
      const cur = this.streams.get(track);
      if (cur && !cur.failed && cur.el.paused) void cur.el.play().catch(() => {});
      return;
    }
    this.track = track;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    // Fade out every other stream (they keep their place, so battle resumes where it left off).
    const now = this.ctx.currentTime;
    for (const [k, s] of this.streams) {
      if (k === track) continue;
      s.gain.gain.cancelScheduledValues(now);
      s.gain.gain.setTargetAtTime(0, now, 0.25);
      window.setTimeout(() => {
        if (this.track !== k) s.el.pause();
      }, 1400);
    }
    if (track === 'none') return;
    if (this.playStream(track)) return;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  /** For tests: which track is wanted and which streams are actually playing. */
  musicState(): { track: MusicTrack; playing: string[] } {
    return { track: this.track, playing: [...this.streams].filter(([, s]) => !s.el.paused && !s.failed).map(([k]) => k) };
  }

  /** Start (or fade back in) a streamed track. Returns false if it has no file or failed to load. */
  private playStream(track: MusicTrack): boolean {
    const src = MUSIC_FILES[track];
    if (!src || !this.ctx) return false;
    let s = this.streams.get(track);
    if (!s) {
      const el = new Audio(src);
      el.loop = true;
      el.preload = 'auto';
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      this.ctx.createMediaElementSource(el).connect(gain).connect(this.streamBus);
      s = { el, gain, failed: false };
      const rec = s;
      el.addEventListener('error', () => {
        rec.failed = true;
        // Fall back to the synth if this track is still wanted.
        if (this.track === track) {
          this.track = 'none';
          this.playMusic(track);
        }
      });
      this.streams.set(track, s);
    }
    if (s.failed) return false;
    const now = this.ctx.currentTime;
    s.gain.gain.cancelScheduledValues(now);
    s.gain.gain.setTargetAtTime(1, now, 0.3);
    void s.el.play().catch(() => {
      /* blocked until the first tap; unlock() calls playMusic again */
    });
    return true;
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || this.track === 'none') return;
    const bpm = this.track === 'boss' ? 168 : this.track === 'battle' ? 148 : 84;
    const stepDur = 60 / bpm / 4;
    while (this.nextTime < ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime, stepDur);
      this.nextTime += stepDur;
      this.step = (this.step + 1) % 64;
    }
  }

  private note(type: OscillatorType, freq: number, t: number, dur: number, vol: number, dest: AudioNode, detune = 0) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private drum(kind: 'kick' | 'snare' | 'hat', t: number, vol: number) {
    const ctx = this.ctx!;
    if (kind === 'kick') {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g).connect(this.musicBus);
      o.start(t);
      o.stop(t + 0.18);
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = kind === 'hat' ? 'highpass' : 'bandpass';
    f.frequency.value = kind === 'hat' ? 7000 : 1800;
    const g = ctx.createGain();
    const len = kind === 'hat' ? 0.035 : 0.14;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(this.musicBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + len + 0.02);
  }

  private playStep(step: number, t: number, sd: number) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    if (this.track === 'menu') {
      // D minor -> Bb -> F -> C, slow pads + bell arpeggio.
      const roots = [50, 46, 53, 48];
      const minor = [true, false, false, false];
      const r = roots[bar];
      const third = minor[bar] ? 3 : 4;
      if (s === 0) {
        for (const iv of [0, third, 7, 12]) this.note('sawtooth', midi(r + iv - 12), t, sd * 15, 0.025, this.musicBus, (Math.random() - 0.5) * 12);
        this.note('triangle', midi(r - 24), t, sd * 15, 0.08, this.musicBus);
      }
      if (s % 2 === 0) {
        const arp = [0, third, 7, 12, 7, third, 12, 15];
        this.note('triangle', midi(r + 12 + arp[(s / 2) % 8]), t, sd * 1.6, 0.03, this.musicBus);
      }
      return;
    }
    const boss = this.track === 'boss';
    // Harmonic-minor riffs: Dm - Bb - C - A (battle), Dm - Eb - Dm - C# (boss).
    const roots = boss ? [38, 39, 38, 37] : [38, 34, 36, 33];
    const r = roots[bar];
    const gallop = boss ? [1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1] : [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0];
    if (gallop[s]) {
      // Palm-muted power chord through the drive.
      const vol = s % 4 === 0 ? 0.11 : 0.07;
      this.note('sawtooth', midi(r), t, sd * 0.9, vol, this.drive);
      this.note('sawtooth', midi(r + 7), t, sd * 0.9, vol * 0.8, this.drive, 6);
      this.note('square', midi(r - 12), t, sd * 0.9, 0.05, this.musicBus);
    }
    if (s % 4 === 0 || (boss && s % 2 === 0)) this.drum('kick', t, 0.5);
    if (s === 4 || s === 12) this.drum('snare', t, 0.22);
    if (s % 2 === 0) this.drum('hat', t, 0.05);
    // Lead: harmonic-minor run over the riff, louder as intensity rises.
    const leadVol = 0.018 + Math.min(0.03, this.intensity * 0.03);
    const scale = [0, 2, 3, 5, 7, 8, 11, 12];
    const pattern = boss ? [7, 6, 5, 4, 5, 6, 7, 4, 3, 2, 3, 4, 5, 4, 3, 0] : [0, 2, 4, 7, 4, 2, 4, 5, 7, 5, 4, 2, 4, 2, 1, 0];
    if (s % 2 === 0 || boss) {
      const deg = pattern[s];
      this.note('square', midi(r + 24 + scale[deg]), t, sd * 0.9, leadVol, this.musicBus);
    }
  }
}

export const audio = new AudioSystem();
