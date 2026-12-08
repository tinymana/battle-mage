/**
 * Arena layouts (hazard placement) and procedural painters for the Phase 2
 * battlefields. The painter and the HazardSystem read the same seeded layout,
 * so the pools you see are exactly where they hurt.
 */
import { ARENA, ENTRANCES } from '../config/balance';
import type { ArenaKey } from '../config/waves';
import { Rng } from '../core/rng';
import { paintGoblinForest } from './arena';
import { makeCanvas } from './pixel';

const W = ARENA.width;
const H = ARENA.height;
const WALL = ARENA.wall;
const WX = ARENA.wallX;
const WT = ARENA.wallTop;
const WB = ARENA.wallBottom;

export interface Pool {
  x: number;
  y: number;
  rx: number;
  ry: number;
  kind: 'poison' | 'lava';
}

export interface ArenaLayout {
  pools: Pool[];
  runes: { x: number; y: number }[];
  /** Painted destructible props (breakable decor that drops loot), near the walls. */
  props: { x: number; y: number; kind: string }[];
  barrels: { x: number; y: number }[];
  rocks: boolean;
}

export const ARENA_NAMES: Record<ArenaKey, string> = {
  goblin_forest: 'Goblin Forest',
  royal_courtyard: 'Royal Courtyard',
  haunted_graveyard: 'Haunted Graveyard',
  dragons_lair: "Dragon's Lair",
  kings_throne_room: "King's Throne Room",
  eternal_void: 'Eternal Void',
};

function clearOfCenterAndGates(x: number, y: number, pad: number): boolean {
  if (Math.hypot(x - W / 2, (y - H / 2) * 1.4) < 80 + pad) return false;
  for (const [gx, gy] of ENTRANCES.gates) if (Math.hypot(x - gx * W, y - gy * H) < 50 + pad) return false;
  return true;
}

/** Which painted props furnish each arena (keys from scripts/import_art.py PROPS). */
const PROP_SETS: Record<ArenaKey, string[]> = {
  goblin_forest: ['crates', 'mushrooms', 'barrel', 'thorns', 'boulder', 'web_egg', 'water_barrel', 'mushrooms'],
  royal_courtyard: ['amphora', 'statue', 'vase', 'table', 'rack', 'chair', 'crates', 'candelabra'],
  haunted_graveyard: ['sarcophagus', 'web_egg', 'jar', 'pillar', 'cage', 'amphora', 'thorns', 'fountain'],
  dragons_lair: ['boulder', 'chest', 'brazier', 'jar', 'cage', 'amphora', 'boulder', 'chest'],
  kings_throne_room: ['statue', 'pillar', 'candelabra', 'altar', 'chest', 'vase', 'rack', 'statue'],
  eternal_void: ['pillar', 'web_egg', 'statue', 'altar', 'boulder', 'web_egg', 'pillar', 'altar'],
};

export function arenaLayout(key: ArenaKey): ArenaLayout {
  const rng = new Rng(`layout-${key}`);
  const out: ArenaLayout = { pools: [], runes: [], barrels: [], rocks: false, props: [] };
  const place = (n: number, pad: number, fn: (x: number, y: number) => void) => {
    let placed = 0;
    for (let t = 0; t < 200 && placed < n; t++) {
      const x = rng.range(WX + 24 + pad, W - WX - 24 - pad);
      const y = rng.range(WT + 22 + pad * 0.6, H - WB - 16 - pad * 0.6);
      if (!clearOfCenterAndGates(x, y, pad)) continue;
      if (out.pools.some((p) => Math.hypot(p.x - x, p.y - y) < p.rx + pad + 20)) continue;
      if (out.runes.some((p) => Math.hypot(p.x - x, p.y - y) < 40)) continue;
      fn(x, y);
      placed++;
    }
  };
  if (key === 'royal_courtyard') {
    place(4, 10, (x, y) => out.runes.push({ x, y }));
    place(6, 4, (x, y) => out.barrels.push({ x, y }));
  } else if (key === 'haunted_graveyard') {
    place(3, 30, (x, y) => out.pools.push({ x, y, rx: rng.range(24, 32), ry: rng.range(12, 16), kind: 'poison' }));
    place(3, 4, (x, y) => out.barrels.push({ x, y }));
  } else if (key === 'dragons_lair') {
    place(3, 30, (x, y) => out.pools.push({ x, y, rx: rng.range(24, 34), ry: rng.range(12, 17), kind: 'lava' }));
    out.rocks = true;
  } else if (key === 'eternal_void') {
    place(3, 10, (x, y) => out.runes.push({ x, y }));
    out.rocks = true;
  } else if (key === 'kings_throne_room') {
    place(3, 10, (x, y) => out.runes.push({ x, y }));
  }
  // Destructible props hug the walls (clear of the gates and the hazards) so the middle stays a fighting floor.
  const kinds = PROP_SETS[key];
  for (let t = 0; t < 300 && out.props.length < 8; t++) {
    const side = rng.int(0, 3);
    const along = rng.range(0.06, 0.94);
    const inset = rng.range(8, 26);
    const x = side === 0 || side === 2 ? WX + 8 + along * (W - 2 * WX - 16) : side === 1 ? W - WX - inset : WX + inset;
    const y = side === 1 || side === 3 ? WT + 16 + along * (H - WT - WB - 22) : side === 0 ? WT + 10 + inset * 0.6 : H - WB - inset * 0.5;
    if (Math.abs(x - W / 2) < 40 && (side === 0 || side === 2)) continue;
    if (Math.abs(y - H / 2) < 32 && (side === 1 || side === 3)) continue;
    if (out.pools.some((p) => Math.hypot(p.x - x, p.y - y) < p.rx + 14)) continue;
    if (out.runes.some((p) => Math.hypot(p.x - x, p.y - y) < 30)) continue;
    if (out.barrels.some((p) => Math.hypot(p.x - x, p.y - y) < 18)) continue;
    if (out.props.some((p) => Math.hypot(p.x - x, p.y - y) < 30)) continue;
    out.props.push({ x, y, kind: kinds[out.props.length % kinds.length] });
  }
  return out;
}

// ───────── painting helpers ─────────
function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string) {
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, col: string) {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function noise(ctx: CanvasRenderingContext2D, rng: Rng, n: number, cols: string[], x0 = 0, y0 = 0, w = W, h = H) {
  for (let i = 0; i < n; i++) px(ctx, x0 + rng.int(0, w), y0 + rng.int(0, h), rng.int(1, 3), 1, rng.pick(cols));
}

function vignette(ctx: CanvasRenderingContext2D, tint = '20,8,40', strength = 0.55) {
  const g = ctx.createRadialGradient(W / 2, H / 2, 70, W / 2, H / 2, W * 0.62);
  g.addColorStop(0, `rgba(${tint},0)`);
  g.addColorStop(1, `rgba(${tint},${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function gateMask(x: number, y: number): boolean {
  return ENTRANCES.gates.some(([gx, gy]) => Math.abs(x - gx * W) < 26 && Math.abs(y - gy * H) < 32);
}

function sigil(ctx: CanvasRenderingContext2D, color: string, alpha: number, r = 64) {
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(1, 0.55);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.fillStyle = color;
    ctx.fillRect(Math.cos(a) * r * 0.9 - 1, Math.sin(a) * r * 0.9 - 1, 3, 3);
  }
  ctx.restore();
}

function drawPools(ctx: CanvasRenderingContext2D, rng: Rng, layout: ArenaLayout) {
  for (const p of layout.pools) {
    const lava = p.kind === 'lava';
    ellipse(ctx, p.x, p.y + 1, p.rx + 4, p.ry + 3, lava ? '#1a0a08' : '#0e1a0c');
    ellipse(ctx, p.x, p.y, p.rx + 2, p.ry + 2, lava ? '#7a1c08' : '#2a4a14');
    ellipse(ctx, p.x, p.y, p.rx, p.ry, lava ? '#ff5a10' : '#5aa020');
    ellipse(ctx, p.x - p.rx * 0.2, p.y - p.ry * 0.2, p.rx * 0.6, p.ry * 0.5, lava ? '#ffb030' : '#8ae040');
    for (let i = 0; i < 10; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(0.2, 0.85);
      px(ctx, p.x + Math.cos(a) * p.rx * r, p.y + Math.sin(a) * p.ry * r, 2, 1, lava ? '#fff0a0' : '#c8ff90');
    }
  }
}

function drawRunes(ctx: CanvasRenderingContext2D, layout: ArenaLayout, col: string) {
  for (const r of layout.runes) {
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.scale(1, 0.6);
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
      if (i === 0) ctx.moveTo(Math.cos(a) * 11, Math.sin(a) * 11);
      else ctx.lineTo(Math.cos(a) * 11, Math.sin(a) * 11);
    }
    ctx.stroke();
    ctx.restore();
  }
}

function torches(ctx: CanvasRenderingContext2D) {
  for (const [gx, gy] of ENTRANCES.gates) {
    const x = gx * W;
    const y = gy * H;
    const horiz = gy === 0 || gy === 1;
    const posts = horiz
      ? [[x - 26, y + (gy === 0 ? 6 : -14)], [x + 23, y + (gy === 0 ? 6 : -14)]]
      : [[x + (gx === 0 ? 6 : -10), y - 26], [x + (gx === 0 ? 6 : -10), y + 22]];
    for (const [a, b] of posts) {
      px(ctx, a, b, 3, 9, '#3a3040');
      px(ctx, a, b - 3, 3, 3, '#ff8a1c');
      px(ctx, a + 1, b - 4, 1, 1, '#ffd060');
    }
  }
}

// ───────── painters ─────────
function paintCourtyard(layout: ArenaLayout): HTMLCanvasElement {
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d')!;
  const rng = new Rng('paint-courtyard');
  px(ctx, 0, 0, W, H, '#2c2638');
  for (let y = 0; y < H; y += 12) {
    for (let x = (y / 12) % 2 ? -8 : 0; x < W; x += 16) {
      px(ctx, x + 1, y + 1, 14, 10, rng.pick(['#3a3448', '#3e3850', '#36304a', '#403a52']));
      px(ctx, x + 1, y + 1, 14, 1, '#4a4460');
    }
  }
  noise(ctx, rng, 900, ['#2a2436', '#4a4460', '#332d44']);
  // Red carpets from each gate to the centre.
  ctx.fillStyle = '#6a1424';
  ctx.fillRect(W / 2 - 14, 0, 28, H);
  ctx.fillRect(0, H / 2 - 12, W, 24);
  ctx.fillStyle = '#c7851c';
  for (const [x, y, w, h] of [[W / 2 - 14, 0, 2, H], [W / 2 + 12, 0, 2, H], [0, H / 2 - 12, W, 2], [0, H / 2 + 10, W, 2]]) ctx.fillRect(x, y, w, h);
  ellipse(ctx, W / 2, H / 2, 46, 26, '#5a1020');
  ellipse(ctx, W / 2, H / 2, 40, 22, '#7a1c2c');
  sigil(ctx, '#ffc83d', 0.55, 36);
  drawRunes(ctx, layout, '#ff8a9a');
  // Castle walls with crenellations and banners.
  for (let x = 0; x < W; x++) {
    if (!gateMask(x, 0)) px(ctx, x, 0, 1, WALL, (Math.floor(x / 6) % 2 ? '#1c1828' : '#241e32'));
    if (!gateMask(x, H)) px(ctx, x, H - WALL + 2, 1, WALL, (Math.floor(x / 6) % 2 ? '#1c1828' : '#241e32'));
  }
  for (let y = 0; y < H; y++) {
    if (!gateMask(0, y)) px(ctx, 0, y, WALL - 2, 1, '#201a2e');
    if (!gateMask(W, y)) px(ctx, W - WALL + 2, y, WALL, 1, '#201a2e');
  }
  for (let x = 4; x < W; x += 12) if (!gateMask(x, 0)) px(ctx, x, WALL - 3, 6, 3, '#3a3448');
  for (const bx of [60, 150, W - 150, W - 60]) {
    px(ctx, bx, 2, 10, 16, '#8a1c2c');
    px(ctx, bx + 3, 6, 4, 6, '#ffc83d');
    px(ctx, bx, 18, 3, 3, '#8a1c2c');
    px(ctx, bx + 7, 18, 3, 3, '#8a1c2c');
  }
  torches(ctx);
  vignette(ctx);
  return c;
}

function paintGraveyard(layout: ArenaLayout): HTMLCanvasElement {
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d')!;
  const rng = new Rng('paint-graveyard');
  px(ctx, 0, 0, W, H, '#1a201c');
  noise(ctx, rng, 4500, ['#1e2520', '#222a22', '#181e1a', '#262c24', '#2a2a30']);
  for (let i = 0; i < 40; i++) ellipse(ctx, rng.range(0, W), rng.range(0, H), rng.range(10, 30), rng.range(4, 10), 'rgba(160,190,200,0.035)');
  // Cracked crypt slab in the middle.
  ellipse(ctx, W / 2, H / 2, 70, 38, '#2a2a32');
  ellipse(ctx, W / 2, H / 2, 64, 34, '#33333c');
  for (let i = 0; i < 12; i++) {
    const a = rng.range(0, Math.PI * 2);
    ctx.strokeStyle = '#1a1a20';
    ctx.beginPath();
    ctx.moveTo(W / 2, H / 2);
    ctx.lineTo(W / 2 + Math.cos(a) * 60, H / 2 + Math.sin(a) * 30);
    ctx.stroke();
  }
  sigil(ctx, '#7aff8a', 0.45, 52);
  drawPools(ctx, rng, layout);
  // Tombstones along the walls.
  const stone = (x: number, y: number) => {
    px(ctx, x, y, 7, 9, '#4a4a56');
    px(ctx, x + 1, y - 1, 5, 1, '#4a4a56');
    px(ctx, x + 1, y, 5, 1, '#5e5e6a');
    px(ctx, x + 3, y + 2, 1, 4, '#2a2a32');
    px(ctx, x + 2, y + 3, 3, 1, '#2a2a32');
    px(ctx, x - 1, y + 9, 9, 2, '#14181a');
  };
  for (let x = 10; x < W - 10; x += rng.int(18, 30)) {
    if (!gateMask(x, 0)) stone(x, rng.int(3, 8));
    if (!gateMask(x, H)) stone(x, H - rng.int(13, 16));
  }
  for (let y = 26; y < H - 20; y += rng.int(22, 34)) {
    if (!gateMask(0, y)) stone(rng.int(2, 6), y);
    if (!gateMask(W, y)) stone(W - rng.int(9, 13), y);
  }
  // Dead trees in the corners.
  for (const [x, y] of [[8, 8], [W - 12, 10], [10, H - 6], [W - 10, H - 8]]) {
    px(ctx, x, y - 14, 2, 16, '#2a1a14');
    px(ctx, x - 5, y - 12, 6, 1, '#2a1a14');
    px(ctx, x + 2, y - 9, 6, 1, '#2a1a14');
  }
  torches(ctx);
  vignette(ctx, '10,20,14', 0.6);
  return c;
}

function paintLair(layout: ArenaLayout): HTMLCanvasElement {
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d')!;
  const rng = new Rng('paint-lair');
  px(ctx, 0, 0, W, H, '#241414');
  noise(ctx, rng, 5000, ['#2a1818', '#301a1a', '#201010', '#3a2020', '#2a1414']);
  // Glowing cracks.
  for (let i = 0; i < 26; i++) {
    let x = rng.range(20, W - 20);
    let y = rng.range(20, H - 20);
    for (let s = 0; s < 14; s++) {
      x += rng.range(-4, 4);
      y += rng.range(-3, 3);
      px(ctx, x, y, 2, 1, s % 3 ? '#a8300c' : '#ff7a20');
    }
  }
  drawPools(ctx, rng, layout);
  // Hoard: gold and bones.
  for (let i = 0; i < 60; i++) {
    const x = rng.range(WX + 6, W - WX - 6);
    const y = rng.range(WT + 6, H - WB - 6);
    if (Math.hypot(x - W / 2, y - H / 2) < 70) continue;
    if (rng.chance(0.6)) px(ctx, x, y, 2, 2, rng.pick(['#ffc83d', '#c7851c', '#ffd060']));
    else px(ctx, x, y, 4, 1, '#cfc6b0');
  }
  sigil(ctx, '#ff8a1c', 0.4, 50);
  // Jagged rock border.
  for (let x = 0; x < W; x++) {
    const h = WALL - 4 + Math.floor(Math.abs(Math.sin(x * 0.37) * 6));
    if (!gateMask(x, 0)) px(ctx, x, 0, 1, h, x % 7 ? '#140a0a' : '#2a1818');
    if (!gateMask(x, H)) px(ctx, x, H - h + 2, 1, h, x % 7 ? '#140a0a' : '#2a1818');
  }
  for (let y = 0; y < H; y++) {
    const w = WALL - 4 + Math.floor(Math.abs(Math.sin(y * 0.41) * 6));
    if (!gateMask(0, y)) px(ctx, 0, y, w, 1, '#140a0a');
    if (!gateMask(W, y)) px(ctx, W - w + 2, y, w, 1, '#140a0a');
  }
  torches(ctx);
  vignette(ctx, '40,6,0', 0.5);
  return c;
}

function paintThroneRoom(): HTMLCanvasElement {
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d')!;
  const rng = new Rng('paint-throne');
  for (let y = 0; y < H; y += 16) for (let x = 0; x < W; x += 16) px(ctx, x, y, 16, 16, (x + y) / 16 % 2 ? '#1c1430' : '#100a1c');
  noise(ctx, rng, 1200, ['#2a2040', '#08060e', '#221838']);
  // Red carpet from the bottom gate to the throne.
  px(ctx, W / 2 - 20, 30, 40, H - 30, '#7a1424');
  px(ctx, W / 2 - 20, 30, 3, H - 30, '#ffc83d');
  px(ctx, W / 2 + 17, 30, 3, H - 30, '#ffc83d');
  // Throne dais and throne.
  px(ctx, W / 2 - 50, 22, 100, 18, '#3a3048');
  px(ctx, W / 2 - 46, 26, 92, 2, '#5a4a70');
  px(ctx, W / 2 - 12, 6, 24, 26, '#c7851c');
  px(ctx, W / 2 - 9, 9, 18, 18, '#8a1c2c');
  px(ctx, W / 2 - 14, 4, 4, 8, '#ffc83d');
  px(ctx, W / 2 + 10, 4, 4, 8, '#ffc83d');
  // Pillars along both sides.
  for (const x of [70, 140, W - 140, W - 70]) {
    for (const y of [70, H - 50]) {
      px(ctx, x - 6, y - 26, 12, 30, '#3a3048');
      px(ctx, x - 6, y - 26, 3, 30, '#4a3e5c');
      px(ctx, x - 8, y + 2, 16, 4, '#2a2238');
      px(ctx, x - 8, y - 28, 16, 3, '#2a2238');
    }
  }
  // Walls with banners and stained glass.
  px(ctx, 0, 0, W, WALL, '#140e22');
  px(ctx, 0, H - WALL + 2, W, WALL, '#140e22');
  px(ctx, 0, 0, WALL - 2, H, '#140e22');
  px(ctx, W - WALL + 2, 0, WALL, H, '#140e22');
  for (const bx of [40, 100, W - 110, W - 50]) {
    px(ctx, bx, 0, 12, 20, '#8a1c2c');
    px(ctx, bx + 4, 6, 4, 6, '#ffc83d');
  }
  ctx.globalAlpha = 0.6;
  for (let i = 0; i < 6; i++) px(ctx, W / 2 - 36 + i * 12, 0, 8, 6, ['#9b5cff', '#ff5ad8', '#6ad8ff'][i % 3]);
  ctx.globalAlpha = 1;
  torches(ctx);
  vignette(ctx, '20,0,20', 0.55);
  return c;
}

function paintVoid(layout: ArenaLayout): HTMLCanvasElement {
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d')!;
  const rng = new Rng('paint-void');
  px(ctx, 0, 0, W, H, '#05030a');
  for (let i = 0; i < 30; i++) ellipse(ctx, rng.range(0, W), rng.range(0, H), rng.range(20, 70), rng.range(10, 30), `rgba(${rng.pick(['120,40,200', '200,40,160', '40,80,200'])},0.06)`);
  for (let i = 0; i < 300; i++) px(ctx, rng.int(0, W), rng.int(0, H), 1, 1, rng.pick(['#ffffff', '#c8a0ff', '#6ad8ff', '#ff9af0']));
  // Floating platform.
  ellipse(ctx, W / 2, H / 2 + 6, W * 0.46, H * 0.44, '#120a20');
  ellipse(ctx, W / 2, H / 2, W * 0.45, H * 0.42, '#1c1030');
  noise(ctx, rng, 2000, ['#24143c', '#160c28', '#2a1a48'], W * 0.08, H * 0.1, W * 0.84, H * 0.8);
  sigil(ctx, '#ff5ad8', 0.5, 70);
  sigil(ctx, '#9b5cff', 0.35, 90);
  drawRunes(ctx, layout, '#ff5ad8');
  vignette(ctx, '30,0,40', 0.6);
  return c;
}

const cache = new Map<ArenaKey, HTMLCanvasElement>();

export function paintArena(key: ArenaKey): HTMLCanvasElement {
  const hit = cache.get(key);
  if (hit) return hit;
  const layout = arenaLayout(key);
  const c =
    key === 'royal_courtyard' ? paintCourtyard(layout)
    : key === 'haunted_graveyard' ? paintGraveyard(layout)
    : key === 'dragons_lair' ? paintLair(layout)
    : key === 'kings_throne_room' ? paintThroneRoom()
    : key === 'eternal_void' ? paintVoid(layout)
    : paintGoblinForest();
  cache.set(key, c);
  return c;
}

export const ALL_ARENAS: ArenaKey[] = ['goblin_forest', 'royal_courtyard', 'haunted_graveyard', 'dragons_lair', 'kings_throne_room', 'eternal_void'];
