/**
 * Tiny pixel-art toolkit. Sprites are authored as arrays of strings where each
 * character is a palette index. This keeps placeholder art in source control,
 * diff-able and trivially replaceable by real PNGs (see manifest.ts).
 */

export const PALETTE: Record<string, string> = {
  k: '#140c1c', // outline
  n: '#000000',
  p: '#6a2fb8', // purple
  P: '#9b5cff', // light purple
  v: '#3d1a78', // dark purple
  t: '#24123f', // deep violet cloth
  y: '#ffc83d', // gold
  Y: '#c7851c', // dark gold
  s: '#f0c8a0', // skin
  S: '#c8946a', // skin shade
  w: '#f8f4ff', // white
  W: '#c8c8d8', // grey / beard
  g: '#6cc040', // goblin green
  G: '#3d7a2a', // dark green
  l: '#a8e060', // light green
  r: '#e03a3a', // red
  R: '#8a1c2c', // dark red
  b: '#8a5a2e', // brown
  B: '#4a2a18', // dark brown
  m: '#b8c0d0', // metal
  M: '#5a6070', // dark metal
  o: '#ff8a1c', // orange
  O: '#ffd060', // light orange
  c: '#6ae8ff', // cyan
  C: '#2a6aff', // blue
  e: '#ff2a2a', // red eye
  E: '#ffff60', // yellow eye
  x: '#ece4cc', // bone
  X: '#a89c80', // bone shade
  q: '#ff5ad8', // pink magic
  Q: '#b02aa0', // magenta
  h: '#2a1a14', // dark hair
  z: '#7a8a9a', // stone
};

export interface PixelMap {
  w: number;
  h: number;
  rows: string[];
}

export function map(rows: string[], w?: number): PixelMap {
  const width = w ?? Math.max(...rows.map((r) => r.length));
  return { w: width, h: rows.length, rows };
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Paint a pixel map onto ctx at (ox, oy) with integer scale. Optional colour overrides per char. */
export function paint(
  ctx: CanvasRenderingContext2D,
  m: PixelMap,
  ox = 0,
  oy = 0,
  scale = 1,
  overrides: Record<string, string> = {},
  flipX = false,
): void {
  for (let y = 0; y < m.h; y++) {
    const row = m.rows[y] ?? '';
    for (let x = 0; x < m.w; x++) {
      const ch = row[x];
      if (!ch || ch === '.' || ch === ' ') continue;
      const col = overrides[ch] ?? PALETTE[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      const dx = flipX ? m.w - 1 - x : x;
      ctx.fillRect(ox + dx * scale, oy + y * scale, scale, scale);
    }
  }
}

/** Render a sequence of frames horizontally into one strip canvas. */
export function strip(frames: PixelMap[], overrides: Record<string, string> = {}): HTMLCanvasElement {
  const w = Math.max(...frames.map((f) => f.w));
  const h = Math.max(...frames.map((f) => f.h));
  const c = makeCanvas(w * frames.length, h);
  const ctx = c.getContext('2d')!;
  frames.forEach((f, i) => paint(ctx, f, i * w + Math.floor((w - f.w) / 2), h - f.h, 1, overrides));
  return c;
}

/** Replace selected rows of a base map to create an animation frame. */
export function variant(base: PixelMap, rowOverrides: Record<number, string>): PixelMap {
  const rows = base.rows.slice();
  for (const [i, r] of Object.entries(rowOverrides)) rows[Number(i)] = r;
  return { w: base.w, h: base.h, rows };
}

/** Add a 1px outline of colour `col` around all opaque pixels (for glow / selection). */
export function outline(src: HTMLCanvasElement, col: string): HTMLCanvasElement {
  const c = makeCanvas(src.width + 2, src.height + 2);
  const ctx = c.getContext('2d')!;
  const tmp = makeCanvas(src.width, src.height);
  const tctx = tmp.getContext('2d')!;
  tctx.drawImage(src, 0, 0);
  tctx.globalCompositeOperation = 'source-in';
  tctx.fillStyle = col;
  tctx.fillRect(0, 0, tmp.width, tmp.height);
  for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) ctx.drawImage(tmp, dx, dy);
  ctx.drawImage(src, 1, 1);
  return c;
}
