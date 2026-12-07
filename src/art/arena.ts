/**
 * Procedurally painted placeholder arena backgrounds (pixel-level, seeded).
 * Phase 1 ships the Goblin Forest. Replace with a hand-painted PNG by setting
 * `file` on the arena entry in manifest.ts.
 */
import { Rng } from '../core/rng';
import { ARENA, ENTRANCES } from '../config/balance';
import { makeCanvas } from './pixel';

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string) {
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function blob(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, col: string) {
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r - y * y));
    px(ctx, cx - half, cy + y, half * 2 + 1, 1, col);
  }
}

function tree(ctx: CanvasRenderingContext2D, rng: Rng, x: number, y: number, s: number) {
  px(ctx, x - 1, y, 3, s * 0.8, '#2a1a14');
  const greens = ['#10251a', '#163020', '#1d3d26', '#25502c'];
  for (let i = 0; i < 6; i++) {
    blob(ctx, x + rng.int(-s, s) * 0.6, y - rng.int(0, s) * 0.5, Math.max(3, Math.round(s * rng.range(0.45, 0.75))), greens[Math.min(3, i % 4)]);
  }
  for (let i = 0; i < 4; i++) px(ctx, x + rng.int(-s, s) * 0.5, y - rng.int(0, s), 2, 1, '#3a6a34');
}

export function paintGoblinForest(seed = 'goblin_forest'): HTMLCanvasElement {
  const { width: W, height: H, wall } = ARENA;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d')!;
  const rng = new Rng(seed);

  // Night forest floor.
  px(ctx, 0, 0, W, H, '#1a2a20');
  const floor = ['#1d2f23', '#213526', '#18271d', '#243a29', '#1b2c27'];
  for (let i = 0; i < 5000; i++) px(ctx, rng.int(0, W), rng.int(0, H), rng.int(1, 3), 1, rng.pick(floor));

  // Trampled dirt clearing.
  const cx = W / 2;
  const cy = H / 2;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / (W * 0.4);
      const dy = (y - cy) / (H * 0.38);
      const d = dx * dx + dy * dy + (rng.next() - 0.5) * 0.18;
      if (d < 1) {
        const n = rng.next();
        ctx.fillStyle = n < 0.55 ? '#30262a' : n < 0.85 ? '#3a2e2e' : n < 0.97 ? '#282024' : '#4a3a34';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  // Cobbles in the centre.
  for (let i = 0; i < 150; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.next()) * H * 0.37;
    const x = cx + Math.cos(a) * r * 1.6;
    const y = cy + Math.sin(a) * r * 0.75;
    px(ctx, x, y, rng.int(3, 5), 2, rng.pick(['#3e3438', '#463a3c', '#352c30']));
    px(ctx, x, y, 1, 1, '#5a4a48');
  }

  // Faint rune circle (the Battle Mage's sigil).
  ctx.save();
  ctx.translate(cx, cy);
  const k = H / 320;
  ctx.scale(k, 0.55 * k);
  ctx.globalAlpha = 0.32;
  ctx.strokeStyle = '#8a4aff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 64, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i <= 5; i++) {
    const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
    const x = Math.cos(a) * 64;
    const y = Math.sin(a) * 64;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.fillStyle = '#b07aff';
    ctx.fillRect(Math.cos(a) * 71 - 1, Math.sin(a) * 71 - 1, 3, 3);
  }
  ctx.restore();

  // Scatter: mushrooms, flowers, stones, bones, grass tufts.
  for (let i = 0; i < 45; i++) {
    const x = rng.int(wall + 6, W - wall - 6);
    const y = rng.int(wall + 6, H - wall - 6);
    const kind = rng.int(0, 4);
    if (kind === 0) {
      px(ctx, x, y, 3, 1, '#e03a3a');
      px(ctx, x - 1, y + 1, 5, 1, '#a01c2c');
      px(ctx, x + 1, y + 2, 1, 2, '#e8dcc8');
      px(ctx, x + 1, y, 1, 1, '#ffffff');
    } else if (kind === 1) {
      px(ctx, x, y, 1, 1, rng.pick(['#b07aff', '#6ad8ff', '#ffd060']));
      px(ctx, x, y + 1, 1, 2, '#2f5a30');
    } else if (kind === 2) {
      px(ctx, x, y, 5, 3, '#3a4048');
      px(ctx, x + 1, y, 3, 1, '#5a6470');
    } else {
      px(ctx, x, y, 1, 2, '#2f5a30');
      px(ctx, x + 2, y - 1, 1, 3, '#3a6a34');
      px(ctx, x + 1, y, 1, 1, '#2a4a2a');
    }
  }

  // Border tree line with gaps at the gates.
  const gateHalf = 26;
  const isGate = (x: number, y: number) =>
    ENTRANCES.gates.some(([gx, gy]) => Math.abs(x - gx * W) < gateHalf && Math.abs(y - gy * H) < gateHalf + 6);
  ctx.fillStyle = '#0c1610';
  for (let x = 0; x < W; x += 1) {
    if (!isGate(x, 0)) px(ctx, x, 0, 1, wall - 2 + rng.int(0, 3), '#0c1610');
    if (!isGate(x, H)) px(ctx, x, H - wall + 2 - rng.int(0, 3), 1, wall, '#0c1610');
  }
  for (let y = 0; y < H; y++) {
    if (!isGate(0, y)) px(ctx, 0, y, wall - 2 + rng.int(0, 3), 1, '#0c1610');
    if (!isGate(W, y)) px(ctx, W - wall + 2 - rng.int(0, 3), y, wall, 1, '#0c1610');
  }
  for (let x = 6; x < W; x += rng.int(10, 16)) {
    if (!isGate(x, 0)) tree(ctx, rng, x, 6, 9);
  }
  for (let x = 6; x < W; x += rng.int(12, 18)) {
    if (!isGate(x, H)) tree(ctx, rng, x, H - 3, 7);
  }
  for (let y = 10; y < H - 6; y += rng.int(12, 18)) {
    if (!isGate(0, y)) tree(ctx, rng, 5, y, 7);
    if (!isGate(W, y)) tree(ctx, rng, W - 5, y, 7);
  }

  // Gate paths, posts and torches.
  for (const [gx, gy] of ENTRANCES.gates) {
    const x = gx * W;
    const y = gy * H;
    const horizontal = gy === 0 || gy === 1;
    for (let i = 0; i < 400; i++) {
      const ox = horizontal ? rng.int(-gateHalf + 6, gateHalf - 6) : rng.int(0, 34) * (gx === 0 ? 1 : -1);
      const oy = horizontal ? rng.int(0, 34) * (gy === 0 ? 1 : -1) : rng.int(-gateHalf + 6, gateHalf - 6);
      px(ctx, x + ox, y + oy, 2, 1, rng.pick(['#3a2e2e', '#30262a', '#46352f']));
    }
    const posts = horizontal
      ? [[x - gateHalf, y + (gy === 0 ? 6 : -14)], [x + gateHalf - 3, y + (gy === 0 ? 6 : -14)]]
      : [[x + (gx === 0 ? 6 : -10), y - gateHalf], [x + (gx === 0 ? 6 : -10), y + gateHalf - 4]];
    for (const [pxX, pxY] of posts) {
      px(ctx, pxX, pxY, 3, 9, '#4a2a18');
      px(ctx, pxX, pxY, 3, 1, '#8a5a2e');
      px(ctx, pxX, pxY - 3, 3, 3, '#ff8a1c');
      px(ctx, pxX + 1, pxY - 4, 1, 1, '#ffd060');
    }
  }

  // Night vignette so the action in the middle reads best.
  const grad = ctx.createRadialGradient(cx, cy, 80, cx, cy, W * 0.62);
  grad.addColorStop(0, 'rgba(20,8,40,0)');
  grad.addColorStop(1, 'rgba(20,8,40,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  return c;
}

/** Torch positions (for animated glow sprites), matching paintGoblinForest. */
export function torchPositions(): [number, number][] {
  const { width: W, height: H } = ARENA;
  const gateHalf = 26;
  const out: [number, number][] = [];
  for (const [gx, gy] of ENTRANCES.gates) {
    const x = gx * W;
    const y = gy * H;
    const horizontal = gy === 0 || gy === 1;
    if (horizontal) {
      out.push([x - gateHalf + 1, y + (gy === 0 ? 4 : -16)], [x + gateHalf - 2, y + (gy === 0 ? 4 : -16)]);
    } else {
      out.push([x + (gx === 0 ? 7 : -9), y - gateHalf - 2], [x + (gx === 0 ? 7 : -9), y + gateHalf - 6]);
    }
  }
  return out;
}
