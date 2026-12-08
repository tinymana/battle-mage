import Phaser from 'phaser';
import type { ArenaKey } from '../config/waves';

export type KingPose = 'idle' | 'shout' | 'point' | 'pound' | 'scepter' | 'strike' | 'hurt' | 'defeated';
const FRAME: Record<KingPose, number> = { idle: 0, shout: 1, point: 2, pound: 3, scepter: 4, strike: 5, hurt: 6, defeated: 7 };

/** Stone-walled arenas where the King watches from a balcony on the north wall (he fights in the throne room himself). */
const BALCONY_ARENAS = new Set<ArenaKey>(['royal_courtyard', 'haunted_graveyard', 'dragons_lair']);

/**
 * The Mad King heckling from his balcony, Smash TV host style: shouts at the wave start, pounds the ledge
 * at your combos, raises his scepter for bosses, flinches when one falls. Purely visual.
 */
export class KingBalcony {
  enabled = true;
  private sprite: Phaser.GameObjects.Sprite | null = null;
  private pose: KingPose = 'idle';
  private t = 0;
  private hold = 0;
  private cd = 0;
  private arena: ArenaKey | null = null;
  private hidden = false;

  constructor(private scene: Phaser.Scene) {}

  setArena(key: ArenaKey): void {
    this.arena = key;
  }

  /** Hide for the King's own fight and beyond. */
  setHidden(on: boolean): void {
    this.hidden = on;
  }

  /** Strike a pose for `seconds`, then go back to glaring. Minor reactions respect a cooldown. */
  react(pose: KingPose, seconds: number, important = false): void {
    if (!important && this.cd > 0) return;
    this.pose = pose;
    this.hold = seconds;
    this.cd = important ? 0 : 3;
  }

  update(dt: number): void {
    const show = this.enabled && !this.hidden && this.arena !== null && BALCONY_ARENAS.has(this.arena) && this.scene.textures.exists('hdking');
    if (!show) {
      this.sprite?.setVisible(false);
      return;
    }
    if (!this.sprite) this.sprite = this.scene.add.sprite(0, 0, 'hdking', 0).setOrigin(0.5, 1).setDepth(5);
    this.t += dt;
    this.cd -= dt;
    if (this.hold > 0) {
      this.hold -= dt;
      if (this.hold <= 0) this.pose = 'idle';
    }
    const s = this.sprite;
    const f = FRAME[this.pose];
    if (Number(s.frame.name) !== f) s.setFrame(f);
    // Right of the wave banner, standing on the north wall.
    const angry = this.pose === 'shout' || this.pose === 'pound' || this.pose === 'strike' || this.pose === 'hurt';
    const shake = angry ? Math.sin(this.t * 60) * 0.6 : 0;
    const breathe = 1 + Math.sin(this.t * 2.2) * 0.012;
    s.setVisible(true)
      .setPosition(Math.round(336 + shake), 40)
      .setScale(0.215, 0.215 * breathe);
  }
}
