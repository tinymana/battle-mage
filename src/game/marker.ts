/**
 * Hero markers, so players never lose their hero in a crowd:
 *  - a bright pulsing ring on the ground under the hero's feet,
 *  - an outline glow traced round the hero sprite (WebGL only; the local hero),
 *  - a bobbing arrow over the hero's head whenever enemies crowd round.
 * Toggled by Options > PLAYER MARKER.
 */
import Phaser from 'phaser';

const RING_TEX = 'hero_ring';
const ARROW_TEX = 'hero_arrow';

/** Marker colours: the local hero is gold; co-op teammates wear their hero's colour. */
export const MARKER_COLORS: Record<string, number> = {
  me: 0xffd34a,
  battle_mage: 0xb07aff,
  wizard: 0x6ad8ff,
  knight: 0xe8f0ff,
  ranger: 0x7aff6a,
  necromancer: 0xd66aff,
};

function ensureTextures(scene: Phaser.Scene) {
  if (!scene.textures.exists(RING_TEX)) {
    // Drawn large and scaled down so it stays smooth at every render scale.
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.lineStyle(10, 0x000000, 0.75).strokeEllipse(64, 32, 112, 48);
    g.lineStyle(6, 0xffffff, 1).strokeEllipse(64, 32, 112, 48);
    g.generateTexture(RING_TEX, 128, 64);
    g.destroy();
  }
  if (!scene.textures.exists(ARROW_TEX)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x000000, 0.85).fillTriangle(4, 4, 60, 4, 32, 44);
    g.fillStyle(0xffffff, 1).fillTriangle(12, 9, 52, 9, 32, 36);
    g.generateTexture(ARROW_TEX, 64, 48);
    g.destroy();
  }
}

export class HeroMarker {
  private ring: Phaser.GameObjects.Image;
  private arrow: Phaser.GameObjects.Image;
  private glow: Phaser.FX.Glow | null = null;
  private enabled = true;
  private arrowA = 0;

  constructor(scene: Phaser.Scene, private sprite: Phaser.GameObjects.Sprite, color: number, outline: boolean) {
    ensureTextures(scene);
    this.ring = scene.add.image(0, 0, RING_TEX).setTint(color).setScale(0.2).setAlpha(0.85);
    this.arrow = scene.add.image(0, 0, ARROW_TEX).setTint(color).setScale(0.26).setDepth(9500).setAlpha(0);
    if (outline && scene.game.renderer.type === Phaser.WEBGL) {
      try {
        this.glow = sprite.preFX?.addGlow(color, 5, 0, false, 0.1, 12) ?? null;
      } catch {
        this.glow = null;
      }
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.glow) this.glow.active = on;
    if (!on) {
      this.ring.setVisible(false);
      this.arrow.setVisible(false);
    }
  }

  setColor(color: number): void {
    this.ring.setTint(color);
    this.arrow.setTint(color);
    if (this.glow) this.glow.color = color;
  }

  /**
   * x, y = the hero's feet. t = seconds (for the pulse). crowd = enemies close by: the arrow fades in
   * once the hero is swarmed. visible = false hides everything (dead, down, cutscene).
   */
  update(x: number, y: number, t: number, crowd: number, visible = true): void {
    const on = this.enabled && visible;
    this.ring.setVisible(on);
    if (this.glow) this.glow.active = on;
    if (!on) {
      this.arrow.setVisible(false);
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    // Swarmed: the hero and the ring jump above the crowd so they can't be buried.
    const swarmed = crowd >= 3;
    this.ring.setPosition(x, y + 1).setDepth(swarmed ? 9400 : y - 0.5).setScale(0.19 + pulse * 0.025, 0.2 + pulse * 0.03).setAlpha(swarmed ? 0.85 + pulse * 0.15 : 0.7 + pulse * 0.3);
    if (swarmed) this.sprite.setDepth(9450);
    if (this.glow) this.glow.outerStrength = (swarmed ? 5 : 3) + pulse * 2;
    const want = crowd >= 5 ? 1 : 0;
    this.arrowA += (want - this.arrowA) * 0.15;
    this.arrow.setVisible(this.arrowA > 0.02).setAlpha(this.arrowA).setPosition(x, y - 34 - Math.abs(Math.sin(t * 5)) * 4);
  }

  destroy(): void {
    this.ring.destroy();
    this.arrow.destroy();
    if (this.glow) this.sprite.preFX?.remove(this.glow);
  }
}
