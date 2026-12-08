import EXTRAS from '../../public/assets/hd/extras.json';
/**
 * Smash TV-style gore. Every hit squirts blood in the direction it was
 * knocked; every kill bursts into chunky gibs that arc, bounce and smear, and
 * the floor keeps the stains. Element changes the mess:
 *   fire  → ash pile, scorch ring, embers      frost → ice shards, frosty stain
 *   lightning → black scorch + sparks          skeletons → bone chips, no blood
 *   imps / illusions / the Corrupted King → violet ichor
 * Pure pixels: droplets and gibs are simulated in pseudo-3D (z height) and
 * drawn to one Graphics; stains are pooled Images that fade to a floor tint.
 * Toggle with Options → BLOOD & GORE.
 */
import { BurstRow, Remains } from './bursts';
import Phaser from 'phaser';
import { ARENA } from '../config/balance';
import type { Element } from '../config/types';
import type { Enemy } from './types';
import type { World } from './world';
import GORE_META from '../../public/assets/hd/gore.json';

const GORE_INDEX: Record<string, number> = Object.fromEntries(GORE_META.names.map((n: string, i: number) => [n, i]));

/** What flies off each enemy when it bursts (names from the gore sheet). */
const PARTS: Record<string, string[]> = {
  goblin: ['goblin_head', 'green_hand', 'boot_leg', 'meat', 'dagger', 'green_guts'],
  goblin_archer: ['goblin_head', 'green_hand', 'arrows', 'boot_leg', 'meat'],
  goblin_king: ['goblin_head', 'green_torso', 'cape', 'meat', 'green_guts', 'boot_leg', 'green_hand'],
  orc: ['orc_head', 'green_torso', 'claw_arm', 'axe', 'green_guts', 'meat'],
  troll: ['orc_head', 'green_torso', 'claw_arm', 'green_lump', 'green_guts', 'meat'],
  knight: ['helmet', 'gauntlet_arm', 'breastplate', 'sword', 'lion_shield', 'meat', 'boot_leg'],
  royal_guard: ['helmet', 'gauntlet_arm', 'spear', 'shield_broken', 'breastplate', 'meat'],
  king_captain: ['helmet', 'gauntlets', 'halberd', 'lion_shield', 'breastplate', 'cape'],
  black_knight: ['helmet', 'gauntlet_arm', 'breastplate', 'sword', 'shield_broken', 'meat', 'cape'],
  royal_archer: ['arrows', 'crossbow', 'boot_leg', 'meat', 'cape'],
  assassin: ['dagger', 'cape', 'meat', 'boot_leg'],
  witch: ['cape', 'meat', 'boot_leg', 'green_hand'],
  grand_witch: ['cape', 'meat', 'skull', 'boot_leg', 'banner'],
  necromancer: ['skull', 'cape', 'ribs', 'meat'],
  skeleton: ['skull', 'ribs', 'bones', 'ribcage', 'bone_shards'],
  bone_pile: ['skull', 'bones', 'bone_shards'],
  imp: ['claw_arm', 'meat'],
  dragon: ['meat', 'meat', 'claw_arm', 'ribcage', 'bones'],
  ancient_dragon: ['meat', 'claw_arm', 'ribcage', 'skull_big', 'bones', 'meat'],
  mad_king: ['helmet', 'breastplate', 'cape', 'banner', 'sword', 'meat', 'skull_big'],
  cow: ['meat', 'bones', 'meat_pool'],
};
const BLOOD_DECALS = ['splat_s', 'pool_m', 'pool_l', 'splat2', 'pool_dark'];
const SPURTS = ['spurt', 'spurt2'];

interface Part {
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  bounces: number;
  landed: boolean;
  t: number;
  scale: number;
}

interface Fountain {
  x: number;
  y: number;
  t: number;
  dx: number;
  dy: number;
}

const W = ARENA.width;
const H = ARENA.height;

type Fluid = 'blood' | 'ichor' | 'bone' | 'none';

interface Bit {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: number;
  /** Gibs bounce once and smear; droplets just land. */
  gib: boolean;
  bounced: boolean;
  fluid: Fluid;
  trailT: number;
}

interface Decal {
  img: Phaser.GameObjects.Image;
  t: number;
  base: number;
}

const FLUID_COLORS: Record<Exclude<Fluid, 'none'>, number[]> = {
  blood: [0xb0141e, 0x8a0e18, 0xd8262a, 0x6a0810],
  ichor: [0x7a1aa0, 0x5a0e7a, 0xa040d0, 0x3a0850],
  bone: [0xece4cc, 0xc8bea4, 0xa89c80],
};

const FLUID_OF: Record<string, Fluid> = {
  skeleton: 'bone', bone_pile: 'bone', imp: 'ichor', illusion: 'none',
};

/** Painted death bursts by monster: green goblinoids, shadowy casters, armour left behind by knights. */
const SLIME_DEATH = new Set(['goblin', 'goblin_archer', 'orc', 'troll', 'goblin_king']);
const DARK_DEATH = new Set(['imp', 'witch', 'grand_witch', 'necromancer', 'assassin', 'illusion']);
const ARMORED = new Set(['knight', 'royal_guard', 'king_captain', 'black_knight']);

const GIB_INDEX = Object.fromEntries(EXTRAS.gibs.names.map((n, i) => [n, i])) as Record<string, number>;
const HEAD_GIBS = ['tentacle', 'tentacles', 'eyeball', 'eyeballs', 'brain_half', 'tentacle_b'];
const BROOD: Record<string, { parts: string[]; pools: string[]; burst: BurstRow }> = {
  head: { parts: HEAD_GIBS, pools: ['splat_purple', 'pool_purple', 'drip_pink'], burst: BurstRow.Dark },
  brain: { parts: ['brain', 'brain_half', 'brain_burst', 'tentacles', 'eyeballs', 'octo'], pools: ['pool_violet', 'splat_violet'], burst: BurstRow.Dark },
  larva: { parts: ['larva_burst', 'larva_split', 'larva_tail', 'larva_shell', 'larva_rot', 'grubs'], pools: ['pool_green', 'pool_green2', 'splat_green'], burst: BurstRow.Slime },
  xeno: { parts: ['xeno_tail', 'xeno_leg', 'xeno_claw', 'xeno_arm', 'xeno_hand', 'xeno_plate', 'xeno_shards'], pools: ['splat_green', 'smear_green'], burst: BurstRow.Slime },
  crab: { parts: ['crab_shell', 'crab_claw', 'crab_cracked', 'crab_legs', 'crab_pincer', 'crab_spiky', 'spike_leg'], pools: ['splat_violet', 'pool_violet'], burst: BurstRow.Dark },
  fly: { parts: ['eyeball', 'skin', 'tentacle'], pools: ['spray_purple', 'splat_purple'], burst: BurstRow.Dark },
  king: { parts: ['brain_burst', 'tentacles', 'octo', 'eyeballs', 'brain_half', 'skull_split', 'gore_pile'], pools: ['pool_purple', 'guts2'], burst: BurstRow.Dark },
};
/** Which flayer skins break into which gibs. */
const FLAYER_GIBS: Record<string, (typeof BROOD)[string]> = {
  brainling: BROOD.brain, brain: BROOD.brain, larva: BROOD.larva, xeno: BROOD.xeno, grey_gunner: BROOD.xeno,
  ufo: BROOD.fly, drone: BROOD.fly, orb_drone: BROOD.fly,
  crab_brute: BROOD.crab, void_scorpion: BROOD.crab, void_fly: BROOD.fly, flayer_king: BROOD.king, xeno_queen: BROOD.xeno, elder_brain: BROOD.brain, brain_spider: BROOD.crab, mothership: BROOD.king,
  fk_sword: BROOD.head, fk_mace: BROOD.head, fk_halberd: BROOD.head, fk_greatsword: BROOD.head,
  fk2_sword: BROOD.head, fk2_mace: BROOD.head, fk2_halberd: BROOD.head, fk2_greatsword: BROOD.head,
  fl_hunter: BROOD.head, fl_crossbow: BROOD.head, fl_ranger: BROOD.head, fl_archer_elite: BROOD.head,
  fl_acolyte: BROOD.head, fl_pyromancer: BROOD.head, fl_lich: BROOD.head, fl_elder: BROOD.brain,
};

const MAX_BITS = 800;
const MAX_SPLATS = 220;
const MAX_DROPS = 360;
const MAX_PARTS = 140;

export class GoreSystem {
  enabled = true;
  private bits: Bit[] = [];
  private gfx: Phaser.GameObjects.Graphics;
  private splats: Decal[] = [];
  private drops: Decal[] = [];
  private parts: Part[] = [];
  private fountains: Fountain[] = [];
  private hd = false;

  constructor(private w: World) {
    this.gfx = w.phaser.add.graphics().setDepth(4000);
    GoreSystem.makeTextures(w.phaser);
    this.hd = w.phaser.textures.exists('gore_hd');
  }

  // ───────── public hooks ─────────
  /** A hit landed: squirt a little in the knock direction. */
  hit(e: Enemy, dx: number, dy: number, amount: number): void {
    if (!this.enabled) return;
    const fluid = this.fluid(e);
    if (fluid === 'none') return;
    const n = Math.min(9, 2 + Math.floor(amount / 10));
    this.spray(e.x, e.y - e.radius * 0.8, dx, dy, n, fluid, 70, 0.7);
  }

  /** The wizard takes a hit. */
  playerHit(x: number, y: number, fromX: number, fromY: number, dmg: number): void {
    if (!this.enabled) return;
    const n = Math.min(16, 4 + Math.floor(dmg / 3));
    this.spray(x, y - 10, x - fromX, y - fromY, n, 'blood', 60, 0.8);
  }

  /** A kill: Smash TV burst. */
  kill(e: Enemy, element: Element | null, overkill = false): void {
    if (!this.enabled) return;
    this.paintedDeath(e, element, overkill);
    const fluid = this.fluid(e);
    const p = this.w.player;
    let dx = e.x - p.x;
    let dy = e.y - p.y;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    const big = e.def.boss ? 4 : e.champion ? 2.2 : e.elite ? 1.6 : 1;
    const size = Math.max(0.7, (e.radius / 7) * big);
    const cx = e.x;
    const cy = e.y - e.radius * 0.6;

    if (element === 'fire' || e.burnT > 0) {
      // Burnt to a crisp: ash pile + scorch ring + embers, a little blood.
      this.decal('scorch', e.x, e.y, size * 1.1, 0.75, true);
      this.decal('ash', e.x, e.y - 1, size, 0.95, true);
      for (let i = 0; i < 10 * size; i++) this.w.fx.spawn(cx + (Math.random() - 0.5) * 10, cy, (Math.random() - 0.5) * 20, -30 - Math.random() * 40, Math.random() < 0.5 ? 0xff8a1c : 0x5a5050, 0.8 + Math.random() * 0.6, 1, 1, -10);
      if (fluid !== 'none') this.spray(cx, cy, dx, dy, Math.round(3 * size), fluid, 60, 0.6);
      return;
    }
    if (element === 'frost' || e.frozenT > 0) {
      // Shattered: ice shards fly, a frosty pink stain.
      for (let i = 0; i < 14 * size; i++) this.bit(cx, cy, dx, dy, 110, 2, Math.random() < 0.6 ? 0xc8f4ff : 0x6ad8ff, true, 'none');
      this.decal('ice', e.x, e.y, size, 0.8, false);
      if (fluid === 'blood') this.decal('splat', e.x + dx * 4, e.y + dy * 3, size * 0.7, 0.6, false, 0xd06a80);
      return;
    }
    if (element === 'lightning') {
      this.decal('scorch', e.x, e.y, size, 0.8, true);
      for (let i = 0; i < 8; i++) this.w.fx.spawn(cx, cy, (Math.random() - 0.5) * 160, (Math.random() - 0.5) * 120, 0xfff2a0, 0.25, 1, 4);
    }
    if (fluid === 'none') {
      this.w.fx.burst(cx, cy, 0xd8b0ff, 12, 70, 0.4);
      return;
    }
    if (fluid === 'bone') {
      for (let i = 0; i < 9 * size; i++) this.bit(cx, cy, dx, dy, 90, 2, FLUID_COLORS.bone[i % 3], true, 'bone');
      this.decal('dust', e.x, e.y, size, 0.7, false);
      return;
    }
    // The full Smash TV: big splat, body parts, gibs, a fountain of blood.
    this.w.sfx('splat', overkill ? 0.85 : 1);
    const cols = FLUID_COLORS[fluid];
    const mult = overkill ? 1.6 : 1;
    if (this.hd && fluid === 'blood') {
      this.hdDecal(this.pick(BLOOD_DECALS), e.x + dx * 3, e.y + dy * 2, size * (overkill ? 1.25 : 1));
      this.hdDecal(this.pick(SPURTS), e.x + dx * 10, e.y + dy * 6, size * 0.9, Math.atan2(dy, dx) - 0.6);
    } else this.decal('splat', e.x + dx * 3, e.y + dy * 2, size * (overkill ? 1.4 : 1.1), 0.95, false, cols[0]);
    const gibs = Math.round(8 * size * mult);
    for (let i = 0; i < gibs; i++) this.bit(cx, cy, dx, dy, overkill ? 170 : 130, Math.random() < 0.35 ? 3 : 2, i % 5 === 0 ? 0xe8d0c0 : cols[i % 2 ? 1 : 3], true, fluid);
    this.spray(cx, cy, dx, dy, Math.round(20 * size * mult), fluid, overkill ? 170 : 125, 1.1);
    // Severed heads and limbs.
    const set = PARTS[e.def.id];
    if (this.hd && set) {
      const n = e.def.boss ? 9 : Math.min(set.length, (overkill ? 3 : 1) + (e.elite || e.champion ? 1 : 0) + (Math.random() < 0.5 ? 1 : 0));
      for (let i = 0; i < n; i++) this.part(set[(i + Math.floor(Math.random() * set.length)) % set.length], cx, cy, dx, dy, overkill ? 1.3 : 1);
    }
    // Arterial fountain: keeps spurting for a moment after the kill.
    if (overkill || e.elite || e.champion || e.def.boss) this.fountains.push({ x: cx, y: cy + 2, t: e.def.boss ? 2.2 : 0.7, dx, dy });
    if (e.def.boss) {
      for (let k = 0; k < 8; k++) {
        const x = e.x + (Math.random() - 0.5) * 70;
        const y = e.y + (Math.random() - 0.5) * 36;
        if (this.hd) this.hdDecal(this.pick(BLOOD_DECALS), x, y, 1.4 + Math.random());
        else this.decal('splat', x, y, 1.2 + Math.random(), 0.9, false, cols[k % cols.length]);
      }
    }
  }

  private pick<T>(arr: T[]): T {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  /** Painted death burst by monster type, and what's left on the floor. */
  private paintedDeath(e: Enemy, element: Element | null, overkill: boolean) {
    const c = this.w.comic;
    const id = e.def.id;
    const size = (e.def.boss ? 3 : e.champion ? 1.8 : e.elite ? 1.4 : 1) * Math.max(0.8, e.radius / 7) * (overkill ? 1.2 : 1);
    const cy = e.y - e.radius * 0.7;
    if (element === 'frost' || e.frozenT > 0) return; // ice shatter has its own look
    if (this.flayerDeath(e, size, overkill)) return;
    if (element === 'fire' || e.burnT > 0) {
      c.burst(BurstRow.Meat, e.x, cy, size);
      c.remain(Remains.Ash, e.x, e.y, size);
      return;
    }
    if (id === 'dragon' || id === 'ancient_dragon' || e.def.boss) {
      c.burst(BurstRow.Meat, e.x, cy, size);
      c.remain(Math.random() < 0.5 ? Remains.Gore : Remains.Ribs, e.x, e.y, size);
      return;
    }
    if (id === 'skeleton') {
      c.burst(BurstRow.Bones, e.x, cy, size);
      if (Math.random() < 0.5) c.remain(Remains.BonePile, e.x, e.y, size * 0.9);
      return;
    }
    if (DARK_DEATH.has(id) || (id === 'mad_king' && e.phase === 3)) {
      c.burst(BurstRow.Dark, e.x, cy, size);
      return;
    }
    if (SLIME_DEATH.has(id)) {
      c.burst(BurstRow.Slime, e.x, cy, size);
      if (overkill && Math.random() < 0.5) c.remain(Remains.Ribs, e.x, e.y, size * 0.8);
      return;
    }
    c.burst(BurstRow.Blood, e.x, cy, size);
    if (ARMORED.has(id)) c.remain(Remains.Armor, e.x, e.y, size);
    else if (overkill || Math.random() < 0.35) c.remain(Math.random() < 0.5 ? Remains.Meat : Remains.Gore, e.x, e.y, size * 0.85);
  }

  /** The flayer brood comes apart in tentacles, eyeballs, larva husks, xeno limbs and crab shell, on a pool of ichor. */
  private flayerDeath(e: Enemy, size: number, overkill: boolean): boolean {
    const set = FLAYER_GIBS[e.skin];
    if (!set || !this.w.phaser.textures.exists('hdgibs')) return false;
    const p = this.w.player;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const n = Math.min(set.parts.length, Math.round((overkill ? 4 : 2.5) * Math.min(2.2, size)));
    for (let i = 0; i < n; i++) {
      const name = set.parts[Math.floor(Math.random() * set.parts.length)];
      this.part(name, e.x, e.y - e.radius * 0.7, dx, dy, overkill ? 1.3 : 1, 'hdgibs', GIB_INDEX[name]);
    }
    const pool = set.pools[Math.floor(Math.random() * set.pools.length)];
    const img = this.recycle(this.splats, MAX_SPLATS, 'hdgibs');
    img.setFrame(GIB_INDEX[pool]).setPosition(Math.round(e.x), Math.round(e.y)).setScale(0.3 * Math.min(2.4, size)).setAlpha(0.95).setVisible(true).setFlipX(Math.random() < 0.5);
    this.splats[this.splats.length - 1].base = 0.95;
    this.w.comic.burst(set.burst, e.x, e.y - e.radius * 0.7, size);
    if (e.skin.startsWith('fk')) this.w.comic.remain(Remains.Armor, e.x, e.y, size);
    this.w.sfx('splat', 1.15);
    return true;
  }

  /** A hi-res floor decal from the gore sheet (blood pools, spurts). */
  private hdDecal(name: string, x: number, y: number, scale: number, rot = (Math.random() - 0.5) * 0.5) {
    const img = this.recycle(this.splats, MAX_SPLATS, 'gore_hd');
    img.setFrame(GORE_INDEX[name] ?? 0).setPosition(Math.round(x), Math.round(y)).setScale(0.25 * scale).setAlpha(0.95).setVisible(true).setRotation(rot).clearTint().setFlipX(Math.random() < 0.5);
    this.splats[this.splats.length - 1].base = 0.95;
  }

  /** A severed body part / dropped weapon that flies, spins, bounces and stays on the floor. */
  private part(name: string, x: number, y: number, dx: number, dy: number, power = 1, tex = 'gore_hd', frame?: number) {
    let p: Part;
    if (this.parts.length >= MAX_PARTS) {
      p = this.parts.shift()!;
    } else {
      p = { img: this.w.phaser.add.image(0, 0, 'gore_hd', 0), x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, bounces: 0, landed: false, t: 0, scale: 0.25 };
    }
    const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.8;
    const sp = (70 + Math.random() * 90) * power;
    Object.assign(p, { x, y, z: 8 + Math.random() * 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: 90 + Math.random() * 90 * power, spin: (Math.random() - 0.5) * 22, bounces: 0, landed: false, t: 0, scale: 0.25 * (0.85 + Math.random() * 0.3) });
    p.img.setTexture(tex, frame ?? GORE_INDEX[name] ?? 0).setVisible(true).setAlpha(1).setScale(p.scale).setRotation(0).clearTint();
    this.parts.push(p);
  }

  /** Livestock trampled / roasted. */
  animal(x: number, y: number, roasted: boolean): void {
    if (!this.enabled) return;
    if (roasted) {
      this.decal('scorch', x, y, 0.8, 0.7, true);
      this.decal('ash', x, y, 0.6, 0.9, true);
      return;
    }
    if (this.hd) this.hdDecal(this.pick(BLOOD_DECALS), x, y, 0.8);
    else this.decal('splat', x, y, 0.8, 0.9, false, FLUID_COLORS.blood[0]);
    this.spray(x, y - 4, 0, -1, 14, 'blood', 100, 1);
    if (this.hd) this.part('meat', x, y - 4, 0, -1, 0.8);
    for (let i = 0; i < 6; i++) this.bit(x, y - 5, 0, -1, 70, 2, 0xffffff, true, 'none');
  }

  stats(): { bits: number; splats: number; drops: number; parts: number } {
    return { bits: this.bits.length, splats: this.splats.length, drops: this.drops.length, parts: this.parts.length };
  }

  /** New arena: scrub the floor. */
  clear(): void {
    for (const d of [...this.splats, ...this.drops]) d.img.destroy();
    this.splats = [];
    this.drops = [];
    this.bits = [];
    for (const p of this.parts) p.img.destroy();
    this.parts = [];
    this.fountains = [];
    this.gfx.clear();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.clear();
      this.w.comic.clear();
    }
  }

  // ───────── sim ─────────
  private fluid(e: Enemy): Fluid {
    if (e.def.id === 'mad_king' && e.phase === 3) return 'ichor';
    return FLUID_OF[e.def.id] ?? 'blood';
  }

  private spray(x: number, y: number, dx: number, dy: number, n: number, fluid: Fluid, speed: number, spread: number) {
    if (fluid === 'none') return;
    const l = Math.hypot(dx, dy) || 1;
    const cols = FLUID_COLORS[fluid];
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(dy / l, dx / l) + (Math.random() - 0.5) * 2 * spread;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.push({ x, y, z: 4 + Math.random() * 6, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: 30 + Math.random() * 70, size: 1, color: cols[i % cols.length], gib: false, bounced: false, fluid, trailT: 0 });
    }
  }

  private bit(x: number, y: number, dx: number, dy: number, speed: number, size: number, color: number, gib: boolean, fluid: Fluid) {
    const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 2.4;
    const s = speed * (0.4 + Math.random() * 0.9);
    this.push({ x, y, z: 6 + Math.random() * 6, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: 50 + Math.random() * 90, size, color, gib, bounced: false, fluid, trailT: 0 });
  }

  private push(b: Bit) {
    if (this.bits.length >= MAX_BITS) this.bits.shift();
    this.bits.push(b);
  }

  update(dt: number): void {
    const g = this.gfx;
    g.clear();
    const keep: Bit[] = [];
    for (const b of this.bits) {
      b.vz -= 380 * dt;
      b.z += b.vz * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < 4 || b.x > W - 4 || b.y < 6 || b.y > H - 2) {
        b.vx = -b.vx * 0.4;
        b.vy = -b.vy * 0.4;
        b.x = Phaser.Math.Clamp(b.x, 4, W - 4);
        b.y = Phaser.Math.Clamp(b.y, 6, H - 2);
      }
      // Gibs leave a smear while they fly low.
      if (b.gib && b.fluid !== 'none' && b.fluid !== 'bone' && b.z < 8) {
        b.trailT -= dt;
        if (b.trailT <= 0) {
          b.trailT = 0.03;
          this.drop(b.x, b.y, b.color, 1);
        }
      }
      if (b.z <= 0) {
        if (b.gib && !b.bounced) {
          b.bounced = true;
          b.z = 0;
          b.vz = -b.vz * 0.35;
          b.vx *= 0.5;
          b.vy *= 0.5;
          if (b.fluid === 'blood' || b.fluid === 'ichor') this.drop(b.x, b.y, b.color, 2);
        } else {
          if (b.fluid === 'blood' || b.fluid === 'ichor') this.drop(b.x, b.y, b.color, b.size + (b.gib ? 1 : 0));
          else if (b.gib && b.fluid === 'bone') this.drop(b.x, b.y, b.color, 1);
          continue;
        }
      }
      keep.push(b);
      g.fillStyle(b.color, 1);
      g.fillRect(Math.round(b.x), Math.round(b.y - b.z), b.size, b.size);
      if (b.gib && b.size >= 2) {
        g.fillStyle(0x000000, 0.35);
        g.fillRect(Math.round(b.x), Math.round(b.y), b.size, 1);
      }
    }
    this.bits = keep;
    for (const f of this.fountains) {
      f.t -= dt;
      if (Math.random() < dt * 30) this.spray(f.x, f.y, f.dx * 0.3, -1, 2, 'blood', 70, 0.5);
    }
    this.fountains = this.fountains.filter((f) => f.t > 0);
    for (const p of this.parts) {
      if (p.landed) {
        p.t += dt;
        if (p.t > 40) p.img.setAlpha(Math.max(0.5, 1 - (p.t - 40) / 30));
        continue;
      }
      p.vz -= 420 * dt;
      p.z += p.vz * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < 6 || p.x > W - 6) p.vx = -p.vx * 0.5;
      if (p.y < 8 || p.y > H - 2) p.vy = -p.vy * 0.5;
      p.x = Phaser.Math.Clamp(p.x, 6, W - 6);
      p.y = Phaser.Math.Clamp(p.y, 8, H - 2);
      p.img.rotation += p.spin * dt;
      if (Math.random() < dt * 25) this.drop(p.x, p.y, FLUID_COLORS.blood[1], 1);
      if (p.z <= 0) {
        p.z = 0;
        if (p.bounces < 1 && p.vz < -40) {
          p.bounces++;
          p.vz = -p.vz * 0.35;
          p.vx *= 0.5;
          p.vy *= 0.5;
          p.spin *= 0.4;
          this.drop(p.x, p.y, FLUID_COLORS.blood[0], 2);
        } else {
          p.landed = true;
          p.img.setDepth(-94);
          this.drop(p.x, p.y + 1, FLUID_COLORS.blood[3], 3);
        }
      }
      p.img.setPosition(Math.round(p.x), Math.round(p.y - p.z)).setDepth(p.landed ? -94 : p.y + 300);
    }
    // Fresh stains are glossy; they dry to a darker floor tint.
    for (const list of [this.splats, this.drops]) {
      for (const d of list) {
        if (d.t >= 30) continue;
        d.t += dt;
        d.img.setAlpha(d.base * (1 - Math.min(1, d.t / 30) * 0.45));
      }
    }
  }

  private drop(x: number, y: number, color: number, size: number) {
    const img = this.recycle(this.drops, MAX_DROPS, 'g_drop');
    img.setPosition(Math.round(x), Math.round(y)).setTint(color).setScale(size, Math.max(1, size * 0.7)).setAlpha(0.9).setVisible(true);
    this.drops[this.drops.length - 1].base = 0.9;
  }

  private decal(kind: 'splat' | 'ash' | 'scorch' | 'ice' | 'dust', x: number, y: number, scale: number, alpha: number, tintless: boolean, tint = 0xffffff) {
    const variant = Math.floor(Math.random() * 4);
    const img = this.recycle(this.splats, MAX_SPLATS, `g_${kind}${variant}`);
    img.setPosition(Math.round(x), Math.round(y)).setScale(scale).setAlpha(alpha).setVisible(true).setFlipX(Math.random() < 0.5).setRotation(kind === 'splat' ? (Math.random() - 0.5) * 0.6 : 0);
    if (tintless || kind !== 'splat') img.clearTint();
    else img.setTint(tint);
    if (kind === 'ash') img.setDepth(y - 2);
    else img.setDepth(-95 + (kind === 'scorch' ? 0 : 0.5));
    this.splats[this.splats.length - 1].base = alpha;
  }

  private recycle(list: Decal[], max: number, key: string): Phaser.GameObjects.Image {
    let d: Decal;
    if (list.length >= max) {
      d = list.shift()!;
      d.img.setTexture(key);
    } else {
      d = { img: this.w.phaser.add.image(0, 0, key).setDepth(-95), t: 0, base: 1 };
    }
    d.t = 0;
    d.img.setDepth(-95).setRotation(0).setFlipX(false);
    list.push(d);
    return d.img;
  }

  // ───────── procedural decal textures ─────────
  static makeTextures(scene: Phaser.Scene): void {
    if (scene.textures.exists('g_drop')) return;
    const make = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d')!);
      scene.textures.addCanvas(key, c);
    };
    const px = (ctx: CanvasRenderingContext2D, x: number, y: number, col: string, s = 1) => {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x), Math.round(y), s, s);
    };
    const blob = (ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, cols: string[], seed: number) => {
      let r = seed;
      const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
      for (let y = -ry; y <= ry; y++) {
        for (let x = -rx; x <= rx; x++) {
          const d = (x / rx) ** 2 + (y / ry) ** 2;
          if (d < 0.55 + rnd() * 0.5) px(ctx, cx + x, cy + y, cols[d < 0.3 ? 0 : d < 0.7 ? 1 : 2]);
        }
      }
      // Splatter droplets and streaks out from the middle.
      for (let i = 0; i < 14; i++) {
        const a = rnd() * Math.PI * 2;
        const len = 0.9 + rnd() * 0.9;
        for (let s = 0; s < 3; s++) px(ctx, cx + Math.cos(a) * rx * (len + s * 0.15), cy + Math.sin(a) * ry * (len + s * 0.15), cols[1 + (s > 0 ? 1 : 0)]);
      }
    };
    make('g_drop', 1, 1, (ctx) => px(ctx, 0, 0, '#ffffff'));
    for (let v = 0; v < 4; v++) {
      // White-ish splat, tinted per fluid at runtime (shades survive the tint).
      make(`g_splat${v}`, 24, 14, (ctx) => blob(ctx, 12, 7, 6 + (v % 2), 3 + (v >> 1), ['#ffffff', '#d0d0d0', '#a0a0a0'], 17 + v * 31));
      make(`g_ash${v}`, 12, 7, (ctx) => {
        blob(ctx, 6, 4, 4, 2, ['#3a3434', '#5a5252', '#2a2424'], 7 + v * 13);
        px(ctx, 5, 2, '#7a7070');
        px(ctx, 6 + (v % 2), 3, '#ff6a1c');
      });
      make(`g_scorch${v}`, 26, 14, (ctx) => {
        ctx.globalAlpha = 0.65;
        blob(ctx, 13, 7, 9, 4, ['#100808', '#1a1010', '#241818'], 3 + v * 11);
      });
      make(`g_ice${v}`, 20, 12, (ctx) => {
        blob(ctx, 10, 6, 5, 3, ['#c8f4ff', '#8ae0ff', '#5ab0e0'], 23 + v * 7);
        for (let i = 0; i < 4; i++) px(ctx, 4 + i * 4, 2 + ((i + v) % 3) * 3, '#ffffff', 2);
      });
      make(`g_dust${v}`, 18, 10, (ctx) => blob(ctx, 9, 5, 5, 2, ['#c8bea4', '#a89c80', '#8a8070'], 29 + v * 5));
    }
  }
}
