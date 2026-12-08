import { describe, expect, it } from 'vitest';
import { FrameWatch, renderScale } from '../../src/core/quality';

function fakeGame() {
  const zooms: number[] = [];
  const sizes: [number, number][] = [];
  const game = {
    scale: { resize: (w: number, h: number) => sizes.push([w, h]) },
    scene: { getScenes: () => [{ cameras: { main: { setZoom: (z: number) => zooms.push(z) } } }] },
  };
  return { game: game as never, zooms, sizes };
}

describe('AUTO graphics', () => {
  it('keeps full detail while frames are smooth', () => {
    const { game, sizes } = fakeGame();
    const w = new FrameWatch(game, () => 'auto');
    for (let i = 0; i < 400; i++) w.feed(16.7);
    expect(sizes).toEqual([]);
    expect(renderScale()).toBe(4);
  });

  it('steps down one level after a few seconds of dips, then another if it is still slow', () => {
    const { game, sizes, zooms } = fakeGame();
    const w = new FrameWatch(game, () => 'auto');
    // 60 fps with every 4th frame a 33 ms hitch: average fine-ish, but too many long frames.
    for (let i = 0; i < 260; i++) w.feed(i % 4 === 0 ? 33 : 16.7);
    expect(renderScale()).toBe(3);
    expect(sizes[0]).toEqual([1440, 720]);
    expect(zooms[0]).toBe(3);
    for (let i = 0; i < 120; i++) w.feed(30);
    expect(renderScale()).toBe(2);
    for (let i = 0; i < 300; i++) w.feed(40);
    expect(renderScale()).toBe(2); // never below 2x
  });

  it('does nothing when the player picked a fixed level', () => {
    const { game, sizes } = fakeGame();
    const w = new FrameWatch(game, () => 'high');
    for (let i = 0; i < 400; i++) w.feed(40);
    expect(sizes).toEqual([]);
  });
});
